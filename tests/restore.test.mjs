import test from 'node:test';
import assert from 'node:assert/strict';
import { restore, mergeCloud } from '../src/restore.ts';
import { best, sample } from '../src/session.ts';
import { weeklyStats } from '../src/stats.ts';
import { savedSessions } from '../src/history.ts';
import { queueSession, queueWorkout } from '../src/workoutSync.ts';
import { randomUUID } from 'node:crypto';

const start = Date.parse('2026-12-20T10:00:00Z');
const exercise = { name: 'Bench press', equipment: 'Barbell', basis: 'Total', unit: 'lb' };
const workout = {
  id: 'a',
  start,
  lastEdit: start,
  end: start,
  sets: [{ exercise, reps: 8, load: 100 }],
};
const event = (key, put, remove = []) => ({
  key,
  occurred: start,
  body: JSON.stringify({
    key,
    occurred: start,
    put: Object.fromEntries(Object.entries(put).map(([k, v]) => [k, JSON.stringify(v)])),
    remove,
  }),
});
function read(events) {
  return restore({ revision: events.length, key: events.at(-1)?.key }, async (i) => events[i - 1]);
}
test('replay applies edits and deletes, never counts active sets, and refresh is idempotent', async () => {
  const data = await read([
    event('one', { 'workout/a': workout }),
    event('two', {
      'workout/a': { ...workout, sets: [{ exercise, reps: 10, load: 100 }] },
      active: { ...workout, id: 'open', end: undefined },
    }),
  ]);
  const restored = mergeCloud({ ...sample, history: [] }, data);
  assert.equal(restored.history.length, 1);
  assert.equal(restored.history[0].lift, 'Bench');
  assert.equal(restored.history[0].reps, 10);
  assert.ok(Math.abs(restored.history[0].kg - 45.359237) < 0.00001);
  assert.equal(data.active?.id, 'open');
  assert.deepEqual(mergeCloud(restored, data), restored);
  const deleted = await read([
    event('one', { 'workout/a': workout }),
    event('two', {}, ['workout/a']),
  ]);
  const local = { lift: 'Squat', kg: 10, reps: 1, date: new Date(start).toISOString() };
  assert.deepEqual(
    mergeCloud({ ...restored, history: [local, ...restored.history] }, deleted).history,
    [local],
  );
});
test('mixed workout stays together, assistance does not inflate volume', async () => {
  const sets = [
    {
      exercise: { name: 'Pull-up', equipment: 'Machine', unit: 'kg', basis: 'Assisted' },
      load: 20,
      reps: 8,
    },
    { exercise: { name: 'Run', equipment: 'None', basis: 'Cardio' }, meters: 2000, seconds: 720 },
    { exercise: { name: 'Plank', equipment: 'None', basis: 'Hold' }, seconds: 45 },
  ];
  const p = mergeCloud(
    { ...sample, history: [] },
    await read([event('x', { 'workout/a': { ...workout, sets } })]),
  );
  assert.equal(savedSessions(p).length, 1);
  assert.equal(savedSessions(p)[0].sets.length, 3);
  assert.equal(weeklyStats(p.history, 4, new Date(start), p.runs).volume, 0);
  assert.equal(p.runs[0].minutes, 12);
});

test('saved voice workouts update Profile records without mixing exercise variants', async () => {
  const profile = {
    ...sample,
    history: [{ lift: 'Bench', kg: 60, reps: 1, date: new Date(start - 1).toISOString() }],
  };
  const sets = [
    { exercise: { ...exercise, name: 'Back squat', unit: 'kg' }, reps: 3, load: 100 },
    { exercise: { ...exercise, name: 'Barbell Deadlift', unit: 'kg' }, reps: 2, load: 120 },
    { exercise: { ...exercise, name: 'Front squat', unit: 'kg' }, reps: 1, load: 120 },
    { exercise: { ...exercise, name: 'Incline bench press', unit: 'kg' }, reps: 1, load: 80 },
    { exercise: { ...exercise, name: 'Squat', equipment: 'Machine', unit: 'kg' }, reps: 1, load: 150 },
  ];
  const saved = queueWorkout(profile, randomUUID(), sets, start);
  const synced = mergeCloud(profile, await read(saved.pendingWrites));
  for (const { history } of [saved, synced]) {
    assert.equal(best(history, 'Squat'), 100);
    assert.equal(best(history, 'Deadlift'), 120);
    assert.equal(best(history, 'Bench'), 60);
  }
});
test('reject incomplete or inconsistent snapshots', async () => {
  await assert.rejects(read([undefined, event('b', {})]));
  await assert.rejects(read([{ ...event('a', {}), key: 'wrong' }]));
  await assert.rejects(read([event('a', { 'workout/wrong': workout })]));
  await assert.rejects(
    read([event('a', { 'workout/a': { ...workout, sets: [{ exercise, reps: 0 }] } })]),
  );
});

test('manual save round-trips on a second phone and only fetches subsequent changes', async () => {
  const id = randomUUID();
  const local = queueSession(
    {
      ...sample,
      history: [
        {
          sessionId: id,
          date: new Date(start).toISOString(),
          kg: 35,
          reps: 9,
          lift: 'Bench',
          note: 'steady',
          details: { durationSeconds: 3723, exerciseNotes: [{ lift: 'Bench', note: 'Slow tempo' }] },
          effort: 7,
        },
      ],
    },
    id,
  );
  const first = mergeCloud({ ...sample, history: [] }, await read(local.pendingWrites));
  assert.equal(first.history.length, 1);
  assert.equal(first.history[0].note, 'steady');
  const session = savedSessions(first)[0];
  assert.equal(session.durationSeconds, 3723);
  assert.deepEqual(session.exerciseNotes, [{ lift: 'Bench', note: 'Slow tempo' }]);
  assert.equal(first.history[0].effort, 7);
  const second = queueWorkout(first, randomUUID(), workout.sets, start + 1);
  const delta = second.pendingWrites[0];
  const snapshot = await restore(
    { revision: 2, key: delta.key },
    async (n) => {
      assert.equal(n, 2);
      return delta;
    },
    second,
  );
  assert.equal(snapshot.history.length, 2);
  assert.equal(new Set(snapshot.history.map((e) => e.sessionId)).size, 2);
  const deleted = event('del', {}, [`workout/${id}`]);
  const remaining = await restore(
    { revision: 3, key: 'del' },
    async () => deleted,
    mergeCloud(second, snapshot),
  );
  assert.equal(remaining.history.length, 1);
});
