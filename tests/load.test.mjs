import test from 'node:test';
import assert from 'node:assert/strict';
import { stepDayBoundaries, tonicLoad } from '../src/load.ts';
import { sample } from '../src/session.ts';

const now = new Date(2026, 11, 25, 15);
const date = (days) => new Date(2026, 11, 25 - days, 10).toISOString();
const lift = (kg, days = 0, effort = 6) => ({
  lift: 'Bench',
  kg,
  reps: 10,
  effort,
  date: date(days),
});
const profile = { ...sample, goals: [], history: [lift(25, 7), lift(25, 14)] };
const score = (entries, p = profile) =>
  tonicLoad({ ...p, history: [...p.history, ...entries] }, now);

test('a skipped local midnight does not shift the other step boundaries', () => {
  const previous = process.env.TZ;
  process.env.TZ = 'America/Santiago';
  try {
    const boundaries = stepDayBoundaries(new Date(2026, 8, 6, 12));
    assert.equal(boundaries[0].getDate(), 31);
    assert.deepEqual(boundaries.map((day) => day.getHours()), [0, 0, 0, 0, 0, 0, 1, 0]);
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});

test('steps add a capped current-week bonus without affecting training days or AI inputs', () => {
  const sunday = new Date(2026, 11, 27, 15);
  const key = (day) => new Date(2026, 11, day).toDateString();
  const p = { ...profile, runs: [{ km: 5, minutes: 30, date: date(0) }] };
  const baseline = tonicLoad(p, sunday);
  const result = tonicLoad(p, sunday, {
    [key(20)]: 12000, [key(21)]: 8200, [key(22)]: 1999, [key(23)]: 4000,
    [key(24)]: Infinity, [key(25)]: 12000, [key(26)]: 2400, [key(27)]: 5000, [key(28)]: 12000,
  });
  assert.equal(result.current.total - baseline.current.total, 8);
  assert.equal(result.current.activeDays, baseline.current.activeDays);
  assert.equal(result.target, baseline.target);
  assert.equal(result.context, baseline.context);
  const fullWeek = Object.fromEntries([21, 22, 23, 24, 25, 26, 27].map((day) => [key(day), 12000]));
  assert.equal(tonicLoad(p, sunday, fullWeek).current.total - baseline.current.total, 15);
});

test('same 750 kg tonnage scores differently and effort and focus matter', () => {
  const hard = Array(3).fill(lift(25));
  const easy = Array(5).fill(lift(15));
  assert.equal(score(hard).current.total, 15);
  assert.equal(score(easy).current.total, 11);
  assert.ok(score([lift(25, 0, 8)]).current.total > score([lift(25, 0, 4)]).current.total);
  assert.ok(
    score(hard, { ...profile, focus: ['Chest'] }).current.total > score(hard).current.total,
  );
  assert.ok(
    score(hard, { ...profile, history: [lift(40, 7)] }).current.total < score(hard).current.total,
  );
});

test('the target stays stable through the week, points pass 100 and accepted targets expire', () => {
  const base = score([]);
  const history = Array(30).fill(lift(25));
  assert.equal(score(history).target, base.target);
  assert.ok(score(history).current.total > 100);
  const loadGoal = {
    priorities: ['Bench'],
    week: base.week,
    context: base.context,
    target: base.inputs.lower,
    reason: 'Steady week',
  };
  assert.equal(score(history, { ...profile, loadGoal }).goal, loadGoal);
  assert.equal(score([], { ...profile, loadGoal, goals: ['Running'] }).goal, undefined);
  assert.equal(score([], { ...profile, loadGoal: { ...loadGoal, target: 999 } }).goal, undefined);
  assert.equal(tonicLoad({ ...profile, loadGoal }, new Date(2026, 11, 28)).goal, undefined);
});

test('running uses effort, speed history and goal preferences without double-counting days', () => {
  const run = { km: 5, minutes: 30, effort: 6, date: date(0) };
  assert.equal(
    score([], { ...profile, runs: [{ ...run, effort: undefined }] }).current.total,
    score([], { ...profile, runs: [run] }).current.total,
  );
  const running = (goals, prior, effort = 6) =>
    score([lift(25)], {
      ...profile,
      goals,
      runs: [
        { ...run, effort },
        { ...run, km: prior, date: date(7) },
      ],
    }).current;
  const lean = running(['Lean down'], 5);
  const strong = running(['Strength'], 5);
  assert.equal(lean.activeDays, 1);
  assert.ok(lean.total > strong.total);
  assert.equal(running(['Strength', 'Lean down'], 5).total, running([], 5).total);
  assert.equal(running(['Hybrid', 'Strength'], 5).total, running([], 5).total);
  assert.ok(running(['Lean down'], 6).total < lean.total);
  assert.ok(running(['Lean down'], 5, 4).total < lean.total);
});

test('Cardio focus adds 15% to runs but not lifts, and yields to specific priorities', () => {
  const p = { ...profile, runs: [{ km: 4, minutes: 20, effort: 6, date: date(0) }] };
  const cardio = { ...p, focus: ['Cardio'] };
  assert.equal(score([lift(25)], p).current.total, 25);
  assert.equal(score([lift(25)], cardio).current.total, 28);
  assert.equal(score([lift(25)], { ...cardio, runs: [] }).current.total, 5);
  const goal = 'Improve bench';
  assert.equal(
    score([lift(25)], { ...cardio, goal }).current.total,
    score([lift(25)], { ...p, goal }).current.total,
  );
});

test('demo records and future entries do not count, and personal notes are excluded from AI inputs', () => {
  const p = {
    ...sample,
    history: [...sample.history, { ...lift(25, 7), note: 'private note' }, lift(30, -1)],
  };
  const result = tonicLoad(p, now);
  assert.equal(result.current.total, 0);
  assert.equal(result.calibrating, true);
  assert.ok(!result.context.includes('private note'));
});

test('specific goals reward bench and squat progress without rewarding neglected arms', () => {
  const p = { ...profile, goal: 'Improve bench, squat and not arms', focus: ['Arms'] };
  const result = score([lift(28)], p);
  assert.deepEqual(result.priorities, ['Bench', 'Squat']);
  assert.ok(result.current.total > score([lift(25)], p).current.total);
  assert.ok(
    score([{ ...lift(25), lift: 'Squat' }], p).current.total >
      score([{ ...lift(25), lift: 'Biceps curl' }], p).current.total,
  );
  assert.equal(result.inputs.statedGoal, p.goal);
});

test('accepted scoring priorities affect one score and expire on free-text goal changes', () => {
  const base = score([]);
  const loadGoal = {
    week: base.week,
    context: base.context,
    target: base.target,
    reason: 'Personalized',
    priorities: ['Bench'],
  };
  const p = { ...profile, loadGoal };
  assert.ok(score([lift(25)], p).current.total > score([lift(25)]).current.total);
  assert.equal(score([], { ...p, goal: 'Improve stamina' }).goal, undefined);
  assert.equal(
    score([], { ...p, loadGoal: { ...loadGoal, priorities: ['Unknown'] } }).goal,
    undefined,
  );
});
