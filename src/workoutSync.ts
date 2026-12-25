import { addWorkout, type Snapshot } from './restore.ts';
import type { Profile, SessionInfo } from './session';

export type Mutation = NonNullable<Profile['pendingWrites']>[number];
export type Lift = {
  exercise: { name: string; equipment: string; basis: string; unit?: string };
  reps?: number;
  load?: number;
  seconds?: number;
  meters?: number;
  catalog?: string;
  note?: string;
};

// Only append a new session. Never rewrite another device's active workout or personal settings.
export function queueWorkout(
  p: Profile,
  key: string,
  sets: Lift[],
  start: number,
  details?: SessionInfo,
  effort?: number,
): Profile {
  if (!/^[a-f0-9-]{36}$/.test(key) || !sets.length) throw new Error('Invalid workout');
  const occurred = Date.now();
  const raw = JSON.stringify({
    id: key,
    start,
    lastEdit: start,
    end: start,
    sets,
    details,
    effort,
  });
  const snapshot: Snapshot = { history: [], runs: [], revision: 0 };
  addWorkout(snapshot, key, raw);
  const body = JSON.stringify({ key, occurred, put: { [`workout/${key}`]: raw }, remove: [] });
  const pendingWrites = [...(p.pendingWrites ?? []), { key, occurred, body }];
  return {
    ...p,
    pendingWrites,
    history: [...p.history, ...snapshot.history],
    runs: [...(p.runs ?? []), ...snapshot.runs],
  };
}

export function queueSession(p: Profile, key: string) {
  const entries = p.history.filter((e) => e.sessionId === key);
  const run = p.runs?.find((e) => e.sessionId === key);
  const first = run ?? entries[0];
  if (!first) throw new Error('Missing session');
  const sets: Lift[] = run
    ? [
        {
          exercise: { name: 'Running', equipment: 'None', basis: 'Cardio' },
          seconds: Math.max(1, Math.round(run.minutes * 60)),
          meters: run.km * 1000,
        },
      ]
    : entries.map((e) => {
        if (!e.reps) throw new Error('Enter reps for each set.');
        return {
          exercise: {
            name: e.lift,
            equipment: e.kg === null ? 'None' : 'Unspecified',
            basis: e.kg === null ? 'Bodyweight' : 'Total',
            unit: e.kg === null ? 'bodyweight' : 'kg',
          },
          load: e.kg ?? undefined,
          reps: e.reps,
          catalog: e.lift,
          note: e.note,
        };
      });
  const clean = {
    ...p,
    history: p.history.filter((e) => e.sessionId !== key),
    runs: p.runs?.filter((e) => e.sessionId !== key),
  };
  return queueWorkout(clean, key, sets, Date.parse(first.date), first.details, first.effort);
}
