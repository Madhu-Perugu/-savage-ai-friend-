import type { ChatThread, PersonalityMode, RoastFocus, RoastIntensity, SavedRoast } from "../types/chat";

const STORAGE_KEYS = {
  THREADS: "savage_ai_friend_threads_v1",
  ACTIVE_THREAD_ID: "savage_ai_friend_active_thread_v1",
  ACTIVE_MODE: "savage_ai_friend_mode_v1",
  SAVED_ROASTS: "savage_ai_friend_saved_roasts_v1",
  ROAST_INTENSITY: "savage_ai_friend_intensity_v1",
  ROAST_FOCUS: "savage_ai_friend_focus_v1",
  STREAK: "savage_ai_friend_streak_v1",
} as const;

export function loadRoastFocus(): RoastFocus {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ROAST_FOCUS);
    return raw === "gym" || raw === "study" || raw === "work" || raw === "scrolling"
      ? raw
      : "general";
  } catch {
    return "general";
  }
}

export function saveRoastFocus(focus: RoastFocus): void {
  try {
    localStorage.setItem(STORAGE_KEYS.ROAST_FOCUS, focus);
  } catch {
    // Ignore storage errors
  }
}

export interface AccountabilityStreak {
  count: number;
  lastDate: string | null;
}

export function loadRoastIntensity(): RoastIntensity {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ROAST_INTENSITY);
    return raw === "mild" || raw === "extra_crispy" ? raw : "standard";
  } catch {
    return "standard";
  }
}

export function saveRoastIntensity(intensity: RoastIntensity): void {
  try {
    localStorage.setItem(STORAGE_KEYS.ROAST_INTENSITY, intensity);
  } catch {
    // Ignore storage errors
  }
}

export function loadStreak(): AccountabilityStreak {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.STREAK);
    if (!raw) return { count: 0, lastDate: null };
    const parsed = JSON.parse(raw) as Partial<AccountabilityStreak>;
    return {
      count: typeof parsed.count === "number" && parsed.count >= 0 ? parsed.count : 0,
      lastDate: typeof parsed.lastDate === "string" ? parsed.lastDate : null,
    };
  } catch {
    return { count: 0, lastDate: null };
  }
}

export function recordStreakCheckIn(current: AccountabilityStreak): AccountabilityStreak {
  const today = new Date().toISOString().slice(0, 10);
  if (current.lastDate === today) {
    return current;
  }
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const nextCount = current.lastDate === yesterday ? current.count + 1 : 1;
  const next = { count: nextCount, lastDate: today };
  try {
    localStorage.setItem(STORAGE_KEYS.STREAK, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function createId(prefix = "id"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function createEmptyThread(mode: PersonalityMode): ChatThread {
  const now = Date.now();
  return {
    id: createId("thread"),
    title: "New roast session",
    mode,
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function deriveThreadTitle(firstUserPrompt: string): string {
  const cleaned = firstUserPrompt.replace(/\s+/g, " ").trim();
  if (!cleaned) return "New roast session";
  if (cleaned.length <= 44) return cleaned;
  return `${cleaned.slice(0, 44).trimEnd()}…`;
}

export function formatTime(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function formatRelativeDate(timestamp: number): string {
  const now = new Date();
  const date = new Date(timestamp);
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays <= 0 && now.getDate() === date.getDate()) {
    return formatTime(timestamp);
  }
  if (diffDays === 1) {
    return "Yesterday";
  }
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function isValidMode(val: unknown): val is PersonalityMode {
  return val === "savage" || val === "friendly" || val === "ruthless_mentor";
}

export function sanitizeThreads(
  parsed: unknown,
  fallbackMode: PersonalityMode
): ChatThread[] {
  if (!Array.isArray(parsed) || parsed.length === 0) {
    return [createEmptyThread(fallbackMode)];
  }

  const sanitized: ChatThread[] = parsed
    .filter(
      (t): t is ChatThread =>
        Boolean(t) &&
        typeof t.id === "string" &&
        typeof t.title === "string" &&
        Array.isArray(t.messages)
    )
    .map((t) => ({
      ...t,
      mode: isValidMode(t.mode) ? t.mode : fallbackMode,
      messages: t.messages
        .filter(
          (m) =>
            Boolean(m) &&
            typeof m.id === "string" &&
            (m.role === "user" || m.role === "assistant") &&
            typeof m.content === "string"
        )
        .map((m) => ({
          ...m,
          mode: isValidMode(m.mode) ? m.mode : fallbackMode,
          isStreaming: false,
        })),
    }));

  return sanitized.length > 0 ? sanitized : [createEmptyThread(fallbackMode)];
}

export function sanitizeSavedRoasts(parsed: unknown): SavedRoast[] {
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (item): item is SavedRoast =>
      Boolean(item) &&
      typeof item.id === "string" &&
      typeof item.messageId === "string" &&
      typeof item.roastContent === "string" &&
      isValidMode(item.mode)
  );
}

export function loadActiveMode(): PersonalityMode {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ACTIVE_MODE);
    return isValidMode(raw) ? raw : "savage";
  } catch {
    return "savage";
  }
}

export function saveActiveMode(mode: PersonalityMode): void {
  try {
    localStorage.setItem(STORAGE_KEYS.ACTIVE_MODE, mode);
  } catch {
    // Ignore quota or storage restriction errors silently
  }
}

export function loadThreads(fallbackMode: PersonalityMode): ChatThread[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.THREADS);
    if (!raw) {
      return [createEmptyThread(fallbackMode)];
    }
    return sanitizeThreads(JSON.parse(raw), fallbackMode);
  } catch {
    return [createEmptyThread(fallbackMode)];
  }
}

export function saveThreads(threads: ChatThread[]): void {
  try {
    const serializable = threads.map((t) => ({
      ...t,
      messages: t.messages.map(({ isStreaming: _s, ...rest }) => rest),
    }));
    localStorage.setItem(STORAGE_KEYS.THREADS, JSON.stringify(serializable));
  } catch {
    // Ignore storage write errors
  }
}

export function loadActiveThreadId(threads: ChatThread[]): string {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ACTIVE_THREAD_ID);
    if (raw && threads.some((t) => t.id === raw)) {
      return raw;
    }
  } catch {
    // Fallback to first thread
  }
  return threads[0].id;
}

export function saveActiveThreadId(threadId: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.ACTIVE_THREAD_ID, threadId);
  } catch {
    // Ignore storage write errors
  }
}

export function loadSavedRoasts(): SavedRoast[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SAVED_ROASTS);
    if (!raw) return [];
    return sanitizeSavedRoasts(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveSavedRoasts(roasts: SavedRoast[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SAVED_ROASTS, JSON.stringify(roasts));
  } catch {
    // Ignore storage write errors
  }
}
