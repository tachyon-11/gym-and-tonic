import type { Entry } from './session';

export type SetRow = { kg: string; reps: string; note?: string; position?: number; checked?: boolean; target?: { kg: number | null; reps: number | null } };

export function changedRoutine(
  template: { moves: string[]; plan?: Record<string, unknown[]> },
  entries: { lift: string }[],
) {
  const counts = new Map<string, number>();
  for (const { lift } of entries) counts.set(lift, (counts.get(lift) ?? 0) + 1);
  return counts.size !== template.moves.length ||
    template.moves.some((move) => counts.get(move) !== (template.plan?.[move]?.length ?? 3));
}

export function setLabel({ kg, reps, measurement }: Pick<Entry, 'kg' | 'reps' | 'measurement'>) {
  if (measurement) return measurement;
  if (reps === null) return `${kg} kg`;
  return `${kg === null ? '' : `${kg} kg × `}${reps} ${reps === 1 ? 'rep' : 'reps'}`;
}

export function workoutTemplate(entries: Pick<Entry, 'lift' | 'kg' | 'reps'>[]) {
  const plan: Record<string, Pick<Entry, 'kg' | 'reps'>[]> = {};
  for (const { lift, kg, reps } of entries) (plan[lift] ??= []).push({ kg, reps });
  return plan;
}

export const exerciseCatalog: Record<string, { muscle: string; pattern: RegExp }> = {
  Bench: { muscle: 'Chest', pattern: /\b(?<!incline )bench(?: press)?\b/gi },
  'Incline bench': { muscle: 'Chest', pattern: /\bincline bench(?: press)?\b/gi },
  'Shoulder press': { muscle: 'Shoulders', pattern: /\b(?:shoulder press|overhead press)\b/gi },
  'Triceps extension': { muscle: 'Arms', pattern: /\btriceps? extensions?\b/gi },
  'Lat pulldown': { muscle: 'Back', pattern: /\blat pull ?downs?\b/gi },
  'Cable row': { muscle: 'Back', pattern: /\bcable rows?\b/gi },
  'Biceps curl': { muscle: 'Arms', pattern: /\bbiceps? curls?\b/gi },
  Crunch: { muscle: 'Core', pattern: /\bcrunch(?:es)?\b/gi },
  Squat: { muscle: 'Legs', pattern: /\bsquats?\b/gi },
  Deadlift: { muscle: 'Legs', pattern: /\bdeadlifts?\b/gi },
  'Leg press': { muscle: 'Legs', pattern: /\bleg press\b/gi },
};
export const exercises = Object.keys(exerciseCatalog);

export function routineTranscript(text: string) {
  const prefix = text.trim().match(
    /^(?:please\s+)?(?:create|make|save|add)\s+(?:(?:a|my|new|a new)\s+)?routine(?:\s+(?:called|named)\s+(.{1,80}?))?(?:\s+with\b|[:,.])[\s,:]*/i,
  );
  return { name: prefix?.[1]?.trim(), body: text.trim().slice(prefix?.[0].length ?? 0) };
}

export function parseWorkout(
  text: string,
  available: string[],
): Record<string, SetRow[]> | undefined {
  const mentions = available
    .flatMap((name) => {
      if (!Object.hasOwn(exerciseCatalog, name)) return [];
      const { pattern } = exerciseCatalog[name];
      return [...text.matchAll(pattern)].map((match) => ({
        name,
        start: match.index,
        end: match.index + match[0].length,
      }));
    })
    .sort((a, b) => a.start - b.start);
  if (mentions.length === 1) {
    const { name, start, end } = mentions[0];
    const before = text.slice(0, start);
    if (/^add\s+(?:exercise\s+)?$/i.test(before) && /^[.!?\s]*$/.test(text.slice(end))) {
      return { [name]: [] };
    }
    if (/\b(?:on|for)\s+(?:the\s+)?$/i.test(before) && /^[.!?\s]*$/.test(text.slice(end))) {
      const sets = parseSets(before.replace(/\b(?:on|for)\s+(?:the\s+)?$/i, ''));
      return sets && { [name]: sets };
    }
  }
  if (
    !mentions.length ||
    !/^[\s,]*(?:i\s+)?(?:did|completed|performed|add)?\s*$/i.test(text.slice(0, mentions[0].start))
  )
    return;
  const result: Record<string, SetRow[]> = {};
  for (const [i, mention] of mentions.entries()) {
    const phrase = text
      .slice(mention.end, mentions[i + 1]?.start)
      .replace(/\b(?:and\s+)?then[\s,]*$/i, '');
    const markers = [
      ...phrase.matchAll(
        /\b(?:(?:first|second|third|fourth|fifth|sixth|\d+(?:st|nd|rd|th))\s+set|set\s+\d+)\b/gi,
      ),
    ];
    const starts = [0, ...markers.slice(1).map((marker) => marker.index)];
    for (const [index, start] of starts.entries()) {
      const part = phrase
        .slice(start, starts[index + 1])
        .replace(/(?:[,;]\s*)?(?:\b(?:and|then)\s*)?$/i, '');
      const sets = parseSets(part);
      if (!sets) return;
      result[mention.name] = [...(result[mention.name] ?? []), ...sets];
    }
  }
  return result;
}

