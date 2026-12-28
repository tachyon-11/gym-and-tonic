import type { Entry, Profile, Run } from './session';

export type Snapshot = {
  history: Entry[];
  runs: Run[];
  active?: { id: string; sets: number };
  revision: number;
};

function check(value: unknown): asserts value {
  if (!value) throw new Error('Incomplete or unsupported workout history. No data was replaced.');
}

function record(value: unknown): Record<string, unknown> {
  check(value && typeof value === 'object' && !Array.isArray(value));
  return value as Record<string, unknown>;
}

function positive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export function addWorkout(snapshot: Snapshot, id: string, raw: string) {
  const w = record(JSON.parse(raw));
  check(
    w.id === id &&
      typeof w.start === 'number' &&
      Number.isSafeInteger(w.start) &&
      positive(w.end) &&
      w.end >= w.start &&
      Array.isArray(w.sets),
  );
  const date = new Date(w.start).toISOString();
  const sessionId = `android:${id}`;
  const title = w.plan && record(w.plan).name;
  const meta = record(w.details ?? {});
  const details = {
    durationSeconds: positive(meta.durationSeconds) && Number.isSafeInteger(meta.durationSeconds)
      ? meta.durationSeconds : undefined,
    exerciseNotes: Array.isArray(meta.exerciseNotes)
      ? meta.exerciseNotes.flatMap((item: unknown) => {
          if (!item || typeof item !== 'object' || !('lift' in item) || !('note' in item) ||
              typeof item.lift !== 'string' || typeof item.note !== 'string') return [];
          return [{ lift: item.lift, note: item.note }];
        })
      : undefined,
    name: typeof meta.name === 'string' ? meta.name : typeof title === 'string' ? title : 'Workout',
    place: typeof meta.place === 'string' ? meta.place : undefined,
    comment: typeof meta.comment === 'string' ? meta.comment : undefined,
    dateOnly: meta.dateOnly === true,
  };
  const effort = positive(w.effort) && w.effort <= 10 ? w.effort : undefined;
  const counts = new Map<string, number>();
  for (const rawSet of w.sets) {
    const row = record(rawSet);
    const { name, equipment, basis, unit } = record(row.exercise);
    check(
      typeof name === 'string' &&
        name.trim() &&
        typeof equipment === 'string' &&
        equipment.trim() &&
        typeof basis === 'string',
    );
    const { load, reps, seconds, meters } = row;
    const timed = basis === 'Cardio' || basis === 'Hold';
    const loaded = ['Added', 'Total', 'PerHand', 'Assisted'].includes(basis);
    if (timed) {
      check(
        load == null &&
          reps == null &&
          (seconds == null || (positive(seconds) && Number.isInteger(seconds))) &&
          (meters == null || (basis === 'Cardio' && positive(meters))) &&
          (seconds || meters),
      );
    } else {
      check(positive(reps) && Number.isInteger(reps) && meters == null && seconds == null);
      check(
        loaded
          ? positive(load) && (unit === 'kg' || unit === 'lb')
          : basis === 'Bodyweight' && load == null,
      );
    }
    const run =
      basis === 'Cardio' && /^(run|running)$/i.test(name) && positive(seconds) && positive(meters);
    if (run && positive(meters) && positive(seconds)) {
      snapshot.runs.push({
        date,
        sessionId,
        details,
        km: meters / 1000,
        minutes: seconds / 60,
        effort,
        restored: true,
      });
    }
    const canonical = name
      .replace(/^(barbell )?bench( press)?$/i, 'Bench')
      .replace(/^incline (bench )?press$/i, 'Incline bench');
    const lift =
      typeof row.catalog === 'string'
        ? row.catalog
        : basis === 'Total' && equipment === 'Barbell'
          ? canonical
          : `${canonical} · ${equipment} · ${basis}`;
    const setNumber = (counts.get(lift) ?? 0) + 1;
    counts.set(lift, setNumber);
    const measurement = timed
      ? [seconds && `${seconds} s`, meters && `${meters} m`].filter(Boolean).join(' · ')
      : [load && `${load} ${unit}`, `${reps} ${reps === 1 ? 'rep' : 'reps'}`].filter(Boolean).join(' × ');
    snapshot.history.push({
      sessionId,
      date,
      details,
      lift,
      setNumber,
      restored: true,
      measurement,
      effort,
      note: typeof row.note === 'string' ? row.note : undefined,
      reps: positive(reps) ? reps : null,
      kg: positive(load) && basis !== 'Assisted' ? load * (unit === 'lb' ? 0.45359237 : 1) : null,
    });
  }
}

// The native client appends ordered deltas, not a collection of current workouts.
export async function restore(
  head: unknown,
  read: (revision: number) => Promise<unknown>,
  prior?: Profile,
): Promise<Snapshot> {
  const slots = new Map<string, string>();
  const info = record(head);
  const revision = info.revision;
  check(typeof revision === 'number' && Number.isSafeInteger(revision) && revision >= 0);
  const cursor = prior?.syncCursor ?? 0;
  check(cursor <= revision);
  const touched = new Set<string>();
  for (let first = cursor + 1; first <= revision; first += 8) {
    const page: unknown[] = await Promise.all(
      Array.from({ length: Math.min(8, revision - first + 1) }, (_, n) => read(first + n)),
    );
    for (const [index, raw] of page.entries()) {
      const event = record(raw);
      check(
        typeof event.body === 'string' && typeof event.key === 'string' && positive(event.occurred),
      );
      const change = record(JSON.parse(event.body));
      check(
        change.key === event.key &&
          change.occurred === event.occurred &&
          Array.isArray(change.remove),
      );
      if (first + index === revision) check(event.key === info.key);
      for (const key of change.remove) {
        check(typeof key === 'string');
        touched.add(key);
        slots.delete(key);
      }
      for (const [key, value] of Object.entries(record(change.put))) {
        check(typeof value === 'string');
        touched.add(key);
        if (key.startsWith('workout/') || key === 'active') slots.set(key, value);
      }
    }
  }
  const keep = (row: Entry | Run) =>
    row.restored && !touched.has(`workout/${row.sessionId?.slice(8)}`);
  const snapshot: Snapshot = {
    history: cursor ? prior!.history.filter(keep) : [],
    runs: cursor ? (prior!.runs ?? []).filter(keep) : [],
    revision,
    active: cursor && !touched.has('active') ? prior?.cloudActive : undefined,
  };
  for (const [slot, value] of slots) {
    if (slot === 'active') {
      const active = record(JSON.parse(value));
      check(
        typeof active.id === 'string' &&
          active.end == null &&
          Array.isArray(active.sets) &&
          !slots.has(`workout/${active.id}`),
      );
      snapshot.active = { id: active.id, sets: active.sets.length };
    } else addWorkout(snapshot, slot.slice('workout/'.length), value);
  }
  return snapshot;
}

export function mergeCloud(p: Profile, snapshot: Snapshot): Profile {
  const byDate = (a: { date: string }, b: { date: string }) =>
    Date.parse(a.date) - Date.parse(b.date);
  return {
    ...p,
    history: [
      ...p.history.filter((e) => !e.restored && e.date !== 'Demo'),
      ...snapshot.history,
    ].sort(byDate),
    runs: [...(p.runs ?? []).filter((e) => !e.restored), ...snapshot.runs].sort(byDate),
    cloudRevision: snapshot.revision,
    syncCursor: snapshot.revision,
    cloudActive: snapshot.active,
    openSets: snapshot.active?.sets,
  };
}
