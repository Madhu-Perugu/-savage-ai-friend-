import { Capacitor } from "@capacitor/core";
import { useCallback, useEffect, useRef, useState } from "react";
import type { DictationStatus } from "../types/chat";
import {
  float32ToInt16Base64,
  getFriendlyMicError,
  getWebSocketUrl,
  INPUT_SAMPLE_RATE,
  resampleFloat32,
  sampleAnalyserBars,
} from "../utils/audio";
import { hasHostedBackend } from "../utils/api";
import { connectDirectTranscribe } from "../utils/geminiDirect";

const DICTATION_BAR_COUNT = 12;

interface UseVoiceDictationOptions {
  currentInput: string;
  onUpdateInput: (nextValue: string) => void;
}

export function useVoiceDictation({
  currentInput,
  onUpdateInput,
}: UseVoiceDictationOptions) {
  const [status, setStatus] = useState<DictationStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [waveformLevels, setWaveformLevels] = useState<number[]>(() =>
    new Array(DICTATION_BAR_COUNT).fill(0)
  );

  const currentInputRef = useRef(currentInput);
  currentInputRef.current = currentInput;
  const onUpdateInputRef = useRef(onUpdateInput);
  onUpdateInputRef.current = onUpdateInput;

  const wsRef = useRef<WebSocket | null>(null);
  const directCloseRef = useRef<(() => void) | null>(null);
  const sendAudioRef = useRef<((base64: string) => void) | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);

  const baseTextRef = useRef("");
  const finalizedTextRef = useRef("");
  const isReadyRef = useRef(false);

  const teardown = useCallback((nextStatus: DictationStatus = "idle") => {
    isReadyRef.current = false;

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore disconnect error
      }
      processorRef.current = null;
    }

    if (analyserRef.current) {
      try {
        analyserRef.current.disconnect();
      } catch {
        // Ignore
      }
      analyserRef.current = null;
    }

    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }

    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }

    if (directCloseRef.current) {
      const closeFn = directCloseRef.current;
      directCloseRef.current = null;
      sendAudioRef.current = null;
      closeFn();
    }

    if (wsRef.current) {
      const ws = wsRef.current;
      wsRef.current = null;
      sendAudioRef.current = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ type: "stop" }));
        } catch {
          // Ignore send failure
        }
      }
      if (
        ws.readyState === WebSocket.OPEN ||
        ws.readyState === WebSocket.CONNECTING
      ) {
        ws.close();
      }
    }

    setWaveformLevels(new Array(DICTATION_BAR_COUNT).fill(0));
    setStatus(nextStatus);
  }, []);

  const stopDictation = useCallback(() => {
    teardown("idle");
  }, [teardown]);

  const clearError = useCallback(() => {
    setError(null);
    setStatus((prev) => (prev === "error" ? "idle" : prev));
  }, []);

  const composeText = useCallback((interim: string) => {
    const parts = [
      baseTextRef.current.trim(),
      finalizedTextRef.current.trim(),
      interim.trim(),
    ].filter((segment) => segment.length > 0);
    return parts.join(" ");
  }, []);

  const startDictation = useCallback(async () => {
    if (status === "connecting" || status === "listening") {
      stopDictation();
      return;
    }

    setError(null);
    setStatus("connecting");
    baseTextRef.current = currentInputRef.current;
    finalizedTextRef.current = "";

    let stream: MediaStream;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          "Microphone capture isn't supported in this browser context."
        );
      }
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      setError(getFriendlyMicError(err));
      setStatus("error");
      return;
    }

    streamRef.current = stream;

    try {
      const audioCtx = new AudioContext({ sampleRate: INPUT_SAMPLE_RATE });
      if (audioCtx.state === "suspended") {
        await audioCtx.resume();
      }
      audioCtxRef.current = audioCtx;

      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.65;
      analyserRef.current = analyser;

      const processor = audioCtx.createScriptProcessor(2048, 1, 1);
      processorRef.current = processor;

      // Silent gain prevents local mic loopback while keeping processor active
      const zeroGain = audioCtx.createGain();
      zeroGain.gain.value = 0;

      source.connect(analyser);
      analyser.connect(processor);
      processor.connect(zeroGain);
      zeroGain.connect(audioCtx.destination);

      const updateWaveform = () => {
        if (!analyserRef.current) return;
        setWaveformLevels(
          sampleAnalyserBars(analyserRef.current, DICTATION_BAR_COUNT)
        );
        rafRef.current = requestAnimationFrame(updateWaveform);
      };

      const handleMsg = (msg: { type?: string; text?: string; message?: string }) => {
        if (msg.type === "ready") {
          isReadyRef.current = true;
          setStatus("listening");
          rafRef.current = requestAnimationFrame(updateWaveform);
          return;
        }

        if (msg.type === "interim" && typeof msg.text === "string") {
          onUpdateInputRef.current(composeText(msg.text));
          return;
        }

        if (msg.type === "final" && typeof msg.text === "string") {
          const piece = msg.text.trim();
          if (piece) {
            finalizedTextRef.current = finalizedTextRef.current
              ? `${finalizedTextRef.current} ${piece}`
              : piece;
            onUpdateInputRef.current(composeText(""));
          }
          return;
        }

        if (msg.type === "error") {
          setError(
            msg.message ||
              "Speech-to-text connection failed. Please try again."
          );
          teardown("error");
        }
      };

      if (Capacitor.isNativePlatform() && !hasHostedBackend()) {
        const session = await connectDirectTranscribe({
          onReady: () => handleMsg({ type: "ready" }),
          onInterim: (text) => handleMsg({ type: "interim", text }),
          onFinal: (text) => handleMsg({ type: "final", text }),
          onError: (message) => handleMsg({ type: "error", message }),
          onClose: () => {
            if (directCloseRef.current) {
              teardown("idle");
            }
          },
        });
        directCloseRef.current = session.close;
        sendAudioRef.current = session.sendAudio;
      } else {
        const ws = new WebSocket(getWebSocketUrl("/api/transcribe"));
        wsRef.current = ws;
        sendAudioRef.current = (base64: string) => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "audio", data: base64 }));
          }
        };

        ws.onmessage = (event) => {
          try {
            handleMsg(JSON.parse(event.data));
          } catch {
            // Ignore malformed messages
          }
        };

        ws.onerror = () => {
          setError("Could not connect to the speech transcription service.");
          teardown("error");
        };

        ws.onclose = () => {
          if (wsRef.current === ws) {
            teardown("idle");
          }
        };
      }

      processor.onaudioprocess = (event) => {
        if (!isReadyRef.current || !sendAudioRef.current) {
          return;
        }
        const channel = event.inputBuffer.getChannelData(0);
        const resampled = resampleFloat32(
          channel,
          audioCtx.sampleRate,
          INPUT_SAMPLE_RATE
        );
        const base64 = float32ToInt16Base64(resampled);
        sendAudioRef.current(base64);
      };
    } catch (err) {
      setError(getFriendlyMicError(err));
      teardown("error");
    }
  }, [composeText, status, stopDictation, teardown]);

  useEffect(() => {
    return () => {
      teardown("idle");
    };
  }, [teardown]);

  return {
    status,
    error,
    waveformLevels,
    isDictating: status === "connecting" || status === "listening",
    startDictation,
    stopDictation,
    clearError,
  };
}
