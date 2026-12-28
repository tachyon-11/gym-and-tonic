import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { getAuth } from '@react-native-firebase/auth';
import { reminderAt, type WorkoutInvite } from './workoutInvite';

const prefix = 'circle-workout:';
const channel = 'circle-workouts';
const soloPrefix = 'solo-workout:';
const soloChannel = 'solo-workouts';
let pending = Promise.resolve();

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
  }),
});

function reconcile<T>(run: (scheduled: Notifications.NotificationRequest[]) => Promise<T>) {
  const next = pending.then(async () => run(
    await Notifications.getAllScheduledNotificationsAsync(),
  ));
  pending = next.then(() => undefined, () => undefined);
  return next;
}

export function clearOtherWorkoutReminders(owner?: string) {
  return reconcile(async (scheduled) => {
    for (const { identifier } of scheduled) {
      if ((identifier.startsWith(prefix) && (!owner || !identifier.startsWith(`${prefix}${owner}:`))) ||
          (identifier.startsWith(soloPrefix) && identifier !== `${soloPrefix}${owner ?? ''}`)) {
        await Notifications.cancelScheduledNotificationAsync(identifier);
      }
    }
  });
}

async function enableReminders(id: string, channelName: string) {
  const settings = await Notifications.setNotificationChannelAsync(id, {
    name: channelName, importance: AndroidImportance.DEFAULT,
  });
  if (id === soloChannel && (!settings || settings.importance === AndroidImportance.NONE)) return false;
  const permission = await Notifications.getPermissionsAsync();
  if (permission.granted || !permission.canAskAgain) return permission.granted;
  return (await Notifications.requestPermissionsAsync()).granted;
}

export function enableWorkoutReminders(channelName: string) {
  return enableReminders(channel, channelName);
}

export function soloWorkoutReminder(owner: string): Promise<number | undefined> {
  return reconcile(async (scheduled) => {
    const at = scheduled.find(({ identifier }) => identifier === `${soloPrefix}${owner}`)?.content.data?.at;
    return typeof at === 'number' && at > Date.now() ? at : undefined;
  });
}

export function cancelSoloWorkoutReminder(owner: string) {
  return reconcile(() => Notifications.cancelScheduledNotificationAsync(`${soloPrefix}${owner}`));
}

export async function scheduleSoloWorkoutReminder(owner: string, at: number, title: string, body: string) {
  if (!(await enableReminders(soloChannel, title))) return false;
  return reconcile(async () => {
    if (getAuth().currentUser?.uid !== owner) throw new Error('Account changed.');
    if (!Number.isFinite(at) || at <= Date.now()) throw new Error('Choose a valid date and time in the future.');
    await Notifications.scheduleNotificationAsync({
      identifier: `${soloPrefix}${owner}`, content: { title, body, data: { at } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: soloChannel },
    });
    return true;
  });
}

export function syncWorkoutReminders(owner: string, invites: WorkoutInvite[], title: string, body: string) {
  return reconcile(async (scheduled) => {
    const permission = await Notifications.getPermissionsAsync();
    const settings = await Notifications.getNotificationChannelAsync(channel);
    const enabled = permission.granted && !!settings && settings.importance !== AndroidImportance.NONE;
    const wanted = new Map<string, number>();
    if (enabled) {
      const now = Date.now();
      for (const invite of invites) {
        const date = reminderAt(invite, now);
        if (date !== undefined) wanted.set(`${prefix}${owner}:${invite.id}:${date}`, date);
      }
    }
    for (const { identifier } of scheduled) {
      if (identifier.startsWith(`${prefix}${owner}:`) && !wanted.delete(identifier)) {
        await Notifications.cancelScheduledNotificationAsync(identifier);
      }
    }
    for (const [identifier, date] of wanted) {
      if (date <= Date.now()) continue;
      await Notifications.scheduleNotificationAsync({
        identifier, content: { title, body },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: channel },
      });
    }
    return enabled;
  });
}
