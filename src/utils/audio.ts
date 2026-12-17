export const INPUT_SAMPLE_RATE = 16000;
export const OUTPUT_SAMPLE_RATE = 24000;

export { getWebSocketUrl } from "./api";

export interface AudioCaptureHandle {
  node: AudioNode;
  disconnect: () => void;
}

const WORKLET_CODE = `
class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buffer = new Float32Array(2048);
    this._offset = 0;
  }
  process(inputs) {
    const input = inputs[0]?.[0];
    if (!input) return true;
    for (let i = 0; i < input.length; i++) {
      this._buffer[this._offset++] = input[i];
      if (this._offset >= this._buffer.length) {
        this.port.postMessage(this._buffer.slice());
        this._offset = 0;
      }
    }
    return true;
  }
}
registerProcessor("pcm-capture-processor", PcmCaptureProcessor);
`;

/**
 * Creates a low-overhead AudioWorkletNode for off-main-thread PCM capture,
 * falling back to ScriptProcessorNode only if AudioWorklet is unsupported.
 */
export async function createPcmCaptureNode(
  audioCtx: AudioContext,
  onSamples: (samples: Float32Array) => void
): Promise<AudioCaptureHandle> {
  if (typeof AudioWorkletNode !== "undefined" && audioCtx.audioWorklet) {
    try {
      const blob = new Blob([WORKLET_CODE], { type: "application/javascript" });
      const url = URL.createObjectURL(blob);
      try {
        await audioCtx.audioWorklet.addModule(url);
      } finally {
        URL.revokeObjectURL(url);
      }
      const workletNode = new AudioWorkletNode(audioCtx, "pcm-capture-processor");
      workletNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
        if (event.data instanceof Float32Array) {
          onSamples(event.data);
        }
      };
      return {
        node: workletNode,
        disconnect: () => {
          workletNode.port.onmessage = null;
          try {
            workletNode.disconnect();
          } catch {
            // Ignore disconnect errors
          }
        },
      };
    } catch {
      // Fall back to ScriptProcessorNode below
    }
  }

  const processor = audioCtx.createScriptProcessor(2048, 1, 1);
  processor.onaudioprocess = (event) => {
    onSamples(event.inputBuffer.getChannelData(0));
  };
  return {
    node: processor,
    disconnect: () => {
      processor.onaudioprocess = null;
      try {
        processor.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    },
  };
}

/**
 * Resamples mono Float32 PCM audio from sourceSampleRate to targetSampleRate
 * using linear interpolation when browser hardware ignores the requested 16kHz rate.
 */
export function resampleFloat32(
  input: Float32Array,
  sourceSampleRate: number,
  targetSampleRate: number
): Float32Array {
  if (sourceSampleRate === targetSampleRate || input.length === 0) {
    return input;
  }
  const ratio = sourceSampleRate / targetSampleRate;
  const outputLength = Math.max(1, Math.round(input.length / ratio));
  const output = new Float32Array(outputLength);

  for (let i = 0; i < outputLength; i++) {
    const position = i * ratio;
    const lower = Math.floor(position);
    const upper = Math.min(lower + 1, input.length - 1);
    const weight = position - lower;
    output[i] = input[lower] * (1 - weight) + input[upper] * weight;
  }
  return output;
}

/**
 * Converts mono Float32 PCM [-1, 1] into raw 16-bit little-endian PCM base64.
 */
export function float32ToInt16Base64(float32: Float32Array): string {
  const bytes = new Uint8Array(float32.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    const int16 = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    view.setInt16(i * 2, int16, true);
  }

  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Decodes raw 24kHz 16-bit little-endian mono PCM base64 into an AudioBuffer.
 * Does not use decodeAudioData (raw PCM has no container header).
 */
export function base64Pcm24kToAudioBuffer(
  audioCtx: AudioContext,
  base64: string
): AudioBuffer {
  const binary = atob(base64);
  const byteLength = binary.length;
  const bytes = new Uint8Array(byteLength);
  for (let i = 0; i < byteLength; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  const sampleCount = Math.floor(byteLength / 2);
  const buffer = audioCtx.createBuffer(1, Math.max(1, sampleCount), OUTPUT_SAMPLE_RATE);
  const channel = buffer.getChannelData(0);
  const view = new DataView(bytes.buffer);

  for (let i = 0; i < sampleCount; i++) {
    channel[i] = view.getInt16(i * 2, true) / 0x8000;
  }
  return buffer;
}

/**
 * Computes normalized RMS loudness [0..1] for voice activity / energy detection.
 */
export function computeRms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += samples[i] * samples[i];
  }
  return Math.sqrt(sum / samples.length);
}

/**
 * Extracts real bar heights [0..1] from a Web Audio AnalyserNode's frequency spectrum.
 */
export function sampleAnalyserBars(
  analyser: AnalyserNode | null,
  barCount: number
): number[] {
  if (!analyser) {
    return new Array(barCount).fill(0);
  }
  const freqData = new Uint8Array(analyser.frequencyBinCount);
  analyser.getByteFrequencyData(freqData);

  // Focus on vocal frequency range (first ~55% of bins) for natural speech responsiveness
  const usableBins = Math.max(barCount, Math.floor(freqData.length * 0.55));
  const step = Math.max(1, Math.floor(usableBins / barCount));
  const bars: number[] = [];

  for (let i = 0; i < barCount; i++) {
    let sum = 0;
    const start = i * step;
    const end = Math.min(start + step, usableBins);
    for (let j = start; j < end; j++) {
      sum += freqData[j];
    }
    const avg = end > start ? sum / (end - start) : 0;
    // Gentle non-linear lift so quiet speech registers visibly without clipping
    const normalized = Math.min(1, Math.pow(avg / 220, 0.85));
    bars.push(normalized);
  }
  return bars;
}

/**
 * Translates browser getUserMedia / Web Audio errors into clear user-facing guidance.
 */
export function getFriendlyMicError(err: unknown): string {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return "Microphone capture isn't supported in this browser context. Try opening the app in a modern browser over HTTPS.";
  }

  if (err instanceof DOMException) {
    switch (err.name) {
      case "NotAllowedError":
      case "PermissionDeniedError":
        return "Microphone permission was denied. Allow microphone access in your browser's site permissions and try again.";
      case "NotFoundError":
      case "DevicesNotFoundError":
        return "No microphone was found on this device. Connect a mic and try again.";
      case "NotReadableError":
      case "TrackStartError":
        return "Your microphone is currently in use by another app. Close the other app and try again.";
      case "SecurityError":
        return "Microphone access requires a secure (HTTPS) connection or explicit iframe permission.";
      default:
        return `Could not access your microphone (${err.name}). Please check your audio settings.`;
    }
  }

  if (err instanceof Error && err.message) {
    return err.message;
  }

  return "Could not access your microphone. Check your browser permissions and try again.";
}
