import { Capacitor } from "@capacitor/core";

const REMINDER_STORAGE_KEY = "savage_ai_friend_reminder_v1";
const ANDROID_NOTIFICATION_ID = 7001;

export interface ReminderSettings {
  enabled: boolean;
  time: string; // HH:MM (24h)
}

const REMINDER_MESSAGES = [
  "Still rehearsing your next excuse, or did you actually start?",
  "Quick check-in: did you do the thing, or are we pretending tomorrow is magic?",
  "Your goals called. They're still waiting on you to open the tab.",
];

export function loadReminderSettings(): ReminderSettings {
  try {
    const raw = localStorage.getItem(REMINDER_STORAGE_KEY);
    if (!raw) return { enabled: false, time: "20:00" };
    const parsed = JSON.parse(raw) as Partial<ReminderSettings>;
    const validTime =
      typeof parsed.time === "string" && /^\d{2}:\d{2}$/.test(parsed.time)
        ? parsed.time
        : "20:00";
    return {
      enabled: Boolean(parsed.enabled),
      time: validTime,
    };
  } catch {
    return { enabled: false, time: "20:00" };
  }
}

export function saveReminderSettings(settings: ReminderSettings): void {
  try {
    localStorage.setItem(REMINDER_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

export async function applyReminderSchedule(
  settings: ReminderSettings
): Promise<{ ok: boolean; message: string }> {
  saveReminderSettings(settings);

  if (window.desktopAPI?.setDailyReminder) {
    await window.desktopAPI.setDailyReminder(settings);
    return {
      ok: true,
      message: settings.enabled
        ? `Daily reminder scheduled for ${settings.time}.`
        : "Daily reminder turned off.",
    };
  }

  if (Capacitor.isNativePlatform()) {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    if (!settings.enabled) {
      await LocalNotifications.cancel({
        notifications: [{ id: ANDROID_NOTIFICATION_ID }],
      }).catch(() => {});
      return { ok: true, message: "Daily reminder turned off." };
    }

    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== "granted") {
      return {
        ok: false,
        message: "Notification permission was denied in Android settings.",
      };
    }

    const [hourStr, minuteStr] = settings.time.split(":");
    const hour = Math.min(23, Math.max(0, Number(hourStr) || 20));
    const minute = Math.min(59, Math.max(0, Number(minuteStr) || 0));
    const body =
      REMINDER_MESSAGES[Math.floor(Math.random() * REMINDER_MESSAGES.length)];

    await LocalNotifications.cancel({
      notifications: [{ id: ANDROID_NOTIFICATION_ID }],
    }).catch(() => {});

    await LocalNotifications.schedule({
      notifications: [
        {
          id: ANDROID_NOTIFICATION_ID,
          title: "Savage AI Friend",
          body,
          schedule: {
            on: { hour, minute },
            repeats: true,
            allowWhileIdle: true,
          },
        },
      ],
    });

    return {
      ok: true,
      message: `Daily reminder scheduled for ${settings.time}.`,
    };
  }

  return {
    ok: true,
    message: settings.enabled
      ? `Reminder preference saved (${settings.time}).`
      : "Daily reminder turned off.",
  };
}
