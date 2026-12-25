import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("desktopAPI", {
  isDesktop: true,
  getAppVersion: (): Promise<string> => ipcRenderer.invoke("desktop:get-version"),
  getApiKeyStatus: () => ipcRenderer.invoke("desktop:get-api-key-status"),
  saveApiKey: (apiKey: string) => ipcRenderer.invoke("desktop:save-api-key", apiKey),
  clearApiKey: () => ipcRenderer.invoke("desktop:clear-api-key"),
  loadState: () => ipcRenderer.invoke("desktop:load-state"),
  saveState: (partial: unknown) => ipcRenderer.invoke("desktop:save-state", partial),
  clearAllConversations: () => ipcRenderer.invoke("desktop:clear-all-conversations"),
  openExternal: (url: string) => ipcRenderer.invoke("desktop:open-external", url),
  checkForUpdates: () => ipcRenderer.invoke("desktop:check-for-updates"),
  downloadUpdate: () => ipcRenderer.invoke("desktop:download-update"),
  quitAndInstall: () => ipcRenderer.invoke("desktop:quit-and-install"),
  setDailyReminder: (settings: { enabled: boolean; time: string }) =>
    ipcRenderer.invoke("desktop:set-daily-reminder", settings),
  onUpdateStatus: (callback: (event: unknown) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: unknown) => {
      callback(payload);
    };
    ipcRenderer.on("desktop:update-status", listener);
    return () => {
      ipcRenderer.removeListener("desktop:update-status", listener);
    };
  },
});
