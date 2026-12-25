import type { ChatThread, PersonalityMode, SavedRoast } from "./chat";

export interface DesktopApiKeyStatus {
  configured: boolean;
  encryptionAvailable: boolean;
  maskedKey: string | null;
}

export interface DesktopPersistedState {
  activeMode?: PersonalityMode;
  activeThreadId?: string;
  threads?: ChatThread[];
  savedRoasts?: SavedRoast[];
  updateChannel?: "stable" | "beta";
}

export interface DesktopUpdateStatus {
  state:
    | "idle"
    | "checking"
    | "available"
    | "not-available"
    | "downloading"
    | "downloaded"
    | "error";
  version?: string;
  progress?: number;
  message?: string;
}

export interface DesktopAPI {
  isDesktop: boolean;
  getAppVersion: () => Promise<string>;
  getApiKeyStatus: () => Promise<DesktopApiKeyStatus>;
  saveApiKey: (
    apiKey: string
  ) => Promise<{ ok: boolean; error?: string; status: DesktopApiKeyStatus }>;
  clearApiKey: () => Promise<DesktopApiKeyStatus>;
  loadState: () => Promise<DesktopPersistedState>;
  saveState: (partial: DesktopPersistedState) => Promise<void>;
  clearAllConversations: () => Promise<void>;
  openExternal: (url: string) => Promise<void>;
  checkForUpdates: () => Promise<void>;
  downloadUpdate: () => Promise<void>;
  quitAndInstall: () => Promise<void>;
  setDailyReminder?: (settings: { enabled: boolean; time: string }) => Promise<void>;
  onUpdateStatus: (callback: (event: DesktopUpdateStatus) => void) => () => void;
}

declare global {
  interface Window {
    desktopAPI?: DesktopAPI;
  }
}
