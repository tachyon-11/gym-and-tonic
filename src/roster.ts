import { defaultIntent, type Comparison, type Member } from './LiveGymSession.ts';
export type { Comparison } from './LiveGymSession';

export const filters = ['Everyone', 'Alternates', 'Spotters', 'Partners'] as const;
export type Filter = (typeof filters)[number];
export const labels: Record<string, string> = {
  Alternate: 'Happy to take turns',
  Spotting: 'Can give you a spot',
  'Need a spot': 'Looking for a spot',
  Partner: 'Looking for a partner',
  Solo: 'Solo today',
};

export function status(modes: string[]) {
  if (modes.includes('Solo')) return labels.Solo;
  return modes.map((mode) => labels[mode] ?? mode).join(' · ') || defaultIntent;
}

export function toggleIntent(previous: string[], mode: string) {
  const other = mode === 'Solo' ? previous : previous.filter((m) => m !== 'Solo');
  return other.includes(mode) ? other.filter((m) => m !== mode) : [...other, mode];
}

export function filterRoster(members: Member[], filter: Filter, hidden: string[] = []) {
  const mode = { Everyone: '', Alternates: 'Alternate', Spotters: 'Spotting', Partners: 'Partner' }[
    filter
  ];
  return members.filter(
    (member) =>
      !hidden.includes(member.id) &&
      (!mode || (!member.modes.includes('Solo') && member.modes.includes(mode))),
  );
}

export function availabilityGroups(people: Member[]) {
  const groups = new Map<string, Member[]>();
  for (const person of people) {
    const heading = status(person.modes);
    const group = groups.get(heading);
    if (group) group.push(person);
    else groups.set(heading, [person]);
  }
  return Array.from(groups);
}

// Recorded pilot scores for synthetic viewer Ari. A missing verdict is not a zero.
export const examples: Record<string, Comparison> = {
  mira: {
    today: { score: 68, reason: 'Both doing bench' },
    regular: { score: 68, reason: 'Different usual training windows' },
  },
  kabir: {
    today: { score: 60, reason: '' },
    regular: { score: 69, reason: 'Shared goal: strength' },
  },
  dev: { today: null, regular: { score: 32, reason: 'Shared goal: strength' } },
  tara: { today: { score: 25, reason: '' }, regular: { score: 33, reason: '' } },
};

const base = {
  photo: '',
  experience: 'Intermediate',
  goal: 'Strength',
  split: 'Upper / lower',
  window: 'Mornings',
  frequency: '4 days a week',
  regularity: '',
  next: '',
};
export const demoPeople: Member[] = [
  {
    ...base,
    id: 'mira',
    name: 'Mira',
    modes: ['Alternate'],
    window: 'Evenings',
    note: 'Anyone want to share the bench?',
    current: 'Bench press',
    next: 'Incline press',
    regularity: '4 of 4 weeks active',
    bio: 'My first few months here I was too shy to ask for a spot. Now I’m happy to take turns between sets.',
  },
  {
    ...base,
    id: 'kabir',
    name: 'Kabir',
    modes: ['Alternate'],
    current: 'Squat',
    note: 'Two more sets on the rack.',
    regularity: '3 of 4 weeks active',
    bio: 'Before work is my quiet hour. I like long rests and a quick hello between sets.',
  },
  {
    ...base,
    id: 'dev',
    name: 'Dev',
    modes: ['Spotting'],
    current: 'Bench press',
    experience: 'Advanced',
    split: 'Push / pull / legs',
    frequency: '5 days a week',
    note: 'Happy to help on your last set.',
    bio: 'I’ve been training here for two years. Wave between sets if you want a spot.',
  },
  {
    ...base,
    id: 'tara',
    name: 'Tara',
    modes: ['Partner'],
    current: 'Stretching',
    note: '',
    goal: 'Mobility',
    split: 'Mobility',
    window: 'Midday',
    frequency: '3 days a week',
    bio: 'Weekend runner. I’m working on hip mobility between long runs.',
  },
];

export const demoPartnerSessions: Partial<Record<string, { title: string; daysAgo: number }[]>> = {
  kabir: [
    { title: 'Squat session', daysAgo: 3 },
    { title: 'Strength session', daysAgo: 10 },
  ],
  tara: [{ title: 'Mobility session', daysAgo: 5 }],
};
