import { autoUpdater } from "electron-updater";
import { app, type BrowserWindow, ipcMain } from "electron";
import type {
  ManualUpdateCheckResult,
  UpdaterDownloadState,
  UpdaterPreferences,
} from "../shared/updater-types";
import {
  loadUpdaterPreferences,
  saveUpdaterPreferences,
  updaterPreferencesPath,
} from "./updater-preferences";

// Fork review builds are replaced manually. Never arm electron-updater's
// download or quit-time installation, including for previously staged updates.
autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = false;

const UPDATES_DISABLED_MESSAGE =
  "Updates are disabled in this fork review build. Replace the application manually with a newer reviewed build.";

const IDLE: UpdaterDownloadState = { status: "idle" };

// Same shape as upstream's controller so the app menu and tray keep working.
export interface AutoUpdaterController {
  checkForUpdates: () => Promise<ManualUpdateCheckResult>;
  installUpdate: () => Promise<void>;
  getDownloadState: () => UpdaterDownloadState;
}

function disabledCheck(): ManualUpdateCheckResult {
  return { ok: false, error: UPDATES_DISABLED_MESSAGE, reason: "unavailable" };
}

export function setupAutoUpdater(
  _getWindows: () => readonly BrowserWindow[],
): AutoUpdaterController {
  const preferencesFilePath = updaterPreferencesPath(app.getPath("userData"));

  // Keep the IPC contract for existing renderer bundles without registering
  // update listeners, choosing an upstream feed, or scheduling any checks.
  ipcMain.handle(
    "updater:get-download-state",
    (): UpdaterDownloadState => IDLE,
  );
  ipcMain.handle("updater:download", () => {
    throw new Error(UPDATES_DISABLED_MESSAGE);
  });
  ipcMain.handle("updater:install", () => {
    throw new Error(UPDATES_DISABLED_MESSAGE);
  });
  ipcMain.handle("updater:get-preferences", (): Promise<UpdaterPreferences> =>
    loadUpdaterPreferences(preferencesFilePath),
  );
  ipcMain.handle(
    "updater:set-automatic-updates",
    async (_event, enabled: unknown): Promise<UpdaterPreferences> => {
      if (typeof enabled !== "boolean") {
        throw new TypeError("automaticUpdates must be a boolean");
      }
      const preferences = { automaticUpdates: false };
      await saveUpdaterPreferences(preferencesFilePath, preferences);
      return preferences;
    },
  );
  ipcMain.handle("updater:check", disabledCheck);

  return {
    checkForUpdates: async () => disabledCheck(),
    installUpdate: async () => {
      throw new Error(UPDATES_DISABLED_MESSAGE);
    },
    getDownloadState: () => IDLE,
  };
}
