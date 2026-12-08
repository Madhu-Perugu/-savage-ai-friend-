import fs from "fs";
import path from "path";

export interface PersistedDesktopState {
  activeMode?: "savage" | "friendly" | "ruthless_mentor";
  activeThreadId?: string;
  threads?: unknown[];
  savedRoasts?: unknown[];
  updateChannel?: "stable" | "beta";
}

function writeAtomicJson(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), {
    encoding: "utf-8",
    mode: 0o600,
  });
  fs.renameSync(tmpPath, filePath);
}

function readJsonSafe<T>(filePath: string): T | null {
  if (!fs.existsSync(filePath)) return null;
  try {
    const raw = fs.readFileSync(filePath, "utf-8");
    return JSON.parse(raw) as T;
  } catch (err) {
    console.error(`[DesktopStorage] Failed to read ${filePath}:`, err);
    return null;
  }
}

export class DesktopStorage {
  private readonly configPath: string;
  private readonly threadsPath: string;
  private readonly savedRoastsPath: string;

  constructor(userDataDir: string) {
    this.configPath = path.join(userDataDir, "config.json");
    const dataDir = path.join(userDataDir, "data");
    this.threadsPath = path.join(dataDir, "threads.json");
    this.savedRoastsPath = path.join(dataDir, "saved_roasts.json");
  }

  loadState(): PersistedDesktopState {
    const config = readJsonSafe<Pick<PersistedDesktopState, "activeMode" | "activeThreadId" | "updateChannel">>(
      this.configPath
    );
    const threads = readJsonSafe<unknown[]>(this.threadsPath);
    const savedRoasts = readJsonSafe<unknown[]>(this.savedRoastsPath);

    return {
      ...(config ?? {}),
      ...(Array.isArray(threads) ? { threads } : {}),
      ...(Array.isArray(savedRoasts) ? { savedRoasts } : {}),
    };
  }

  saveState(partial: PersistedDesktopState): void {
    const existingConfig =
      readJsonSafe<Record<string, unknown>>(this.configPath) ?? {};
    const nextConfig: Record<string, unknown> = { ...existingConfig };
    let configChanged = false;

    if (partial.activeMode !== undefined) {
      nextConfig.activeMode = partial.activeMode;
      configChanged = true;
    }
    if (partial.activeThreadId !== undefined) {
      nextConfig.activeThreadId = partial.activeThreadId;
      configChanged = true;
    }
    if (partial.updateChannel !== undefined) {
      nextConfig.updateChannel = partial.updateChannel;
      configChanged = true;
    }

    if (configChanged) {
      writeAtomicJson(this.configPath, nextConfig);
    }

    if (partial.threads !== undefined) {
      writeAtomicJson(this.threadsPath, partial.threads);
    }

    if (partial.savedRoasts !== undefined) {
      writeAtomicJson(this.savedRoastsPath, partial.savedRoasts);
    }
  }

  clearAllConversations(): void {
    writeAtomicJson(this.threadsPath, []);
    writeAtomicJson(this.savedRoastsPath, []);
  }
}
