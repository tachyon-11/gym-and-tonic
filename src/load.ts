import { goals, type Entry, type Profile } from './session.ts';
import { weeklyBuckets } from './stats.ts';
import { exerciseCatalog, exercises } from './sets.ts';

const activities = [...exercises, 'Running'];

function goalActivities(text: string) {
  const positive = text
    .toLowerCase()
    .split(/[,;.!]|\b(?:but|and)\b/)
    .filter(
      (clause) => !/\b(?:not|no|avoid|skip|don't|isn't|instead of|rather than)\b/.test(clause),
    )
    .join(' ');
  return exercises.filter((name) => positive.search(exerciseCatalog[name].pattern) !== -1);
}

export function validPriorities(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every((name) => activities.includes(name)) &&
    new Set(value).size === value.length
  );
}

function median(values: number[]) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return (sorted[mid] + sorted[sorted.length - 1 - mid]) / 2;
}

function relative(value: number, baseline: number) {
  return baseline ? Math.min(1.15, Math.max(0.25, value / baseline)) : 1;
}

function medianDailyBests(sets: Entry[]) {
  const days = new Map<string, Map<string, number>>();
  for (const set of sets) {
    if (!set.kg) continue;
    const day = new Date(set.date).toDateString();
    const byDay = days.get(set.lift) ?? new Map<string, number>();
    byDay.set(day, Math.max(byDay.get(day) ?? 0, set.kg));
    days.set(set.lift, byDay);
  }
  return new Map([...days].map(([lift, values]) => [lift, median([...values.values()])]));
}

export type DailySteps = Readonly<Record<string, number>>;

export function stepDayBoundaries(now: Date) {
  const weekday = (now.getDay() + 6) % 7;
  return Array.from({ length: weekday + 2 }, (_, i) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - weekday + i));
}

export function tonicLoad(p: Profile, now = new Date(), dailySteps: DailySteps = {}) {
  // Four completed scoring weeks plus four earlier weeks for their references.
  const buckets = weeklyBuckets(p.history, 9, now, p.runs);
  const emphasis = new Set(p.goals.map((tag) => goals[tag]?.emphasis).filter(Boolean));
  const liftFactor = emphasis.size === 1 && emphasis.has('lift') ? 1.2 : 1;
  const runFactor = emphasis.size === 1 && emphasis.has('run') ? 1.2 : 1;
  const focus = p.focus ?? [];
  const focusFactor = (area: string) => focus.includes(area) ? 1.15 : 1;
  const local = goalActivities(p.goal);
  function score(offset: number, priorities: string[]) {
    const { sets, days, runs } = buckets[offset + 4];
    const previous = buckets.slice(offset, offset + 4);
    const ref = medianDailyBests(previous.flatMap((b) => b.sets));
    const priorRuns = previous.flatMap((b) => b.runs);
    const speed = median(priorRuns.map((r) => r.km / r.minutes));
    let total = 0;
    const work = new Map<string, number>();
    function add(name: string, points: number, ratio: number, defaultFactor: number) {
      const factor = !priorities.length
        ? defaultFactor
        : priorities.includes(name)
          ? 1.25 + Math.max(0, ratio - 1)
          : 0.75;
      total += points * factor;
      work.set(name, (work.get(name) ?? 0) + points);
    }
    for (const set of sets) {
      if (set.reps === null) continue;
      const part = exerciseCatalog[set.lift]?.muscle;
      const ratio = set.kg ? relative(set.kg, ref.get(set.lift) ?? 0) : 1;
      const effort = (set.effort ?? 6) / 6;
      const points = 5 * Math.sqrt(Math.min(set.reps, 20) / 10) * ratio ** 1.6 * effort;
      add(
        part ? set.lift : 'Other',
        points,
        ratio,
        liftFactor * (part ? focusFactor(part) : 1),
      );
    }
    for (const run of runs) {
      const ratio = relative(run.km / run.minutes, speed);
      add(
        'Running',
        ((run.minutes * (run.effort ?? 6)) / 6) * ratio,
        ratio,
        runFactor * focusFactor('Cardio'),
      );
    }
    return {
      total: Math.round(total),
      activeDays: days.size,
      activityLoad: Object.fromEntries([...work].map(([name, n]) => [name, Math.round(n)])),
    };
  }
  const history = [0, 1, 2, 3].map((offset) => score(offset, local));
  const first = history.findIndex((w) => w.activeDays > 0);
  const tracked = first < 0 ? [] : history.slice(first);
  const calibrating = history.filter((w) => w.activeDays > 0).length < 2;
  const planned = p.days.length;
  const total = tracked.reduce((sum, w) => sum + w.total, 0);
  const base = total ? Math.max(1, Math.round(total / tracked.length)) : 30 * (planned || 3);
  const lower = Math.max(1, Math.round(base * 0.9));
  const week = buckets[7].end.toDateString();
  const inputs = {
    week,
    statedGoal: p.goal,
    activities,
    goals: p.goals,
    focus,
    plannedDays: planned,
    history,
    lower,
    upper: base,
  };
  const context = JSON.stringify(inputs);
  const accepted = p.loadGoal;
  const goal =
    accepted?.week === week &&
    accepted.context === context &&
    validPriorities(accepted.priorities) &&
    accepted.target >= lower &&
    accepted.target <= base
      ? accepted
      : undefined;
  const priorities = goal?.priorities ?? local;
  const current = score(4, priorities);
  const runDays = new Set(buckets[8].runs.map((run) => new Date(run.date).toDateString()));
  let stepPoints = 0;
  for (const day of stepDayBoundaries(now).slice(0, -1)) {
    const key = day.toDateString();
    const steps = dailySteps[key];
    if (Number.isSafeInteger(steps) && steps > 0 && !runDays.has(key)) {
      stepPoints += Math.min(3, Math.floor(steps / 2000));
    }
  }
  return {
    current: { ...current, total: current.total + Math.min(15, stepPoints) },
    history,
    inputs,
    context,
    week,
    calibrating,
    goal,
    target: goal?.target ?? base,
    priorities,
  };
}