const words: Record<string, number> = Object.fromEntries(
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'
    .split(' ')
    .map((word, index) => [word, index]),
);
const tens: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

export function spokenCount(word: string) {
  return Object.hasOwn(words, word) ? words[word] : Number(word);
}

export function validSet({ kg, reps }: SetRow) {
  return (
    (!kg || (/^\d+(\.\d+)?$/.test(kg) && Number(kg) > 0 && Number(kg) <= 1500)) &&
    (reps ? /^[1-9]\d{0,2}$/.test(reps) : !!kg)
  );
}

export function mergeSets(current: SetRow[], incoming: SetRow[]) {
  const rows = [...current];
  for (const { position, kg, reps, note } of incoming) {
    const blank = rows.findIndex((row) => !row.kg && !row.reps && !row.note);
    const index = position
      ? position - 1
      : !kg && !reps
        ? rows.findLastIndex((row) => row.kg || row.reps)
        : blank < 0
          ? rows.length
          : blank;
    if (!reps && !kg && !rows[index]?.reps && !rows[index]?.kg) return;
    while (rows.length <= index) rows.push({ kg: '', reps: '' });
    const prior = rows[index];
    rows[index] = { ...prior, kg: kg || prior.kg, reps: reps || prior.reps };
    if (kg || reps) delete rows[index].checked;
    if (note) rows[index].note = prior.note ? `${prior.note}; ${note}` : note;
  }
  return rows;
}

export function parseSets(transcript: string): SetRow[] | undefined {
  const after = transcript.match(
    /^(?:i\s+)?((?:felt|feeling|struggled)\b.+?)\s+after\s+(?:logging\s+)?(?:my\s+|the\s+)?((?:\w+\s+set|set\s+\w+))[.!?]*$/i,
  );
  if (after) transcript = `${after[2]} ${after[1]}`;
  const comment = transcript.match(
    /\b(?:(?:note|comment)\s*[:,-]?\s*(.+)|((?:feeling|felt|feels?|struggled|easy|hard|last rep)\b.*))$/i,
  );
  const note = (comment?.[1] ?? comment?.[2])?.trim();
  const ordinals = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];
  const normalized = transcript
    .slice(0, comment?.index)
    .toLowerCase()
    .replace(
      /\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[ -](one|two|three|four|five|six|seven|eight|nine))?\b/g,
      (_, ten: string, unit: string) => String(tens[ten] + (words[unit] ?? 0)),
    )
    .replace(/\b[a-z]+\b/g, (word) => (Object.hasOwn(words, word) ? String(words[word]) : word));
  const marker = normalized.match(
    /\b(?:(first|second|third|fourth|fifth|sixth)\s+set|(\d+)(?:st|nd|rd|th)\s+set|set\s+(\d+))\b/,
  );
  const position = marker
    ? marker[1]
      ? ordinals.indexOf(marker[1]) + 1
      : Number(marker[2] ?? marker[3])
    : undefined;
  if (position !== undefined && (position < 1 || position > 30)) return;
  const text = normalized
    .replace(marker?.[0] ?? '', ' ')
    .replace(/^\s*add\s+(?:(?:a|another)\s+set\s+)?/, '')
    .replace(/^\s*(?:change|edit|update|correct)\s+(?:my\s+)?(?:to\s+)?/i, '');
  if (
    note &&
    /^(?:i\b)?[\s,.:;-]*$/.test(text.trim()) &&
    !/\b(?:sets?|\d+|reps?|kg)\b/i.test(note)
  ) {
    return [{ position, kg: '', reps: '', note }];
  }
  const weights = [...text.matchAll(/(\d+(?:\.\d+)?)\s*(?:kgs?|kilos?|kilograms?)\b(?:\s+weight\b)?/g)];
  if (weights.length > 1 || /[-−]\s*\d|\d\s*[/–]\s*\d/.test(text)) return;
  if (!weights.length && !/\b\d+\s+sets?\s+of\s+\d+\b/.test(text) &&
      (!(position || note) || !/\b(reps?|repetitions?)\b/.test(text))) return;
  const rest = text.replace(weights[0]?.[0] ?? '', ' ');
  if (position && weights.length && /^[\s,.:;!?]*$/.test(rest)) {
    const row = { position, kg: weights[0][1], reps: '' };
    return validSet(row) ? [row] : undefined;
  }
  const count = rest.match(/\b(\d+)\s*sets?\b/);
  const list = rest
    .replace(count?.[0] ?? '', ' ')
    .replace(
      /\b(i|did|done|completed|performed|of|with|at|and|for|reps?|repetitions?|each|per|set|using|x)\b/g,
      ' ',
    );
  if (/[^\d\s,.:;!?]/.test(list) || /\d\.\d/.test(list)) return;
  const reps = list.match(/\d+/g) ?? [];
  const n = count ? Number(count[1]) : reps.length;
  if ((position || note) && n !== 1) return;
  if (n < 1 || n > 30 || (reps.length !== 1 && n !== reps.length)) return;
  const sets = Array.from({ length: n }, (_, i) => ({
    kg: weights[0]?.[1] ?? '',
    reps: reps[i] ?? reps[0],
    ...(position ? { position } : {}),
    ...(note ? { note } : {}),
  }));
  if (sets.every(validSet)) return sets;
}
