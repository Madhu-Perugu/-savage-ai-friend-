export type PersonalityMode = "savage" | "friendly" | "ruthless_mentor";

export type RoastIntensity = "mild" | "standard" | "extra_crispy";

export type RoastFocus = "general" | "gym" | "study" | "work" | "scrolling";

export type AppView = "chat" | "saved";

export type LiveVoiceStatus =
  | "idle"
  | "connecting"
  | "listening"
  | "thinking"
  | "speaking"
  | "error";

export type DictationStatus = "idle" | "connecting" | "listening" | "error";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode: PersonalityMode;
  createdAt: number;
  isStreaming?: boolean;
  error?: string;
  source?: "text" | "voice";
}

export interface ChatThread {
  id: string;
  title: string;
  mode: PersonalityMode;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

export interface SavedRoast {
  id: string;
  messageId: string;
  threadId: string;
  excusePrompt: string;
  roastContent: string;
  mode: PersonalityMode;
  savedAt: number;
}

export interface ExcuseStarter {
  label: string;
  prompt: string;
}

export interface PersonaConfig {
  id: PersonalityMode;
  name: string;
  shortName: string;
  voiceName: "Fenrir" | "Zephyr" | "Charon";
  tagline: string;
  description: string;
  avatarSrc: string;
  avatarAlt: string;
  fallbackMonogram: string;
  welcomeHeadline: string;
  welcomeSubtitle: string;
  composerPlaceholder: string;
  starters: ExcuseStarter[];
}
