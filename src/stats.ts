import type { Entry, Run } from './session';
import { exerciseCatalog } from './sets.ts';

export const muscles = ['Chest', 'Shoulders', 'Arms', 'Core', 'Legs', 'Back'];
export const presets = ['Last 7 days', 'Last 4 weeks', 'Last month'] as const;
export type Period = (typeof presets)[number] | { from: string; to: string };

export function progressRange(period: Period, today = new Date()) {
  const start = new Date(today);
  const end = new Date(today);
  start.setHours(0, 0, 0, 0);
  if (typeof period !== 'string') {
    const parse = (value: string) => {
      const date = new Date(`${value}T00:00:00`);
      return /^[1-9]\d{3}-\d\d-\d\d$/.test(value) && date.toLocaleDateString('sv-SE') === value
        ? date
        : null;
    };
    const from = parse(period.from);
    const to = parse(period.to);
    if (!from || !to || from > to || to > today) return null;
    to.setHours(23, 59, 59, 999);
    return { start: from, end: to < today ? to : today };
  }
  if (period === 'Last 7 days' || period === 'Last 4 weeks') {
    start.setDate(start.getDate() - (period === 'Last 7 days' ? 6 : 27));
  } else {
    const lastDay = new Date(start.getFullYear(), start.getMonth(), 0);
    start.setMonth(start.getMonth() - 1, Math.min(start.getDate(), lastDay.getDate()) + 1);
  }
  return { start, end };
}

export function weeklyBuckets(
  history: Entry[],
  weeks: number,
  today: Date,
  runs: Run[] = [],
  from?: Date,
) {
  const start = new Date(today);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7) - 7 * (weeks - 1));
  const buckets = Array.from({ length: weeks }, (_, index) => {
    const end = new Date(start);
    end.setDate(start.getDate() + 7 * (index + 1));
    return { end, days: new Set<string>(), sets: [] as Entry[], runs: [] as Run[] };
  });
  for (const entry of [...history, ...runs]) {
    const date = new Date(entry.date);
    if (!(date >= (from ?? start) && date <= today)) continue;
    const bucket = buckets.find((b) => date < b.end);
    if (!bucket) continue;
    bucket.days.add(date.toDateString());
    if ('lift' in entry) bucket.sets.push(entry);
    else bucket.runs.push(entry);
  }
  return buckets;
}

export function lastSet(history: Entry[], lift: string) {
  let latest: Entry | undefined;
  for (const entry of history) {
    if (entry.lift === lift && Date.parse(entry.date) >= (latest ? Date.parse(latest.date) : 0))
      latest = entry;
  }
  return latest;
}

export function weeklyStats(
  history: Entry[],
  range: number | Date,
  today = new Date(),
  runs: Run[] = [],
) {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
  const weeks =
    typeof range === 'number'
      ? range
      : 1 + Math.floor((day(today) - day(range) + ((range.getDay() + 6) % 7)) / 7);
  const buckets = weeklyBuckets(
    history,
    weeks,
    today,
    runs,
    typeof range === 'number' ? undefined : range,
  );
  const sets = buckets.flatMap((bucket) => bucket.sets);
  const distribution = muscles.map(
    (part) => sets.filter((e) => exerciseCatalog[e.lift]?.muscle === part).length,
  );
  return {
    buckets,
    sets,
    distribution,
    unassigned: sets.length - distribution.reduce((sum, count) => sum + count, 0),
    volume: sets.reduce((sum, e) => sum + (e.kg ?? 0) * (e.reps ?? 0), 0),
  };
}

export function exampleHistory(now = new Date()) {
  const data: Entry[] = [];
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  [2, 3, 2, 4, 3, 3, 2, 4, 3, 2, 5, 3].forEach((days, i) => {
    for (let d = 0; d < days; d++) {
      const date = new Date(monday);
      date.setDate(monday.getDate() + (i - 11) * 7 + Math.floor((d * 7) / days));
      if (date > now) continue;
      const moves = [
        ['Bench', 'Triceps extension', 'Shoulder press'],
        ['Squat', 'Deadlift', 'Crunch'],
        ['Lat pulldown', 'Cable row', 'Biceps curl'],
      ][d % 3];
      moves.forEach((lift, j) => {
        for (let set = 0; set < (j === 0 ? 4 : 2); set++) {
          data.push({
            lift,
            kg: [40, 20, 10][j] + 2.5 * Math.floor(i / 2) + d * 5,
            reps: 10 - set,
            date: date.toISOString(),
          });
        }
      });
    }
  });
  return data;
}
