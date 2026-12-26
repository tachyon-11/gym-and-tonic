import assert from 'node:assert/strict';
import test from 'node:test';
import { editContext, planEdits } from '../src/workoutEdits.ts';

// Run explicitly against npm run voice. Uses synthetic inputs and live Sarvam credits.
const blank = { kg: '', reps: '' };
const ten = { kg: '25', reps: '10' };
const four = { kg: '20', reps: '4' };
const empty = [blank, blank, blank];
const logged = [four, ten, blank];

test('equipment upload preflight allows both local previews and blocks other origins', async () => {
  for (const [origin, allowed] of [
    ['http://localhost:8081', true],
    ['http://127.0.0.1:8081', true],
    ['http://example.invalid', false],
  ]) {
    const response = await fetch('http://127.0.0.1:8787/equipment', {
      method: 'OPTIONS',
      headers: {
        Origin: origin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type',
      },
      signal: AbortSignal.timeout(3000),
    });
    assert.equal(response.status, allowed ? 204 : 403, origin);
    assert.equal(response.headers.get('access-control-allow-origin'), allowed ? origin : null);
  }
});

async function interpret(text, bench, active = 'Bench') {
  const rows = { Bench: bench, 'Shoulder press': empty };
  const response = await fetch('http://127.0.0.1:8787/workout-edits', {
    method: 'POST',
    headers: { Origin: 'http://localhost:8081', 'Content-Type': 'application/json' },
    body: JSON.stringify(editContext(text, rows, active)),
    signal: AbortSignal.timeout(55000),
  });
  assert.equal(response.status, 200, text);
  return planEdits(rows, await response.json(), text);
}

for (const [phrase, before, expected] of [
  ['I did 4 reps 20 kg on bench', empty, [four, blank, blank]],
  ['I did 3 sets of 10 reps with 25 kg', empty, [ten, ten, ten]],
  ['Bench 4 sets of ten reps at 25 kilograms', empty, [ten, ten, ten, ten]],
  ['Three more sets of ten with 25 kg', [four, blank, blank], [four, ten, ten, ten]],
  ['Actually, four sets total', [ten, ten, ten], Array(4).fill(ten)],
  ['Four more sets', [ten, ten, ten], Array(7).fill(ten)],
  ['Actually, the last one was 8 reps, not 10', logged, [four, { ...ten, reps: '8' }, blank]],
  ['Change second set to 22.5 kg', logged, [four, { ...ten, kg: '22.5' }, blank]],
  ['Bench pe teen sets kiye, har set mein das reps, 25 kg.', empty, [ten, ten, ten]],
]) {
  test(phrase, async () => {
    const plan = await interpret(phrase, before);
    assert.deepEqual(plan.rows, { Bench: expected, 'Shoulder press': empty }, plan.question);
  });
}

test('a named catalogue exercise outside the routine can be added', async () => {
  const { rows } = await interpret('Squat 8 reps at 40 kg', logged);
  assert.deepEqual(rows, {
    Bench: logged,
    'Shoulder press': empty,
    Squat: [{ kg: '40', reps: '8' }],
  });
});

test('follow-up comment goes on the second set only', async () => {
  const { rows } = await interpret('I felt a bit tired after logging my second set', logged);
  const note = rows?.Bench[1].note;
  assert.match(note, /tired/i);
  assert.deepEqual(rows, { Bench: [four, { ...ten, note }, blank], 'Shoulder press': empty });
});

test('two exercises, different reps, and a final-set comment', async () => {
  const { rows } = await interpret(
    'Bench ke teen set maare 25 kilo se, pehle mein 12, doosre mein 10, last mein 8. Last wala kaafi heavy laga. Phir shoulder press 15 kilo ke do set 10 reps.',
    empty,
    null,
  );
  const note = rows?.Bench[2].note;
  assert.match(note, /heavy|bhaari|भारी/i);
  const press = { kg: '15', reps: '10' };
  assert.deepEqual(rows, {
    Bench: [{ ...ten, reps: '12' }, ten, { ...ten, reps: '8', note }],
    'Shoulder press': [press, press, blank],
  });
});

for (const phrase of [
  'Four',
  'Did 10 reps',
  'Bench three sets with 25 kg',
  'How long should I rest?',
  'Create a new routine',
]) {
  test(`no changes: ${phrase}`, async () => {
    const plan = await interpret(phrase, empty, null);
    assert.equal(plan.rows, undefined);
    assert.ok(plan.question);
  });
}
