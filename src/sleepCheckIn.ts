import type { SleepSessionRecord } from 'react-native-health-connect';

export type SleepSession = Pick<SleepSessionRecord, 'startTime' | 'endTime' | 'metadata'>;

const hour = 60 * 60 * 1000;

export function sleepHistoryStart(now: Date) {
  const start = new Date(now);
  start.setDate(start.getDate() - 15);
  start.setHours(18, 0, 0, 0);
  return start;
}

export function unusuallyShortSleep(records: readonly SleepSession[], now: Date) {
  const today = now.toDateString();
  const earliest = sleepHistoryStart(now).getTime();
  const nights = new Map<string, Map<string, { duration: number; end: number }>>();
  for (const { startTime, endTime, metadata } of records) {
    const start = new Date(startTime);
    const end = new Date(endTime);
    const duration = end.getTime() - start.getTime();
    const source = metadata?.dataOrigin;
    if (!source || !(start.getTime() >= earliest && end <= now && duration >= 3 * hour && duration <= 14 * hour)) continue;
    const overnightStart = new Date(end);
    overnightStart.setDate(overnightStart.getDate() - 1);
    overnightStart.setHours(18, 0, 0, 0);
    const morning = new Date(end);
    morning.setHours(6, 0, 0, 0);
    if (start < overnightStart || start >= morning || end.getHours() < 4 || end.getHours() >= 12) continue;
    const day = end.toDateString();
    const sourceNights = nights.get(source) ?? new Map<string, { duration: number; end: number }>();
    if ((sourceNights.get(day)?.duration ?? 0) < duration) sourceNights.set(day, { duration, end: end.getTime() });
    nights.set(source, sourceNights);
  }
  const candidates = [...nights.values()].flatMap((sourceNights) => {
    const latest = sourceNights.get(today);
    return latest ? [{ latest, sourceNights }] : [];
  });
  const candidate = candidates.sort((a, b) => b.latest.duration - a.latest.duration || b.latest.end - a.latest.end)[0];
  if (!candidate || now.getTime() - candidate.latest.end > 12 * hour || candidate.latest.duration >= 6 * hour) return false;
  const history = [...candidate.sourceNights].filter(([day]) => day !== today)
    .map(([, night]) => night.duration).sort((a, b) => a - b);
  if (history.length < 3) return false;
  const median = (history[Math.floor((history.length - 1) / 2)] + history[Math.floor(history.length / 2)]) / 2;
  return median - candidate.latest.duration >= hour;
}
