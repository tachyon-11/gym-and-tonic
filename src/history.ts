import { best, lifts, type Entry, type Profile, type Run, type SessionInfo } from './session.ts';

export type Session = SessionInfo & {
  id: string;
  date: string;
  name: string;
  sets: Entry[];
  run?: Run;
};

export function savedSessions(profile: Profile) {
  const sessions = new Map<string, Session>();
  for (const entry of profile.history) {
    if (entry.date === 'Demo') continue;
    // Older workouts shared a timestamp across all their sets.
    const id = entry.sessionId ?? `workout:${entry.date}`;
    const existing = sessions.get(id);
    if (existing) existing.sets.push(entry);
    else
      sessions.set(id, {
        ...entry.details,
        id,
        date: entry.date,
        name: entry.details?.name || 'Workout',
        sets: [entry],
      });
  }
  for (const [index, run] of (profile.runs ?? []).entries()) {
    if (run.restored && run.sessionId && sessions.has(run.sessionId)) continue;
    const id = run.sessionId ?? `run:${run.date}:${index}`;
    sessions.set(id, {
      ...run.details,
      id,
      date: run.date,
      name: run.details?.name || `${run.km} km run`,
      run,
      sets: [],
    });
  }
  return [...sessions.values()]
    .reverse()
    .sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0));
}

export function comebackGap(profile: Profile, now: Date) {
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - 7);
  cutoff.setHours(23, 59, 59, 999);
  const days = new Set<string>();
  let latest = -Infinity;
  for (const { date } of savedSessions(profile)) {
    const logged = new Date(date);
    const at = logged.getTime();
    if (!Number.isFinite(at) || at > now.getTime()) continue;
    if (at > cutoff.getTime()) return;
    latest = Math.max(latest, at);
    days.add(logged.toDateString());
  }
  return days.size >= 2 ? String(latest) : undefined;
}

function completedWeight(entry: Entry): entry is Entry & { kg: number } {
  return entry.kg !== null && Number.isFinite(entry.kg) && entry.kg > 0 &&
    entry.reps !== null && Number.isInteger(entry.reps) && entry.reps > 0;
}

export function personalRecords(session: Session, history: Entry[]) {
  const records = new Map<number, number>();
  const highest = new Map<string, { index: number; kg: number }>();
  session.sets.forEach((entry, index) => {
    if (!completedWeight(entry)) return;
    // Restore converts pounds to kg and keeps different equipment/load bases in the lift name.
    const lift = lifts.find((name) => best([entry], name)) ?? entry.lift;
    if (entry.kg > (highest.get(lift)?.kg ?? 0)) highest.set(lift, { index, kg: entry.kg });
  });
  if (!highest.size) return records;
  const time = Date.parse(session.date);
  const day = new Date(time).toDateString();
  const prior = history.filter((entry) => {
    if (entry.sessionId === session.id || !completedWeight(entry)) return false;
    const date = Date.parse(entry.date);
    if ((session.dateOnly || entry.details?.dateOnly) && new Date(date).toDateString() === day) return false;
    return date < time;
  });
  for (const [lift, { index, kg }] of highest) {
    const previous = best(prior, lift);
    if (previous && kg > previous) records.set(index, previous);
  }
  return records;
}

export function clock(seconds: number) {
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');
}

export function metrics({ run, sets, durationSeconds }: Session) {
  if (run) {
    const seconds = Math.round((run.minutes * 60) / run.km);
    return `${run.km} km · ${run.minutes} min · ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} /km`;
  }

  const reps = sets.reduce((sum, set) => sum + (set.reps ?? 0), 0);
  const volume = sets.reduce((sum, set) => sum + (set.kg ?? 0) * (set.reps ?? 0), 0);
  return [
    durationSeconds && clock(durationSeconds),
    `${sets.length} ${sets.length === 1 ? 'set' : 'sets'}`,
    reps && `${reps} ${reps === 1 ? 'rep' : 'reps'}`,
    volume && `${Number(volume.toFixed(1)).toLocaleString()} kg × reps`,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function sessionTime(session: Session) {
  const date = new Date(session.date);
  if (!Number.isFinite(date.getTime())) return session.date;
  return session.dateOnly
    ? date.toLocaleDateString()
    : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function recapKey(session: Session) {
  return `gym-tonic.recap.${session.id}.${session.sets.length}`;
}

function improvement(session: Session, history: Entry[]) {
  const monday = new Date(session.date);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const lastMonday = new Date(monday);
  lastMonday.setDate(lastMonday.getDate() - 7);
  const previous = history.filter(({ date }) => {
    const day = new Date(date);
    return day >= lastMonday && day < monday;
  });
  for (const { lift, kg, reps } of session.sets) {
    if (!kg || !reps) continue;
    const best = previous.reduce(
      (max, set) => (set.lift === lift && set.kg === kg ? Math.max(max, set.reps ?? 0) : max),
      0,
    );
    if (best && reps > best) return { lift, kg, reps, lastWeekBestReps: best };
  }
}

export function summaryInput(session: Session, history: Entry[] = []) {
  const { run, sets, comment } = session;
  return {
    oneLine:
      !run &&
      !comment?.trim() &&
      !session.exerciseNotes?.length &&
      !sets.some((set) => set.note?.trim()),
    exerciseNotes: session.exerciseNotes,
    improvement: run ? undefined : improvement(session, history),
    metrics: metrics(session),
    effort: run?.effort ?? sets[0]?.effort,
    comment,
    sets: sets.map(({ lift, kg, reps, note, setNumber }) => ({ lift, kg, reps, note, setNumber })),
  };
}

export function shortSummary(reply: unknown, oneLine = false) {
  if (typeof reply !== 'string' || !reply.trim()) throw new Error('Empty session summary.');
  const text = reply.trim().split(/\n+/).slice(0, 3).join(' ').replace(/\s+/g, ' ');
  const summary = oneLine ? text.split(/(?<=[.!?])\s/)[0] : text;
  const limit = oneLine ? 80 : 120;
  return summary.length <= limit
    ? summary
    : `${summary.slice(0, limit - 1).replace(/\s+\S*$/, '')}…`;
}
