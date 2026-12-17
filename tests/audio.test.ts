import { describe, expect, it } from "vitest";
import {
  computeRms,
  float32ToInt16Base64,
  resampleFloat32,
} from "../src/utils/audio";

describe("audio utilities", () => {
  it("computes RMS of silence and non-zero signal", () => {
    expect(computeRms(new Float32Array([0, 0, 0, 0]))).toBe(0);
    expect(computeRms(new Float32Array([0.5, -0.5, 0.5, -0.5]))).toBeCloseTo(
      0.5,
      5
    );
  });

  it("resamples 48kHz audio down to 16kHz by 3x", () => {
    const input = new Float32Array(480).fill(0.25);
    const resampled = resampleFloat32(input, 48000, 16000);
    expect(resampled.length).toBe(160);
    expect(resampled[0]).toBeCloseTo(0.25, 5);
  });

  it("encodes Float32 PCM to 16-bit little-endian base64", () => {
    const input = new Float32Array([0, 1, -1]);
    const b64 = float32ToInt16Base64(input);
    const raw = Buffer.from(b64, "base64");
    expect(raw.byteLength).toBe(6);
    expect(raw.readInt16LE(0)).toBe(0);
    expect(raw.readInt16LE(2)).toBe(32767);
    expect(raw.readInt16LE(4)).toBe(-32768);
  });
});
