import type { Entry, Profile, Run, SessionInfo } from './session';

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

export function metrics({ run, sets }: Session) {
  if (run) {
    const seconds = Math.round((run.minutes * 60) / run.km);
    return `${run.km} km · ${run.minutes} min · ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} /km`;
  }

  const reps = sets.reduce((sum, set) => sum + (set.reps ?? 0), 0);
  const volume = sets.reduce((sum, set) => sum + (set.kg ?? 0) * (set.reps ?? 0), 0);
  return [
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

export function summaryInput(session: Session) {
  const { run, sets, comment } = session;
  return {
    metrics: metrics(session),
    effort: run?.effort ?? sets[0]?.effort,
    comment,
    sets: sets.map(({ lift, kg, reps, note, setNumber }) => ({ lift, kg, reps, note, setNumber })),
  };
}

export function shortSummary(reply: unknown) {
  if (typeof reply !== 'string' || !reply.trim()) throw new Error('Empty session summary.');
  const text = reply.trim().split(/\n+/).slice(0, 3).join(' ').replace(/\s+/g, ' ');
  return text.length <= 120 ? text : `${text.slice(0, 119).replace(/\s+\S*$/, '')}…`;
}
