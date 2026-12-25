import { afterEach, describe, expect, it } from "vitest";
import {
  clearBackendUrl,
  getApiUrl,
  getRuntimeBackendUrl,
  getWebSocketUrl,
  saveBackendUrl,
} from "../src/utils/api";

describe("api url helpers", () => {
  afterEach(() => {
    clearBackendUrl();
  });

  it("validates and normalizes hosted backend URLs", () => {
    const store = new Map<string, string>();
    (globalThis as unknown as { localStorage: Storage }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
      key: () => null,
      length: 0,
    };

    const bad = saveBackendUrl("ftp://invalid.example.com");
    expect(bad.ok).toBe(false);

    const good = saveBackendUrl("https://savage.onrender.com///");
    expect(good.ok).toBe(true);
    expect(getRuntimeBackendUrl()).toBe("https://savage.onrender.com");
    expect(getApiUrl("/api/chat")).toBe("https://savage.onrender.com/api/chat");
    expect(getWebSocketUrl("/api/live")).toBe("wss://savage.onrender.com/api/live");
  });
});
