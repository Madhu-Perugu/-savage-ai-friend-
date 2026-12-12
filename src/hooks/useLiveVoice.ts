import { Capacitor } from "@capacitor/core";
import { useCallback, useEffect, useRef, useState } from "react";
import type { LiveVoiceStatus, PersonalityMode } from "../types/chat";
import {
  base64Pcm24kToAudioBuffer,
  computeRms,
  float32ToInt16Base64,
  getFriendlyMicError,
  getWebSocketUrl,
  INPUT_SAMPLE_RATE,
  OUTPUT_SAMPLE_RATE,
  resampleFloat32,
  sampleAnalyserBars,
} from "../utils/audio";
import { hasHostedBackend } from "../utils/api";
import { connectDirectLiveVoice } from "../utils/geminiDirect";

const LIVE_BAR_COUNT = 24;
const SPEECH_RMS_THRESHOLD = 0.022;
const PAUSE_TO_THINKING_MS = 650;

interface RecentHistoryMessage {
  role: "user" | "assistant";
  content: string;
}

interface UseLiveVoiceOptions {
  onCommitTurn: (
    userText: string,
    assistantText: string,
    mode: PersonalityMode
  ) => void;
}

export function useLiveVoice({ onCommitTurn }: UseLiveVoiceOptions) {
  const [status, setStatus] = useState<LiveVoiceStatus>("idle");
  const [isMuted, setIsMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [liveUserTranscript, setLiveUserTranscript] = useState("");
  const [liveAssistantTranscript, setLiveAssistantTranscript] = useState("");
  const [waveformLevels, setWaveformLevels] = useState<number[]>(() =>
    new Array(LIVE_BAR_COUNT).fill(0)
  );

  // Refs for audio callbacks and WebSocket handlers (no stale closures)
  const onCommitTurnRef = useRef(onCommitTurn);
  onCommitTurnRef.current = onCommitTurn;

  const statusRef = useRef<LiveVoiceStatus>("idle");
  const updateStatus = useCallback((next: LiveVoiceStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const isMutedRef = useRef(false);
  const activeModeRef = useRef<PersonalityMode>("savage");
  const isSessionReadyRef = useRef(false);

  const wsRef = useRef<WebSocket | null>(null);
  const directCloseRef = useRef<(() => void) | null>(null);
  const sendAudioRef = useRef<((base64: string) => void) | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const inputAnalyserRef = useRef<AnalyserNode | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);

  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const suppressOutputUntilTurnResetRef = useRef(false);
  const turnCompleteReceivedRef = useRef(false);

  const userSpokeRecentlyRef = useRef(false);
  const lastSpeechAtRef = useRef(0);

  const pendingUserTranscriptRef = useRef("");
  const pendingAssistantTranscriptRef = useRef("");

  const flushTranscriptTurn = useCallback(() => {
    const userText = pendingUserTranscriptRef.current.trim();
    const assistantText = pendingAssistantTranscriptRef.current.trim();

    if (userText || assistantText) {
      onCommitTurnRef.current(userText, assistantText, activeModeRef.current);
    }

    pendingUserTranscriptRef.current = "";
    pendingAssistantTranscriptRef.current = "";
    setLiveUserTranscript("");
    setLiveAssistantTranscript("");
  }, []);

  const stopAllPlaybackNow = useCallback(() => {
    for (const source of activeSourcesRef.current) {
      source.onended = null;
      try {
        source.stop();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
  }, []);

  const interruptSpeaking = useCallback(() => {
    stopAllPlaybackNow();
    suppressOutputUntilTurnResetRef.current = true;
    turnCompleteReceivedRef.current = false;
    userSpokeRecentlyRef.current = false;

    if (
      pendingUserTranscriptRef.current.trim() ||
      pendingAssistantTranscriptRef.current.trim()
    ) {
      flushTranscriptTurn();
    }

    if (statusRef.current === "speaking" || statusRef.current === "thinking") {
      updateStatus("listening");
    }
  }, [flushTranscriptTurn, stopAllPlaybackNow, updateStatus]);

  const teardown = useCallback(
    (nextStatus: LiveVoiceStatus = "idle", shouldCommitPartial = true) => {
      isSessionReadyRef.current = false;
      suppressOutputUntilTurnResetRef.current = false;
      turnCompleteReceivedRef.current = false;
      userSpokeRecentlyRef.current = false;

      if (shouldCommitPartial) {
        flushTranscriptTurn();
      } else {
        pendingUserTranscriptRef.current = "";
        pendingAssistantTranscriptRef.current = "";
        setLiveUserTranscript("");
        setLiveAssistantTranscript("");
      }

      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }

      stopAllPlaybackNow();

      if (processorRef.current) {
        processorRef.current.onaudioprocess = null;
        try {
          processorRef.current.disconnect();
        } catch {
          // Ignore
        }
        processorRef.current = null;
      }

      if (inputAnalyserRef.current) {
        try {
          inputAnalyserRef.current.disconnect();
        } catch {
          // Ignore
        }
        inputAnalyserRef.current = null;
      }

      if (outputAnalyserRef.current) {
        try {
          outputAnalyserRef.current.disconnect();
        } catch {
          // Ignore
        }
        outputAnalyserRef.current = null;
      }

      if (inputCtxRef.current) {
        void inputCtxRef.current.close().catch(() => {});
        inputCtxRef.current = null;
      }

      if (outputCtxRef.current) {
        void outputCtxRef.current.close().catch(() => {});
        outputCtxRef.current = null;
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
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        if (ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: "stop" }));
          } catch {
            // Ignore
          }
        }
        if (
          ws.readyState === WebSocket.OPEN ||
          ws.readyState === WebSocket.CONNECTING
        ) {
          ws.close();
        }
      }

      isMutedRef.current = false;
      setIsMuted(false);
      setWaveformLevels(new Array(LIVE_BAR_COUNT).fill(0));
      updateStatus(nextStatus);
    },
    [flushTranscriptTurn, stopAllPlaybackNow, updateStatus]
  );

  const endSession = useCallback(() => {
    setError(null);
    teardown("idle", true);
  }, [teardown]);

  const toggleMute = useCallback(() => {
    const nextMuted = !isMutedRef.current;
    isMutedRef.current = nextMuted;
    setIsMuted(nextMuted);
    if (nextMuted) {
      userSpokeRecentlyRef.current = false;
    }
  }, []);

  const clearError = useCallback(() => {
    setError(null);
    if (statusRef.current === "error") {
      updateStatus("idle");
    }
  }, [updateStatus]);

  const startSession = useCallback(
    async (mode: PersonalityMode, recentHistory: RecentHistoryMessage[]) => {
      teardown("connecting", false);
      setError(null);
      activeModeRef.current = mode;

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
        updateStatus("error");
        return;
      }

      streamRef.current = stream;

      try {
        // 16kHz input AudioContext for microphone capture
        const inputCtx = new AudioContext({ sampleRate: INPUT_SAMPLE_RATE });
        if (inputCtx.state === "suspended") {
          await inputCtx.resume();
        }
        inputCtxRef.current = inputCtx;

        // 24kHz output AudioContext for Gemini Live audio playback
        const outputCtx = new AudioContext({ sampleRate: OUTPUT_SAMPLE_RATE });
        if (outputCtx.state === "suspended") {
          await outputCtx.resume();
        }
        outputCtxRef.current = outputCtx;

        const outputAnalyser = outputCtx.createAnalyser();
        outputAnalyser.fftSize = 256;
        outputAnalyser.smoothingTimeConstant = 0.65;
        outputAnalyser.connect(outputCtx.destination);
        outputAnalyserRef.current = outputAnalyser;

        const micSource = inputCtx.createMediaStreamSource(stream);
        const inputAnalyser = inputCtx.createAnalyser();
        inputAnalyser.fftSize = 256;
        inputAnalyser.smoothingTimeConstant = 0.65;
        inputAnalyserRef.current = inputAnalyser;

        const processor = inputCtx.createScriptProcessor(2048, 1, 1);
        processorRef.current = processor;

        // Silent gain keeps ScriptProcessor running without mic loopback
        const zeroGain = inputCtx.createGain();
        zeroGain.gain.value = 0;

        micSource.connect(inputAnalyser);
        inputAnalyser.connect(processor);
        processor.connect(zeroGain);
        zeroGain.connect(inputCtx.destination);

        const animateWaveform = () => {
          const currentStatus = statusRef.current;
          if (currentStatus === "speaking" && outputAnalyserRef.current) {
            setWaveformLevels(
              sampleAnalyserBars(outputAnalyserRef.current, LIVE_BAR_COUNT)
            );
          } else if (
            (currentStatus === "listening" || currentStatus === "thinking") &&
            inputAnalyserRef.current &&
            !isMutedRef.current
          ) {
            setWaveformLevels(
              sampleAnalyserBars(inputAnalyserRef.current, LIVE_BAR_COUNT)
            );
          } else {
            setWaveformLevels(new Array(LIVE_BAR_COUNT).fill(0));
          }

          // Transition Listening -> Thinking after user finishes speaking and pauses
          if (
            currentStatus === "listening" &&
            userSpokeRecentlyRef.current &&
            performance.now() - lastSpeechAtRef.current > PAUSE_TO_THINKING_MS
          ) {
            userSpokeRecentlyRef.current = false;
            updateStatus("thinking");
          }

          rafRef.current = requestAnimationFrame(animateWaveform);
        };

        const handleLiveMessage = (msg: {
          type?: string;
          data?: string;
          text?: string;
          message?: string;
        }) => {
          if (msg.type === "ready") {
            isSessionReadyRef.current = true;
            updateStatus("listening");
            rafRef.current = requestAnimationFrame(animateWaveform);
            return;
          }

          if (msg.type === "audio" && typeof msg.data === "string") {
            if (suppressOutputUntilTurnResetRef.current) {
              return;
            }
            const outCtx = outputCtxRef.current;
            const outAnalyser = outputAnalyserRef.current;
            if (!outCtx || !outAnalyser) return;

            if (outCtx.state === "suspended") {
              void outCtx.resume();
            }

            try {
              const buffer = base64Pcm24kToAudioBuffer(outCtx, msg.data);
              const source = outCtx.createBufferSource();
              source.buffer = buffer;
              source.connect(outAnalyser);

              const startAt = Math.max(
                outCtx.currentTime + 0.015,
                nextStartTimeRef.current
              );
              nextStartTimeRef.current = startAt + buffer.duration;
              activeSourcesRef.current.add(source);

              userSpokeRecentlyRef.current = false;
              if (statusRef.current !== "speaking") {
                updateStatus("speaking");
              }

              source.onended = () => {
                activeSourcesRef.current.delete(source);
                if (
                  activeSourcesRef.current.size === 0 &&
                  statusRef.current === "speaking"
                ) {
                  nextStartTimeRef.current = 0;
                  if (turnCompleteReceivedRef.current) {
                    turnCompleteReceivedRef.current = false;
                    updateStatus("listening");
                  } else {
                    window.setTimeout(() => {
                      if (
                        activeSourcesRef.current.size === 0 &&
                        statusRef.current === "speaking"
                      ) {
                        updateStatus("listening");
                      }
                    }, 180);
                  }
                }
              };

              source.start(startAt);
            } catch {
              // Ignore malformed audio chunk
            }
            return;
          }

          if (msg.type === "inputTranscript" && typeof msg.text === "string") {
            suppressOutputUntilTurnResetRef.current = false;
            pendingUserTranscriptRef.current += msg.text;
            setLiveUserTranscript(pendingUserTranscriptRef.current.trim());
            if (statusRef.current === "listening") {
              lastSpeechAtRef.current = performance.now();
              userSpokeRecentlyRef.current = true;
            }
            return;
          }

          if (msg.type === "outputTranscript" && typeof msg.text === "string") {
            if (suppressOutputUntilTurnResetRef.current) return;
            pendingAssistantTranscriptRef.current += msg.text;
            setLiveAssistantTranscript(
              pendingAssistantTranscriptRef.current.trim()
            );
            return;
          }

          if (msg.type === "interrupted") {
            stopAllPlaybackNow();
            suppressOutputUntilTurnResetRef.current = false;
            turnCompleteReceivedRef.current = false;
            flushTranscriptTurn();
            updateStatus("listening");
            return;
          }

          if (msg.type === "turnComplete") {
            suppressOutputUntilTurnResetRef.current = false;
            turnCompleteReceivedRef.current = true;
            flushTranscriptTurn();
            if (activeSourcesRef.current.size === 0) {
              turnCompleteReceivedRef.current = false;
              if (statusRef.current !== "idle" && statusRef.current !== "error") {
                updateStatus("listening");
              }
            }
            return;
          }

          if (msg.type === "error") {
            setError(
              msg.message ||
                "Live Voice connection hit an error. Please try starting again."
            );
            teardown("error", true);
            return;
          }

          if (msg.type === "closed") {
            teardown("idle", true);
          }
        };

        if (Capacitor.isNativePlatform() && !hasHostedBackend()) {
          const session = await connectDirectLiveVoice({
            mode,
            recentHistory,
            onReady: () => handleLiveMessage({ type: "ready" }),
            onAudio: (data) => handleLiveMessage({ type: "audio", data }),
            onInputTranscript: (text) =>
              handleLiveMessage({ type: "inputTranscript", text }),
            onOutputTranscript: (text) =>
              handleLiveMessage({ type: "outputTranscript", text }),
            onInterrupted: () => handleLiveMessage({ type: "interrupted" }),
            onTurnComplete: () => handleLiveMessage({ type: "turnComplete" }),
            onError: (message) => handleLiveMessage({ type: "error", message }),
            onClose: () => {
              if (directCloseRef.current) {
                teardown("idle", true);
              }
            },
          });
          directCloseRef.current = session.close;
          sendAudioRef.current = session.sendAudio;
        } else {
          const ws = new WebSocket(getWebSocketUrl("/api/live"));
          wsRef.current = ws;
          sendAudioRef.current = (base64: string) => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: "audio", data: base64 }));
            }
          };

          ws.onopen = () => {
            ws.send(
              JSON.stringify({
                type: "start",
                mode,
                recentHistory,
              })
            );
          };

          ws.onmessage = (event) => {
            try {
              handleLiveMessage(JSON.parse(event.data));
            } catch {
              // Ignore malformed frames
            }
          };

          ws.onerror = () => {
            setError(
              "Lost connection to Live Voice. Check your network and try again."
            );
            teardown("error", true);
          };

          ws.onclose = () => {
            if (wsRef.current === ws) {
              teardown("idle", true);
            }
          };
        }

        processor.onaudioprocess = (event) => {
          if (
            !isSessionReadyRef.current ||
            isMutedRef.current ||
            !sendAudioRef.current
          ) {
            return;
          }

          const channel = event.inputBuffer.getChannelData(0);
          const rms = computeRms(channel);

          if (rms > SPEECH_RMS_THRESHOLD) {
            if (suppressOutputUntilTurnResetRef.current) {
              suppressOutputUntilTurnResetRef.current = false;
            }
            if (statusRef.current === "listening") {
              userSpokeRecentlyRef.current = true;
              lastSpeechAtRef.current = performance.now();
            }
          }

          const resampled = resampleFloat32(
            channel,
            inputCtx.sampleRate,
            INPUT_SAMPLE_RATE
          );
          const base64 = float32ToInt16Base64(resampled);
          sendAudioRef.current(base64);
        };
      } catch (err) {
        setError(getFriendlyMicError(err));
        teardown("error", false);
      }
    },
    [flushTranscriptTurn, stopAllPlaybackNow, teardown, updateStatus]
  );

  useEffect(() => {
    return () => {
      teardown("idle", false);
    };
  }, [teardown]);

  return {
    status,
    isActive:
      status === "connecting" ||
      status === "listening" ||
      status === "thinking" ||
      status === "speaking",
    isMuted,
    error,
    liveUserTranscript,
    liveAssistantTranscript,
    waveformLevels,
    startSession,
    endSession,
    interruptSpeaking,
    toggleMute,
    clearError,
  };
}
