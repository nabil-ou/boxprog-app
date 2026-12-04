import 'expo-sqlite/localStorage/install';

import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

import { loadMyBookings, type Session } from '@/lib/booking';

type NotificationsModule = typeof import('expo-notifications');

const MISSING = 'Les notifications seront disponibles après la prochaine mise à jour de l’app.';

async function notifications(): Promise<NotificationsModule> {
  if (!requireOptionalNativeModule('ExpoNotificationScheduler')) throw new Error(MISSING);
  return import('expo-notifications');
}

const KEY = 'boxprog-session-reminder';
const ASKED_KEY = 'boxprog-session-reminder-asked';
const PREFIX = 'session-reminder-';
const CHANNEL = 'session-reminder';
/** Ancien rappel quotidien (jours d’entraînement de la box), remplacé par le rappel avant chaque séance réservée. */
const LEGACY_KEY = 'boxprog-reminder';
const LEGACY_PREFIX = 'wod-reminder-';
/** iOS garde au plus 64 notifications programmées par app. */
const MAX_SCHEDULED = 40;

export const REMINDER_DELAYS = [15, 30, 60, 120] as const;

export interface SessionReminderPref {
  enabled: boolean;
  /** Minutes avant le début de la séance. */
  minutesBefore: number;
}

const DEFAULT: SessionReminderPref = { enabled: true, minutesBefore: 60 };

export function formatDelay(minutes: number) {
  return minutes < 60 ? `${minutes} min` : `${minutes / 60} h`;
}

export function loadSessionReminder(): SessionReminderPref {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT };
    const parsed = JSON.parse(raw) as Partial<SessionReminderPref>;
    const minutes = Number(parsed.minutesBefore);
    return {
      enabled: parsed.enabled !== false,
      minutesBefore: (REMINDER_DELAYS as readonly number[]).includes(minutes) ? minutes : DEFAULT.minutesBefore,
    };
  } catch {
    return { ...DEFAULT };
  }
}

export function saveSessionReminder(pref: SessionReminderPref) {
  try {
    localStorage.setItem(KEY, JSON.stringify(pref));
  } catch {
    /* quota */
  }
}

export type NotificationPermission = 'granted' | 'undetermined' | 'blocked' | 'unavailable';

export async function notificationPermission(): Promise<NotificationPermission> {
  try {
    const Notifications = await notifications();
    const perm = await Notifications.getPermissionsAsync();
    if (perm.granted) return 'granted';
    return perm.canAskAgain ? 'undetermined' : 'blocked';
  } catch {
    return 'unavailable';
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  try {
    const Notifications = await notifications();
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return 'granted';
    if (!current.canAskAgain) return 'blocked';
    const next = await Notifications.requestPermissionsAsync();
    if (next.granted) return 'granted';
    return next.canAskAgain ? 'undetermined' : 'blocked';
  } catch {
    return 'unavailable';
  }
}

/**
 * Après une réservation confirmée : demande l’autorisation des notifications une seule fois,
 * si le rappel est activé. Les fois suivantes, la page Notifications permet de l’accorder.
 */
export async function askReminderPermissionOnce() {
  if (!loadSessionReminder().enabled) return;
  try {
    if (localStorage.getItem(ASKED_KEY)) return;
    localStorage.setItem(ASKED_KEY, '1');
  } catch {
    return;
  }
  await requestNotificationPermission();
}

function sessionStart(session: Session) {
  const [y, m, d] = session.day.split('-').map(Number);
  const [h, min] = session.start.split(':').map(Number);
  return new Date(y, m - 1, d, h, min);
}

let handlerReady = false;

function ensureHandler(Notifications: NotificationsModule) {
  if (handlerReady) return;
  handlerReady = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

async function apply(boxId: string, boxName: string) {
  const Notifications = await notifications();
  ensureHandler(Notifications);
  const cancel = async (prefix: string) => {
    const existing = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      existing
        .filter((item) => item.identifier.startsWith(prefix))
        .map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)),
    );
  };

  await cancel(LEGACY_PREFIX);
  try {
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    /* rien à nettoyer */
  }

  const pref = loadSessionReminder();
  // Charger avant d’annuler : sans réseau, on garde les rappels déjà programmés.
  const sessions = pref.enabled ? await loadMyBookings(boxId) : [];
  await cancel(PREFIX);
  if (!pref.enabled) return;
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Rappels de séance',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  const now = Date.now();
  const delay = formatDelay(pref.minutesBefore);
  const upcoming = sessions
    .filter((s) => s.status === 'booked')
    .map((s) => ({ session: s, at: sessionStart(s).getTime() - pref.minutesBefore * 60_000 }))
    .filter((r) => r.at > now + 5_000)
    .sort((a, b) => a.at - b.at)
    .slice(0, MAX_SCHEDULED);

  for (const { session, at } of upcoming) {
    await Notifications.scheduleNotificationAsync({
      identifier: `${PREFIX}${session.id}-${session.day}`,
      content: {
        title: `${session.type} à ${session.start}`,
        body: boxName ? `Ta séance commence dans ${delay} à ${boxName}.` : `Ta séance commence dans ${delay}.`,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(at),
        channelId: CHANNEL,
      },
    });
  }
}

let queue: Promise<void> = Promise.resolve();

/** Reprogramme un rappel avant chaque séance réservée à venir. Les appels se suivent pour ne pas se doubler. */
export function syncSessionReminders(boxId: string, boxName: string) {
  const run = queue.then(() => apply(boxId, boxName));
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

/** À appeler après une réservation ou une annulation. */
export async function onBookingsChanged(boxId: string, boxName: string, booked: boolean) {
  if (booked) await askReminderPermissionOnce();
  syncSessionReminders(boxId, boxName).catch(() => {});
}
