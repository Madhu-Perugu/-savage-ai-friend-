import {
  CheckCircle2,
  Download,
  ExternalLink,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import type { DesktopApiKeyStatus, DesktopUpdateStatus } from "../types/electron";
import type { ReminderSettings } from "../utils/reminders";

interface SettingsModalProps {
  isOpen: boolean;
  isDesktop?: boolean;
  appVersion: string;
  apiKeyStatus: DesktopApiKeyStatus | null;
  backendUrl?: string;
  updateStatus: DesktopUpdateStatus;
  onClose: () => void;
  onSaveApiKey: (
    apiKey: string
  ) => Promise<{ ok: boolean; error?: string; status: DesktopApiKeyStatus }>;
  onClearApiKey: () => Promise<void>;
  onSaveBackendUrl?: (url: string) => { ok: boolean; error?: string; url: string };
  onClearBackendUrl?: () => void;
  reminderSettings?: ReminderSettings;
  onUpdateReminder?: (
    settings: ReminderSettings
  ) => Promise<{ ok: boolean; message: string }>;
  onClearConversations: () => Promise<void>;
  onExportData?: () => void;
  onImportData?: (jsonText: string) => { ok: boolean; message: string };
  onCheckForUpdates: () => Promise<void>;
  onDownloadUpdate: () => Promise<void>;
  onQuitAndInstall: () => Promise<void>;
  onOpenExternal: (url: string) => Promise<void>;
}

export function SettingsModal({
  isOpen,
  isDesktop = true,
  appVersion,
  apiKeyStatus,
  backendUrl = "",
  updateStatus,
  onClose,
  onSaveApiKey,
  onClearApiKey,
  onSaveBackendUrl,
  onClearBackendUrl,
  reminderSettings,
  onUpdateReminder,
  onClearConversations,
  onExportData,
  onImportData,
  onCheckForUpdates,
  onDownloadUpdate,
  onQuitAndInstall,
  onOpenExternal,
}: SettingsModalProps) {
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmClearData, setConfirmClearData] = useState(false);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [backendInput, setBackendInput] = useState(backendUrl);
  const [backendNotice, setBackendNotice] = useState<string | null>(null);
  const [reminderNotice, setReminderNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(false);
    setSaving(true);
    try {
      const result = await onSaveApiKey(apiKeyInput);
      if (!result.ok) {
        setError(result.error ?? "Could not save API key.");
      } else {
        setApiKeyInput("");
        setSavedNotice(true);
      }
    } catch {
      setError("Unexpected error while saving API key.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="desktop-settings-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#2E2A26] bg-[#181614] text-[#F4F1EC] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#2E2A26] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-[#E59A2E]" />
            <h2 id="desktop-settings-title" className="font-display text-lg font-semibold">
              {isDesktop ? "Desktop Settings" : "App Settings"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#A39B91] hover:bg-[#24211E] hover:text-[#F4F1EC]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          {/* Gemini API Key Section */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#F4F1EC]">
                Gemini API Key (BYOK)
              </h3>
              {apiKeyStatus?.configured ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Configured ({apiKeyStatus.maskedKey})
                </span>
              ) : (
                <span className="rounded-full bg-[#E59A2E]/15 px-2.5 py-0.5 text-xs font-medium text-[#F2AE44]">
                  Not configured
                </span>
              )}
            </div>

            <p className="text-xs leading-relaxed text-[#A39B91]">
              {isDesktop
                ? "Your key is encrypted with your OS keychain and stored locally on this device."
                : "Your key is stored locally in this app's private storage on your device."}{" "}
              It is never bundled or sent anywhere except Google Gemini API.
            </p>

            {apiKeyStatus && !apiKeyStatus.encryptionAvailable && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                OS keychain encryption is unavailable on this system. Set{" "}
                <code className="font-mono">GEMINI_API_KEY</code> in your environment.
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex gap-2">
              <input
                type="password"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={
                  apiKeyStatus?.configured
                    ? "Enter a new Gemini API key to replace..."
                    : "Paste your Gemini API key (AIza...)"
                }
                autoComplete="off"
                className="flex-1 rounded-lg border border-[#3D3833] bg-[#121110] px-3 py-2 text-sm text-[#F4F1EC] placeholder:text-[#7B736A] focus:border-[#E59A2E] focus:outline-none"
              />
              <button
                type="submit"
                disabled={saving || !apiKeyInput.trim()}
                className="rounded-lg bg-[#E59A2E] px-4 py-2 text-sm font-semibold text-[#121110] transition-colors hover:bg-[#F2AE44] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save"}
              </button>
            </form>

            {error && <p className="text-xs text-[#E05252]">{error}</p>}
            {savedNotice && (
              <p className="text-xs text-emerald-300">
                API key saved securely to your OS keychain.
              </p>
            )}

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => void onOpenExternal("https://aistudio.google.com/apikey")}
                className="inline-flex items-center gap-1.5 text-xs text-[#F2AE44] hover:underline"
              >
                <span>Get a Gemini API key from Google AI Studio</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </button>

              {apiKeyStatus?.configured && (
                <button
                  type="button"
                  onClick={() => {
                    setSavedNotice(false);
                    void onClearApiKey();
                  }}
                  className="text-xs text-[#A39B91] hover:text-[#E05252]"
                >
                  Remove saved key
                </button>
              )}
            </div>
          </section>

          {onSaveBackendUrl && (
            <>
              <hr className="border-[#2E2A26]" />
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#F4F1EC]">
                    Hosted Backend URL (Optional)
                  </h3>
                  {backendUrl && (
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                      Connected
                    </span>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-[#A39B91]">
                  Point this app to your own hosted OmniRoute/Gemini server so no local API key is needed.
                </p>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={backendInput}
                    onChange={(e) => setBackendInput(e.target.value)}
                    placeholder="https://your-server.onrender.com"
                    className="flex-1 rounded-lg border border-[#3D3833] bg-[#121110] px-3 py-1.5 text-xs text-[#F4F1EC] placeholder:text-[#7B736A] focus:border-[#E59A2E] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const res = onSaveBackendUrl(backendInput);
                      setBackendNotice(
                        res.ok
                          ? res.url
                            ? "Backend URL saved."
                            : "Reset to local BYOK mode."
                          : (res.error ?? "Invalid URL.")
                      );
                    }}
                    className="rounded-lg border border-[#3D3833] bg-[#24211E] px-3 py-1.5 text-xs font-medium text-[#F4F1EC] hover:border-[#E59A2E]/60"
                  >
                    Save
                  </button>
                  {backendUrl && onClearBackendUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        onClearBackendUrl();
                        setBackendInput("");
                        setBackendNotice("Cleared custom backend URL.");
                      }}
                      className="rounded-lg border border-[#3D3833] px-2.5 py-1.5 text-xs text-[#A39B91] hover:text-[#E05252]"
                    >
                      Clear
                    </button>
                  )}
                </div>
                {backendNotice && (
                  <p className="text-xs text-[#A39B91]">{backendNotice}</p>
                )}
              </section>
            </>
          )}

          {reminderSettings && onUpdateReminder && (
            <>
              <hr className="border-[#2E2A26]" />
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[#F4F1EC]">
                      Daily Roast Reminder
                    </h3>
                    <p className="text-xs text-[#A39B91]">
                      Opt-in daily check-in nudge to protect your action streak.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={reminderSettings.enabled}
                    onClick={async () => {
                      const res = await onUpdateReminder({
                        ...reminderSettings,
                        enabled: !reminderSettings.enabled,
                      });
                      setReminderNotice(res.message);
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      reminderSettings.enabled ? "bg-[#E59A2E]" : "bg-[#2E2A26]"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-[#121110] transition-transform ${
                        reminderSettings.enabled ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <label className="text-xs text-[#A39B91]" htmlFor="reminder-time">
                    Check-in time
                  </label>
                  <input
                    id="reminder-time"
                    type="time"
                    value={reminderSettings.time}
                    onChange={async (e) => {
                      const res = await onUpdateReminder({
                        ...reminderSettings,
                        time: e.target.value,
                      });
                      setReminderNotice(res.message);
                    }}
                    className="rounded-lg border border-[#3D3833] bg-[#121110] px-2.5 py-1 text-xs text-[#F4F1EC] focus:border-[#E59A2E] focus:outline-none"
                  />
                  {reminderNotice && (
                    <span className="text-xs text-[#A39B91]">{reminderNotice}</span>
                  )}
                </div>
              </section>
            </>
          )}

          {isDesktop && (
            <>
              <hr className="border-[#2E2A26]" />

              {/* Updates Section */}
              <section className="flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <ShieldCheck className="h-4 w-4 text-[#E59A2E]" />
                    <span>App Version {appVersion || "0.1.0"}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#A39B91]">
                    {updateStatus.state === "checking" && "Checking GitHub Releases for updates..."}
                    {updateStatus.state === "available" &&
                      `Version ${updateStatus.version} is available.`}
                    {updateStatus.state === "downloading" &&
                      `Downloading update (${updateStatus.progress ?? 0}%)...`}
                    {updateStatus.state === "downloaded" &&
                      `Version ${updateStatus.version} ready to install on restart.`}
                    {updateStatus.state === "not-available" &&
                      (updateStatus.message ?? "You are on the latest version.")}
                    {updateStatus.state === "error" &&
                      (updateStatus.message ?? "Could not check for updates.")}
                    {updateStatus.state === "idle" &&
                      "Updates are verified and delivered via GitHub Releases."}
                  </p>
                </div>

                <div className="shrink-0">
                  {updateStatus.state === "available" ? (
                    <button
                      type="button"
                      onClick={() => void onDownloadUpdate()}
                      className="rounded-lg bg-[#E59A2E] px-3 py-1.5 text-xs font-semibold text-[#121110] hover:bg-[#F2AE44]"
                    >
                      Download
                    </button>
                  ) : updateStatus.state === "downloaded" ? (
                    <button
                      type="button"
                      onClick={() => void onQuitAndInstall()}
                      className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-[#121110] hover:bg-emerald-400"
                    >
                      Restart &amp; Update
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={updateStatus.state === "checking" || updateStatus.state === "downloading"}
                      onClick={() => void onCheckForUpdates()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#3D3833] bg-[#24211E] px-3 py-1.5 text-xs font-medium text-[#F4F1EC] hover:border-[#E59A2E]/60 disabled:opacity-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Check</span>
                    </button>
                  )}
                </div>
              </section>
            </>
          )}

          <hr className="border-[#2E2A26]" />

          {/* Local Data Controls */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[#F4F1EC]">Local History</h3>
                <p className="text-xs text-[#A39B91]">
                  Conversations and saved roasts are stored locally on this device.
                </p>
              </div>

              {!confirmClearData ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearData(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#3D3833] px-3 py-1.5 text-xs font-medium text-[#A39B91] hover:border-[#E05252]/60 hover:text-[#E05252]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear Data</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await onClearConversations();
                      setConfirmClearData(false);
                    }}
                    className="rounded-lg bg-[#E05252] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#c94545]"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearData(false)}
                    className="rounded-lg border border-[#3D3833] px-2.5 py-1.5 text-xs text-[#A39B91]"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>

            {(onExportData || onImportData) && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {onExportData && (
                  <button
                    type="button"
                    onClick={() => {
                      setBackupNotice(null);
                      onExportData();
                      setBackupNotice("Backup exported as JSON.");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#3D3833] bg-[#24211E] px-3 py-1.5 text-xs font-medium text-[#F4F1EC] hover:border-[#E59A2E]/60"
                  >
                    <Download className="h-3.5 w-3.5 text-[#E59A2E]" />
                    <span>Export Backup</span>
                  </button>
                )}

                {onImportData && (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/json,.json"
                      className="hidden"
                      onChange={async (e: ChangeEvent<HTMLInputElement>) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (!file) return;
                        try {
                          const text = await file.text();
                          const res = onImportData(text);
                          setBackupNotice(res.message);
                        } catch {
                          setBackupNotice("Could not read selected backup file.");
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#3D3833] bg-[#24211E] px-3 py-1.5 text-xs font-medium text-[#F4F1EC] hover:border-[#E59A2E]/60"
                    >
                      <Upload className="h-3.5 w-3.5 text-[#E59A2E]" />
                      <span>Import Backup</span>
                    </button>
                  </>
                )}

                {backupNotice && (
                  <span className="text-xs text-[#A39B91]">{backupNotice}</span>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
