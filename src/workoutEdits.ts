import {
  exerciseCatalog,
  exercises,
  mergeSets,
  spokenCount,
  validSet,
  type SetRow,
} from './sets.ts';

type Rows = Record<string, SetRow[]>;
const questions = {
  exercise: 'Which exercise in this workout? Include its name in the transcript.',
  set: 'Which logged set? Include its number in the transcript.',
  reps: 'How many reps? Add the number to the transcript.',
  unsupported: 'No edit found. Describe a set, a correction or a comment for this workout.',
};
const fields = {
  tool: { type: 'string', enum: ['logSets', 'editSet', 'addComment'] },
  exercise: { type: 'string', enum: exercises },
  set: { type: ['integer', 'null'] },
  count: { type: ['integer', 'null'], enum: [1, null] },
  reps: { type: ['integer', 'null'] },
  kg: { type: ['number', 'null'] },
  comment: { type: ['string', 'null'] },
};

export const editSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['actions', 'question'],
  properties: {
    actions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: Object.keys(fields),
        properties: fields,
      },
    },
    question: { type: ['string', 'null'], enum: [null, ...Object.keys(questions)] },
  },
};

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function positive(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= max;
}

export function editContext(transcript: string, rows: Rows, active?: string) {
  return {
    transcript,
    active: active ?? null,
    exercises: Object.entries(rows).map(([exercise, sets]) => ({
      exercise,
      sets: sets.flatMap(({ kg, reps }, i) =>
        kg || reps ? [{ set: i + 1, kg: kg || null, reps: reps || null }] : [],
      ),
    })),
  };
}

export function contextRows(input: unknown): Rows | undefined {
  if (
    !object(input) ||
    Object.keys(input).length !== 3 ||
    typeof input.transcript !== 'string' ||
    !input.transcript.trim() ||
    input.transcript.length > 2000 ||
    !Array.isArray(input.exercises) ||
    !input.exercises.length ||
    input.exercises.length > exercises.length
  )
    return;
  const rows: Rows = {};
  for (const item of input.exercises) {
    if (
      !object(item) ||
      Object.keys(item).length !== 2 ||
      typeof item.exercise !== 'string' ||
      !exercises.includes(item.exercise) ||
      Object.hasOwn(rows, item.exercise) ||
      !Array.isArray(item.sets)
    )
      return;
    const sets: SetRow[] = [];
    for (const row of item.sets) {
      if (
        !object(row) ||
        Object.keys(row).length !== 3 ||
        !positive(row.set, 60) ||
        row.set <= sets.length ||
        (row.kg !== null && typeof row.kg !== 'string') ||
        (row.reps !== null && typeof row.reps !== 'string')
      )
        return;
      const value = { kg: row.kg ?? '', reps: row.reps ?? '' };
      if (!validSet(value)) return;
      while (sets.length < row.set - 1) sets.push({ kg: '', reps: '' });
      sets.push(value);
    }
    rows[item.exercise] = sets;
  }
  if (
    input.active !== null &&
    (typeof input.active !== 'string' || !Object.hasOwn(rows, input.active))
  )
    return;
  return rows;
}

export function resolveFollowUp(text: string, rows: Rows, active: string | null) {
  const ask = (question: keyof typeof questions) => ({ actions: [], question });
  const phrase = text
    .trim()
    .toLowerCase()
    .replace(/[.!?]+$/, '');
  if (Number.isFinite(spokenCount(phrase))) return ask('set');
  if (
    !active &&
    /\breps?\b/.test(phrase) &&
    !exercises.some((name) => phrase.search(exerciseCatalog[name].pattern) >= 0)
  )
    return ask('exercise');
  const repeat = phrase.match(/^(?:actually,? )?(\w+) (more sets?|sets? total)$/);
  if (!repeat) return;
  if (!active) return ask('exercise');
  const logged = rows[active].filter((row) => row.reps || row.kg);
  const last = logged.at(-1);
  if (!last?.reps || logged.some((row) => row.reps !== last.reps || row.kg !== last.kg))
    return ask('reps');
  const n = spokenCount(repeat[1]);
  const count = repeat[2].startsWith('more') ? n : n - logged.length;
  if (!positive(count, 30)) return ask('set');
  return {
    actions: [
      {
        tool: 'logSets',
        exercise: active,
        set: null,
        count,
        reps: Number(last.reps),
        kg: last.kg ? Number(last.kg) : null,
        comment: null,
      },
    ],
    question: null,
  };
}

export function planEdits(current: Rows, result: unknown, transcript = '') {
  const invalid = new Error('Could not verify the suggested edits. Nothing changed.');
  if (
    !object(result) ||
    Object.keys(result).length !== 2 ||
    !Array.isArray(result.actions) ||
    result.actions.length > 30
  )
    throw invalid;
  if (!result.actions.length) {
    const question = Object.entries(questions).find(([code]) => code === result.question);
    if (!question) throw invalid;
    return { question: question[1] };
  }
  if (result.question !== null) throw invalid;
  const rows = { ...current };
  const changes: string[] = [];
  let total = 0;
  let active = '';
  for (const action of result.actions) {
    if (
      !object(action) ||
      Object.keys(action).length !== Object.keys(fields).length ||
      !Object.keys(fields).every((key) => Object.hasOwn(action, key))
    )
      throw invalid;
    const { tool, exercise, set, count, kg, reps, comment } = action;
    if (
      typeof exercise !== 'string' ||
      !exercises.includes(exercise) ||
      (kg !== null && (typeof kg !== 'number' || kg <= 0 || kg > 1500)) ||
      (reps !== null && !positive(reps, 999)) ||
      (comment !== null && (typeof comment !== 'string' || !comment.trim() || comment.length > 300))
    )
      throw invalid;
    if (!Object.hasOwn(rows, exercise)) {
      if (tool !== 'logSets' || transcript.search(exerciseCatalog[exercise].pattern) < 0)
        throw invalid;
      rows[exercise] = [];
      changes.push(`Add ${exercise} to this workout`);
    }
    const before = rows[exercise];
    const row: SetRow = {
      kg: kg === null ? '' : String(kg),
      reps: reps === null ? '' : String(reps),
    };
    if (comment) row.note = comment.trim();
    if (tool === 'logSets') {
      if (set !== null || !positive(count, 30) || !reps || !validSet(row) || (count > 1 && comment))
        throw invalid;
    } else {
      if (count !== null || !positive(set, before.length)) throw invalid;
      const prior = before[set - 1];
      if (!prior.kg && !prior.reps) throw invalid;
      if (tool === 'editSet') {
        if (comment !== null || !validSet(row)) throw invalid;
      } else if (tool !== 'addComment' || !comment || kg !== null || reps !== null) throw invalid;
      row.position = set;
    }
    const n = positive(count, 30) ? count : 1;
    total += n;
    if (total > 60) throw invalid;
    const next = mergeSets(before, Array(n).fill(row));
    if (!next || next.length > 60) throw invalid;
    next.forEach((value, i) => {
      if (value === before[i]) return;
      const details = [
        value.kg && `${value.kg} kg`,
        value.reps && `${value.reps} reps`,
        value.note,
      ].filter(Boolean);
      changes.push(`${exercise} · Set ${i + 1}: ${details.join(' · ')}`);
    });
    rows[exercise] = next;
    active = exercise;
  }
  return { rows, changes, active };
}
