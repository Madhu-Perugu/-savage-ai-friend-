export const BACKEND_URL_STORAGE_KEY = "savage_ai_friend_backend_url_v1";

const buildTimeBackendUrl =
  typeof import.meta !== "undefined" && import.meta.env?.VITE_BACKEND_URL
    ? String(import.meta.env.VITE_BACKEND_URL).trim().replace(/\/+$/, "")
    : "";

export function getRuntimeBackendUrl(): string {
  try {
    const stored =
      typeof localStorage !== "undefined"
        ? localStorage.getItem(BACKEND_URL_STORAGE_KEY)?.trim().replace(/\/+$/, "")
        : "";
    if (stored) return stored;
  } catch {
    // Ignore storage read errors
  }
  return buildTimeBackendUrl;
}

export function saveBackendUrl(rawUrl: string): {
  ok: boolean;
  error?: string;
  url: string;
} {
  const trimmed = rawUrl.trim().replace(/\/+$/, "");
  if (!trimmed) {
    clearBackendUrl();
    return { ok: true, url: buildTimeBackendUrl };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return {
        ok: false,
        error: "Server URL must start with https:// or http://",
        url: getRuntimeBackendUrl(),
      };
    }
    const normalized = parsed.origin + parsed.pathname.replace(/\/+$/, "");
    localStorage.setItem(BACKEND_URL_STORAGE_KEY, normalized);
    return { ok: true, url: normalized };
  } catch {
    return {
      ok: false,
      error: "Please enter a valid URL (e.g. https://your-server.onrender.com).",
      url: getRuntimeBackendUrl(),
    };
  }
}

export function clearBackendUrl(): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(BACKEND_URL_STORAGE_KEY);
    }
  } catch {
    // Ignore storage removal errors
  }
}

export function hasHostedBackend(): boolean {
  return getRuntimeBackendUrl().length > 0;
}

export function getApiUrl(pathname: string): string {
  const base = getRuntimeBackendUrl();
  return base ? `${base}${pathname}` : pathname;
}

export function getWebSocketUrl(pathname: string): string {
  const base = getRuntimeBackendUrl();
  if (base) {
    try {
      const parsed = new URL(base);
      const wsProto = parsed.protocol === "https:" ? "wss:" : "ws:";
      return `${wsProto}//${parsed.host}${pathname}`;
    } catch {
      // Fallback to current origin
    }
  }
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}${pathname}`;
}
