import assert from 'node:assert/strict';
import test from 'node:test';
import { demoShortSleep, demoWearable } from '../src/demoWearable.ts';
import { lighterWorkouts, readLighterOption, readLighterOptions } from '../src/lighterWorkout.ts';
import { unusuallyShortSleep } from '../src/sleepCheckIn.ts';

const now = new Date(2026, 11, 27, 8);

function overnight(daysAgo, hours, source = 'watch', wakeHour = 7) {
  const end = new Date(2026, 11, 27 - daysAgo, wakeHour);
  return {
    startTime: new Date(end.getTime() - hours * 3600_000).toISOString(),
    endTime: end.toISOString(),
    metadata: { dataOrigin: source },
  };
}

test('real check-in requires a fresh short morning session and a same-source baseline', () => {
  const history = [overnight(1, 7), overnight(2, 8), overnight(3, 7.5)];
  assert.ok(unusuallyShortSleep([overnight(0, 5), ...history], now));
  assert.ok(!unusuallyShortSleep([overnight(0, 6), ...history], now));
  assert.ok(!unusuallyShortSleep([overnight(0, 5), overnight(1, 6), overnight(2, 5.5), overnight(3, 5)], now));
  assert.ok(!unusuallyShortSleep([overnight(0, 5, 'other'), ...history], now));
  assert.ok(!unusuallyShortSleep([overnight(0, 5), ...history], new Date(2026, 11, 27, 20)));
  assert.ok(!unusuallyShortSleep([overnight(0, 5, 'watch', 9), ...history], now));
  assert.ok(!unusuallyShortSleep([overnight(0, 4, 'watch', 16), ...history], new Date(2026, 11, 27, 17)));
});

test('duplicate sessions do not inflate the baseline or override a longer overnight record', () => {
  const prior = overnight(1, 8);
  assert.ok(!unusuallyShortSleep([overnight(0, 5), prior, prior, overnight(16, 8)], now));
  assert.ok(!unusuallyShortSleep([
    overnight(0, 5), overnight(0, 8, 'other'), prior, overnight(2, 8), overnight(3, 8),
  ], now));
});

test('only a completed short demo night today qualifies for the check-in', () => {
  const now = new Date(2026, 11, 27, 8);
  const { sleep, hrv, oxygenSaturation } = demoWearable(now);
  assert.equal(sleep[0].minutesAsleep, 276);
  assert.ok(demoShortSleep(sleep, now));
  assert.ok(!demoShortSleep(sleep.slice(1), now));
  assert.ok(!demoShortSleep([{ ...sleep[0], endedAt: now.getTime() + 1 }], now));
  assert.ok(!demoShortSleep([{ ...sleep[0], minutesAsleep: 0 }], now));
  assert.ok(!demoShortSleep([{ ...sleep[0], minutesAsleep: 420 }], now));
  assert.ok(hrv[0].at < sleep[0].endedAt);
  assert.deepEqual(oxygenSaturation, []);
});

test('lighter variants keep exercises and their original remaining targets', () => {
  const sets = [{ kg: 25, reps: 8 }, { kg: 27, reps: 6 }, { kg: 29, reps: 4 }];
  const plan = { Bench: sets, 'Shoulder press': sets.slice(0, 1) };
  const { options } = lighterWorkouts(['Bench', 'Shoulder press'], plan);
  assert.deepEqual(options.map(({ plan }) => plan), [
    { Bench: sets.slice(0, 2), 'Shoulder press': sets.slice(0, 1) },
    { Bench: sets.slice(0, 1), 'Shoulder press': sets.slice(0, 1) },
  ]);
  assert.equal(plan.Bench.length, 3);
  assert.deepEqual(lighterWorkouts(['Shoulder press'], plan).options, []);
  assert.equal(lighterWorkouts(['Bench'], { Bench: sets.slice(0, 2) }).options.length, 1);
});

test('the Sarvam boundary accepts only offered option IDs, never readings or arbitrary edits', () => {
  const options = readLighterOptions({ options: ['fewerSets'] });
  assert.deepEqual(options, ['fewerSets']);
  assert.equal(readLighterOptions({ options: ['fewerSets'], sleepHours: 4 }), undefined);
  assert.equal(readLighterOptions({ options: ['fewerSets', 'fewerSets'] }), undefined);
  assert.equal(readLighterOptions({ options: ['increaseWeight'] }), undefined);
  assert.equal(readLighterOption({ option: 'fewerSets' }, options), 'fewerSets');
  assert.equal(readLighterOption({ option: 'fewestSets' }, options), undefined);
  assert.equal(readLighterOption({ option: 'fewerSets', kg: 35 }, options), undefined);
});
