import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { reminderAt, type WorkoutInvite } from './workoutInvite';

const prefix = 'circle-workout:';
const channel = 'circle-workouts';
let pending = Promise.resolve();

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
  }),
});

function reconcile<T>(run: (scheduled: Notifications.NotificationRequest[]) => Promise<T>) {
  const next = pending.then(async () => run(
    (await Notifications.getAllScheduledNotificationsAsync()).filter(({ identifier }) => identifier.startsWith(prefix)),
  ));
  pending = next.then(() => undefined, () => undefined);
  return next;
}

export function clearOtherWorkoutReminders(owner?: string) {
  return reconcile(async (scheduled) => {
    for (const { identifier } of scheduled) {
      if (!owner || !identifier.startsWith(`${prefix}${owner}:`)) {
        await Notifications.cancelScheduledNotificationAsync(identifier);
      }
    }
  });
}

export async function enableWorkoutReminders(channelName: string) {
  await Notifications.setNotificationChannelAsync(channel, {
    name: channelName, importance: AndroidImportance.DEFAULT,
  });
  const permission = await Notifications.getPermissionsAsync();
  if (permission.granted || !permission.canAskAgain) return permission.granted;
  return (await Notifications.requestPermissionsAsync()).granted;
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
