import crypto from "crypto";
import { app, BrowserWindow, ipcMain, Notification, session, shell } from "electron";
import path from "path";
import { startAppServer, type RunningServer } from "../server.ts";
import { SecretStore } from "./secrets.ts";
import { DesktopStorage, type PersistedDesktopState } from "./storage.ts";
import { setupAutoUpdater } from "./updater.ts";

let mainWindow: BrowserWindow | null = null;
let runningServer: RunningServer | null = null;
let reminderTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleDesktopReminder(settings: { enabled: boolean; time: string }) {
  if (reminderTimer) {
    clearTimeout(reminderTimer);
    reminderTimer = null;
  }
  if (!settings.enabled || !Notification.isSupported()) {
    return;
  }

  const [hourStr, minStr] = settings.time.split(":");
  const hour = Math.min(23, Math.max(0, Number(hourStr) || 20));
  const minute = Math.min(59, Math.max(0, Number(minStr) || 0));

  const now = new Date();
  const next = new Date(now);
  next.setHours(hour, minute, 0, 0);
  if (next.getTime() <= now.getTime()) {
    next.setDate(next.getDate() + 1);
  }

  const delayMs = next.getTime() - now.getTime();
  reminderTimer = setTimeout(() => {
    const notif = new Notification({
      title: "Savage AI Friend",
      body: "Quick check-in: did you actually start, or are we rehearsing another excuse?",
    });
    notif.on("click", () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
      }
    });
    notif.show();
    scheduleDesktopReminder(settings);
  }, delayMs);
}

function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

async function createDesktopWindow(serverUrl: string, preloadPath: string) {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 820,
    minWidth: 760,
    minHeight: 560,
    backgroundColor: "#121110",
    title: "Savage AI Friend",
    autoHideMenuBar: true,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, targetUrl) => {
    if (!targetUrl.startsWith(serverUrl)) {
      event.preventDefault();
      if (isSafeExternalUrl(targetUrl)) {
        void shell.openExternal(targetUrl);
      }
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  await mainWindow.loadURL(serverUrl);
}

async function bootstrap() {
  const userDataDir = app.getPath("userData");
  const secretStore = new SecretStore(userDataDir);
  const storage = new DesktopStorage(userDataDir);
  const sessionToken = crypto.randomBytes(24).toString("hex");

  const distDir = app.isPackaged
    ? path.join(app.getAppPath(), "dist")
    : path.resolve(__dirname, "..", "dist");

  runningServer = await startAppServer({
    isDesktop: true,
    host: "127.0.0.1",
    port: 0,
    distDir,
    getApiKey: () => secretStore.getActiveKey(),
    sessionToken,
  });

  const serverUrl = `http://127.0.0.1:${runningServer.port}`;

  await session.defaultSession.cookies.set({
    url: serverUrl,
    name: "savage_session",
    value: sessionToken,
    httpOnly: true,
    sameSite: "strict",
    path: "/",
  });

  session.defaultSession.setPermissionRequestHandler(
    (webContents, permission, callback) => {
      const origin = webContents.getURL();
      if (permission === "media" && origin.startsWith(serverUrl)) {
        callback(true);
        return;
      }
      callback(false);
    }
  );

  const updater = setupAutoUpdater(() => mainWindow);

  ipcMain.handle("desktop:get-version", () => app.getVersion());
  ipcMain.handle("desktop:get-api-key-status", () => secretStore.getStatus());
  ipcMain.handle("desktop:save-api-key", (_event, apiKey: string) =>
    secretStore.saveApiKey(apiKey)
  );
  ipcMain.handle("desktop:clear-api-key", () => secretStore.clearApiKey());
  ipcMain.handle("desktop:load-state", () => storage.loadState());
  ipcMain.handle("desktop:save-state", (_event, partial: PersistedDesktopState) => {
    storage.saveState(partial);
  });
  ipcMain.handle("desktop:clear-all-conversations", () => {
    storage.clearAllConversations();
  });
  ipcMain.handle("desktop:open-external", (_event, url: string) => {
    if (isSafeExternalUrl(url)) {
      return shell.openExternal(url);
    }
    return undefined;
  });
  ipcMain.handle("desktop:check-for-updates", () => updater.checkForUpdates());
  ipcMain.handle("desktop:download-update", () => updater.downloadUpdate());
  ipcMain.handle("desktop:quit-and-install", () => updater.quitAndInstall());
  ipcMain.handle(
    "desktop:set-daily-reminder",
    (_event, settings: { enabled: boolean; time: string }) => {
      scheduleDesktopReminder(settings);
    }
  );

  const preloadPath = path.join(__dirname, "preload.cjs");
  await createDesktopWindow(serverUrl, preloadPath);

  if (app.isPackaged) {
    setTimeout(() => {
      void updater.checkForUpdates().catch(() => {});
    }, 4000);
  }
}

app.whenReady().then(() => {
  void bootstrap().catch((err) => {
    console.error("[Electron] Failed to start Savage AI Friend:", err);
    app.quit();
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0 && runningServer) {
      const serverUrl = `http://127.0.0.1:${runningServer.port}`;
      const preloadPath = path.join(__dirname, "preload.cjs");
      void createDesktopWindow(serverUrl, preloadPath);
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", async () => {
  if (runningServer) {
    const serverToClose = runningServer;
    runningServer = null;
    await serverToClose.close().catch(() => {});
  }
});
