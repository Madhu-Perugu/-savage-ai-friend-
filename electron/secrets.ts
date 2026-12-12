import { safeStorage } from "electron";
import fs from "fs";
import path from "path";

const SECRETS_FILENAME = "secrets.bin";

export interface ApiKeyStatus {
  configured: boolean;
  encryptionAvailable: boolean;
  maskedKey: string | null;
}

function getSecretsPath(userDataDir: string): string {
  return path.join(userDataDir, SECRETS_FILENAME);
}

function maskKey(key: string): string {
  if (key.length <= 8) return "••••••••";
  return `${key.slice(0, 4)}••••${key.slice(-4)}`;
}

function isEncryptionReady(): boolean {
  return safeStorage.isEncryptionAvailable();
}

export class SecretStore {
  private readonly secretsPath: string;
  private cachedKey: string | undefined;

  constructor(userDataDir: string) {
    this.secretsPath = getSecretsPath(userDataDir);
  }

  load(): string | undefined {
    if (this.cachedKey) {
      return this.cachedKey;
    }
    if (!fs.existsSync(this.secretsPath)) {
      return undefined;
    }
    if (!isEncryptionReady()) {
      return undefined;
    }
    try {
      const encrypted = fs.readFileSync(this.secretsPath);
      const decrypted = safeStorage.decryptString(encrypted).trim();
      if (decrypted && decrypted !== "MY_GEMINI_API_KEY") {
        this.cachedKey = decrypted;
        return decrypted;
      }
    } catch (err) {
      console.error("[SecretStore] Failed to decrypt stored API key:", err);
    }
    return undefined;
  }

  getActiveKey(): string | undefined {
    return this.load() ?? process.env.GEMINI_API_KEY;
  }

  getStatus(): ApiKeyStatus {
    const encryptionAvailable = isEncryptionReady();
    const key = this.getActiveKey();
    const valid = Boolean(key && key !== "MY_GEMINI_API_KEY");
    return {
      configured: valid,
      encryptionAvailable,
      maskedKey: valid && key ? maskKey(key) : null,
    };
  }

  saveApiKey(rawKey: string): { ok: boolean; error?: string; status: ApiKeyStatus } {
    const trimmed = rawKey.trim();
    if (!trimmed || trimmed === "MY_GEMINI_API_KEY") {
      return {
        ok: false,
        error: "Please enter a valid Gemini API key.",
        status: this.getStatus(),
      };
    }

    if (!isEncryptionReady()) {
      return {
        ok: false,
        error:
          "OS keychain encryption is unavailable on this system. Set GEMINI_API_KEY in your environment instead.",
        status: this.getStatus(),
      };
    }

    try {
      fs.mkdirSync(path.dirname(this.secretsPath), { recursive: true });
      const encrypted = safeStorage.encryptString(trimmed);
      const tmpPath = `${this.secretsPath}.tmp`;
      fs.writeFileSync(tmpPath, encrypted, { mode: 0o600 });
      fs.renameSync(tmpPath, this.secretsPath);
      this.cachedKey = trimmed;
      return { ok: true, status: this.getStatus() };
    } catch (err) {
      console.error("[SecretStore] Failed to save encrypted API key:", err);
      return {
        ok: false,
        error: "Could not save API key securely to disk.",
        status: this.getStatus(),
      };
    }
  }

  clearApiKey(): ApiKeyStatus {
    this.cachedKey = undefined;
    try {
      if (fs.existsSync(this.secretsPath)) {
        fs.unlinkSync(this.secretsPath);
      }
    } catch (err) {
      console.error("[SecretStore] Failed to remove stored API key:", err);
    }
    return this.getStatus();
  }
}
