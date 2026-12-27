import type { WorkoutInvite } from './workoutInvite';

export async function clearOtherWorkoutReminders(_owner?: string) {}
export async function syncWorkoutReminders(_owner: string, _invites: WorkoutInvite[], _title: string, _body: string) {
  return false;
}
export async function enableWorkoutReminders(_channelName: string) {
  return false;
}
export async function soloWorkoutReminder(_owner: string): Promise<number | undefined> {
  return undefined;
}
export async function cancelSoloWorkoutReminder(_owner: string) {}
export async function scheduleSoloWorkoutReminder(_owner: string, _at: number, _title: string, _body: string) {
  return false;
}
