import test from 'node:test';
import assert from 'node:assert/strict';
import { metrics, personalRecords, savedSessions } from '../src/history.ts';
import { sample } from '../src/session.ts';
import { queueWorkout } from '../src/workoutSync.ts';

const date = '2026-12-26T07:00:00+05:30';
const prior = { date: '2026-12-23T07:00:00+05:30', lift: 'Bench', kg: 77.5, reps: 1 };
const sets = [[60, 5], [70, 3], [80, 1]].map(([kg, reps]) => ({
  date, sessionId: 'today', lift: 'Bench', kg, reps,
}));

test('reopening a workout shows only the first heaviest set above the strictly earlier best', () => {
  const history = [
    ...sets, prior, { ...prior, kg: 65 }, { ...prior, kg: 105, lift: 'Squat' },
    { ...prior, kg: 95, date }, { ...prior, kg: 90, date: '2026-12-27' },
    { ...prior, kg: 100, date: 'invalid' }, { ...prior, kg: 85, sessionId: 'today' },
  ];
  const session = savedSessions({ history: [...sets, prior] })[0];
  assert.equal(metrics(session), '3 sets · 9 reps · 590 kg × reps');
  assert.deepEqual([...personalRecords(session, history)], [[2, 77.5]]);
  const tied = { ...session, sets: [...sets, sets[2]] };
  assert.deepEqual([...personalRecords(tied, [{ ...prior, kg: 55 }])], [[2, 55]]);
  assert.equal(personalRecords(session, [{ ...prior, kg: 80 }]).size, 0);
});

test('no first-ever PR from sample placeholders, incomplete sets or ambiguous same-day dates', () => {
  const session = savedSessions({ history: sets })[0];
  const earlier = { ...prior, date: '2026-12-26T06:00:00+05:30' };
  const history = [
    ...sample.history, ...sets, { ...prior, reps: null }, { ...prior, kg: null },
    { ...earlier, details: { dateOnly: true } },
  ];
  assert.equal(personalRecords(session, history).size, 0);
  assert.deepEqual([...personalRecords(session, [earlier])], [[2, 77.5]]);
  assert.equal(personalRecords({ ...session, sets: [{ ...sets[2], reps: 0 }] }, [prior]).size, 0);
});

test('voice sets use normalized kilograms and keep the exercise and load basis distinct', () => {
  const exercise = { name: 'Barbell bench press', equipment: 'Barbell', basis: 'Total', unit: 'lb' };
  const profile = queueWorkout({ ...sample, history: [prior] }, 'a'.repeat(36), [
    { exercise, load: 160, reps: 2 },
    { exercise: { ...exercise, basis: 'PerHand', equipment: 'Dumbbell' }, load: 200, reps: 2 },
    { exercise, load: 180, reps: 1 },
  ], Date.parse(date));
  const session = savedSessions(profile)[0];
  assert.deepEqual([...personalRecords(session, profile.history)], [[2, 77.5]]);
  assert.equal(personalRecords(session, [{ ...prior, kg: 82 }]).size, 0);
});
