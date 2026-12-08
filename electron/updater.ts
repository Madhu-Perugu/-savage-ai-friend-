import { app, BrowserWindow } from "electron";
import { autoUpdater } from "electron-updater";

export interface UpdateStatusEvent {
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

export function setupAutoUpdater(getMainWindow: () => BrowserWindow | null) {
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  const emit = (payload: UpdateStatusEvent) => {
    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send("desktop:update-status", payload);
    }
  };

  autoUpdater.on("checking-for-update", () => {
    emit({ state: "checking" });
  });

  autoUpdater.on("update-available", (info) => {
    emit({ state: "available", version: info.version });
  });

  autoUpdater.on("update-not-available", (info) => {
    emit({ state: "not-available", version: info.version });
  });

  autoUpdater.on("download-progress", (progress) => {
    emit({ state: "downloading", progress: Math.round(progress.percent) });
  });

  autoUpdater.on("update-downloaded", (info) => {
    emit({ state: "downloaded", version: info.version });
  });

  autoUpdater.on("error", (err) => {
    emit({
      state: "error",
      message: err instanceof Error ? err.message : "Update check failed.",
    });
  });

  return {
    checkForUpdates: async () => {
      if (!app.isPackaged) {
        emit({
          state: "not-available",
          version: app.getVersion(),
          message: "Auto-updates are only active in packaged builds.",
        });
        return;
      }
      await autoUpdater.checkForUpdates();
    },
    downloadUpdate: async () => {
      if (!app.isPackaged) return;
      await autoUpdater.downloadUpdate();
    },
    quitAndInstall: () => {
      if (!app.isPackaged) return;
      autoUpdater.quitAndInstall();
    },
  };
}
