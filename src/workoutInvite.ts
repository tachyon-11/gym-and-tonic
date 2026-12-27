export type WorkoutInvite = {
  id: string;
  from: string;
  at: number;
  routine: string;
  comment?: string;
  accepted: boolean;
};

export const workoutInviteCommentLimit = 160;

export function inviteGroup(invite: WorkoutInvite, partnerId: string, now: number) {
  if (invite.at <= now) return;
  return invite.accepted ? 'Confirmed' : invite.from === partnerId ? 'Received' : 'Sent';
}

export function reminderAt(invite: WorkoutInvite, now: number) {
  const at = invite.at - 30 * 60_000;
  return invite.accepted && at > now ? at : undefined;
}

export function inviteTime(date: string, time: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return NaN;
  const value = new Date(`${date}T${time}:00`);
  return localDate(value) === date && localTime(value) === time ? value.getTime() : NaN;
}

function localDate(value: Date) {
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}

function localTime(value: Date) {
  return `${pad(value.getHours())}:${pad(value.getMinutes())}`;
}

function pad(value: number) {
  return String(value).padStart(2, '0');
}
