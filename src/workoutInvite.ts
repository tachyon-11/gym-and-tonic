export type WorkoutInvite = {
  id: string;
  from: string;
  at: number;
  routine: string;
  comment?: string;
  accepted: boolean;
};

export const workoutInviteCommentLimit = 160;
export const slotLimit = 14;
const weekMinutes = 7 * 1440;
const ist = 330 * 60_000;

export function validSlots(slots: unknown): slots is number[] {
  return Array.isArray(slots) && slots.length <= slotLimit && new Set(slots).size === slots.length &&
    slots.every((slot) => Number.isInteger(slot) && slot >= 0 && slot < weekMinutes && slot % 30 === 0);
}

export function mutualTimes(own: number[], shared: number[] = [], now = Date.now()) {
  if (!validSlots(own) || !validSlots(shared)) return [];
  const [monday] = planWeek(now);
  return own.filter((slot) => shared.includes(slot)).map((slot) => {
    const at = monday + slot * 60_000;
    return at > now ? at : at + weekMinutes * 60_000;
  }).sort((a, b) => a - b);
}

export function pastPlans(plans: WorkoutInvite[] = [], current: WorkoutInvite | null | undefined, now: number) {
  return (current ? [current, ...plans] : plans).filter((plan) => plan.accepted && plan.at <= now).slice(0, 12);
}

const demoPlanDates = ['11-07', '11-14', '11-21', '11-28', '12-05', '12-13', '12-19', '12-26'];
export const demoPlans = demoPlanDates.map((date, index) => ({
  id: `week-${index + 1}`, from: 'ujjwal', routine: 'Upper push', accepted: true,
  at: Date.parse(`2026-${date}T07:00:00+05:30`),
}));

export function planWeek(at: number) {
  const day = new Date(at + ist);
  const monday = day.getUTCDate() - (day.getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, offset) =>
    Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), monday + offset) - ist);
}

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

export function localDate(value: Date) {
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}

export function localTime(value: Date) {
  return `${pad(value.getHours())}:${pad(value.getMinutes())}`;
}

function pad(value: number) {
  return String(value).padStart(2, '0');
}
