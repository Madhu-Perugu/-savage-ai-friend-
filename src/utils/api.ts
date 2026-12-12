const rawBackendUrl =
  typeof import.meta !== "undefined" && import.meta.env?.VITE_BACKEND_URL
    ? String(import.meta.env.VITE_BACKEND_URL).trim().replace(/\/+$/, "")
    : "";

export const BACKEND_URL = rawBackendUrl;

export function hasHostedBackend(): boolean {
  return BACKEND_URL.length > 0;
}

export function getApiUrl(pathname: string): string {
  return BACKEND_URL ? `${BACKEND_URL}${pathname}` : pathname;
}

export function getWebSocketUrl(pathname: string): string {
  if (BACKEND_URL) {
    try {
      const parsed = new URL(BACKEND_URL);
      const wsProto = parsed.protocol === "https:" ? "wss:" : "ws:";
      return `${wsProto}//${parsed.host}${pathname}`;
    } catch {
      // Fallback to current origin
    }
  }
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}${pathname}`;
}
