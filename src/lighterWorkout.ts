import type { Profile } from './session.ts';

export type LighterPlan = NonNullable<Profile['templates']>[string];
export const lighterOptions = ['fewerSets', 'fewestSets'] as const;
type LighterOption = (typeof lighterOptions)[number];

export function lighterWorkouts(moves: string[], plan?: LighterPlan) {
  const original = moves.map((move) => ({
    move,
    sets: plan?.[move] ?? Array.from({ length: 3 }, () => ({ kg: null, reps: null })),
  }));
  const total = original.reduce((sum, { sets }) => sum + sets.length, 0);
  const options: { id: LighterOption; plan: LighterPlan }[] = [];
  if (!original.length || original.some(({ sets }) => !sets.length)) return { original, options };
  let previous = total;
  lighterOptions.forEach((id, index) => {
    const reduced = original.map(({ move, sets }) => [move, sets.slice(0, Math.max(1, sets.length - index - 1))] as const);
    const count = reduced.reduce((sum, [, sets]) => sum + sets.length, 0);
    if (count >= previous) return;
    options.push({ id, plan: Object.fromEntries(reduced) });
    previous = count;
  });
  return { original, options };
}

export function readLighterOptions(input: unknown): LighterOption[] | undefined {
  if (!input || typeof input !== 'object' || Object.keys(input).length !== 1 || !('options' in input)) return;
  const { options } = input;
  if (!Array.isArray(options) || !options.length || new Set(options).size !== options.length) return;
  const known = lighterOptions.filter((id) => options.includes(id));
  if (known.length === options.length) return known;
}

export function readLighterOption(reply: unknown, allowed: readonly LighterOption[]) {
  if (!reply || typeof reply !== 'object' || Object.keys(reply).length !== 1 || !('option' in reply)) return;
  return allowed.find((id) => id === reply.option);
}
