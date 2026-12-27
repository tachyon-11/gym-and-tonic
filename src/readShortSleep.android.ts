import { sleepHistoryStart, unusuallyShortSleep, type SleepSession } from './sleepCheckIn';
import { canReadWearable } from './wearablePermissions';

export async function readShortSleep(now: Date, signal: AbortSignal) {
  const health = await import('react-native-health-connect');
  if (signal.aborted || await health.getSdkStatus() !== health.SdkAvailabilityStatus.SDK_AVAILABLE) return false;
  if (signal.aborted) return false;
  if (!(await health.initialize())) throw new Error('Health Connect did not initialize.');
  if (signal.aborted) return false;
  const permissions = await health.getGrantedPermissions();
  if (!canReadWearable(permissions, 'SleepSession')) return false;

  const records: SleepSession[] = [];
  let pageToken: string | undefined;
  do {
    if (signal.aborted) return false;
    const page = await health.readRecords('SleepSession', {
      timeRangeFilter: { operator: 'between', startTime: sleepHistoryStart(now).toISOString(), endTime: now.toISOString() },
      pageToken,
    });
    records.push(...page.records);
    pageToken = page.pageToken;
  } while (pageToken);
  return !signal.aborted && unusuallyShortSleep(records, now);
}
