import assert from 'node:assert/strict';
import test from 'node:test';
import {
  contextRows,
  editContext,
  editSchema,
  planEdits,
  resolveFollowUp,
} from '../src/workoutEdits.ts';
import { exercises } from '../src/sets.ts';

const blank = { kg: '', reps: '' };
const current = { Bench: [{ kg: '20', reps: '4', note: 'steady' }, blank, blank] };
const log = {
  tool: 'logSets',
  exercise: 'Bench',
  set: null,
  count: 3,
  reps: 10,
  kg: 25,
  comment: null,
};
const edit = { ...log, tool: 'editSet', set: 2, count: null, reps: 8, kg: null };
const comment = { ...edit, tool: 'addComment', reps: null, comment: 'felt tired' };
const batch = (...actions) => ({ actions, question: null });

test('only explicitly named picker exercises may be added to the draft', () => {
  assert.deepEqual(editSchema.properties.actions.items.properties.exercise.enum, exercises);
  const lift = batch({ ...log, exercise: 'Incline bench', count: 1 });
  assert.throws(() => planEdits(current, lift, 'Bench 10 reps at 25 kg'));
  const { rows } = planEdits(current, lift, 'Incline bench press 10 reps at 25 kg');
  assert.deepEqual(rows['Incline bench'], [{ kg: '25', reps: '10' }]);
  assert.equal(rows.Bench, current.Bench);
  assert.throws(() =>
    planEdits(current, batch({ ...log, exercise: 'Unknown' }), 'Unknown 10 reps'),
  );
});

test('more and total differ; a bare number or inconsistent prior sets need clarification', () => {
  const rows = { Bench: Array(3).fill({ kg: '25', reps: '10' }) };
  for (const [phrase, size] of [
    ['four more sets', 7],
    ['actually four sets total', 4],
  ]) {
    const plan = planEdits(rows, resolveFollowUp(phrase, rows, 'Bench'));
    assert.equal(plan.rows.Bench.length, size);
  }
  assert.equal(resolveFollowUp('four', rows, 'Bench').actions.length, 0);
  assert.equal(
    resolveFollowUp('4 more sets', { Bench: [...rows.Bench, { kg: '20', reps: '4' }] }, 'Bench')
      .actions.length,
    0,
  );
});

test('batch fills blank rows, appends and targets corrections and comments in order', () => {
  const result = planEdits(current, batch(log, edit, comment));
  assert.deepEqual(result.rows.Bench, [
    current.Bench[0],
    { kg: '25', reps: '8', note: 'felt tired' },
    { kg: '25', reps: '10' },
    { kg: '25', reps: '10' },
  ]);
  assert.deepEqual(current.Bench.slice(1), [blank, blank]);
});

test('clarification never edits; invalid actions reject the whole batch', () => {
  assert.match(planEdits(current, { actions: [], question: 'exercise' }).question, /exercise/);
  for (const action of [
    { ...log, exercise: 'Squat' },
    { ...log, tool: 'save' },
    { ...log, count: 99 },
    { ...edit, set: 5 },
    { ...comment, kg: 20 },
    { ...edit, reps: -1 },
    { ...log, extra: true },
  ])
    assert.throws(() => planEdits(current, batch(log, action)), /Nothing changed/);
  assert.throws(() => planEdits(current, batch(comment)), /Nothing changed/);
  assert.deepEqual(current.Bench.slice(1), [blank, blank]);
});

test('AI context omits private notes and empty rows but preserves set numbering', () => {
  const context = editContext(
    'second set felt hard',
    { Bench: [blank, current.Bench[0]] },
    'Bench',
  );
  assert.deepEqual(context.exercises[0].sets, [{ set: 2, kg: '20', reps: '4' }]);
  assert.deepEqual(contextRows(context), { Bench: [blank, { kg: '20', reps: '4' }] });
  assert.equal(contextRows({ ...context, active: 'Squat' }), undefined);
});
