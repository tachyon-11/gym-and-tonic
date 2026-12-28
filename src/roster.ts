import { defaultIntent, type Comparison, type Member, type VisitSharing } from './LiveGymSession.ts';
import { recordingDemo } from './demoProfile.ts';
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

  export type MatchContext = VisitSharing & { modes: string[] };

  function sameExercise(viewer: MatchContext, member: Member) {
    return !!viewer.current && viewer.current.toLowerCase() === member.current?.toLowerCase();
  }

  export function relevantIntent(viewer: MatchContext, member: Member) {
    if (viewer.modes.includes('Solo') || member.modes.includes('Solo')) return;
    if (viewer.modes.includes('Need a spot') && member.modes.includes('Spotting')) return 'Spotting';
    if (viewer.modes.includes('Spotting') && member.modes.includes('Need a spot')) return 'Need a spot';
    return ['Alternate', 'Partner'].find(mode => viewer.modes.includes(mode) && member.modes.includes(mode));
  }

  // Only reorder explicit, compatible invitations. No predictive scores on the roster.
  export function suggestedMember(people: Member[], viewer: MatchContext) {
    return people.find(member => sameExercise(viewer, member) && relevantIntent(viewer, member));
  }

  export function matchFacts(viewer: MatchContext, member: Member) {
    if (viewer.modes.includes('Solo') || member.modes.includes('Solo')) return [];
    const facts: string[] = [];
    if (sameExercise(viewer, member)) {
      facts.push(viewer.current === 'Bench press' ? 'You’re both benching.' : 'You’re doing the same exercise.');
    }
    const intent = relevantIntent(viewer, member);
    if (intent === 'Spotting') facts.push('{name} is happy to spot.');
    else if (intent === 'Need a spot') facts.push('{name} needs a spot.');
    else if (intent === 'Alternate') facts.push('You’re both open to taking turns.');
    if (viewer.window && member.window && viewer.frequency && viewer.frequency === member.frequency) {
      const window = (value: string) => value.toLowerCase().replace(/s$/, '');
      facts.push(window(viewer.window) === window(member.window)
        ? 'You train on similar schedules.' : 'Your usual training times differ.');
    }
    return facts;
  }
// Recorded examples for Pranjal (Ujjwal) and Ari (original members). Missing is not zero.
export const examples: Partial<Record<string, Comparison>> = {
  ujjwal: {
    today: { score: 69, reason: 'Complementary spotting preferences' },
    regular: { score: 76, reason: '' },
  },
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
const originalMembers: Member[] = [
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

const ujjwal: Member = {
  ...base, id: 'ujjwal', name: 'Ujjwal', modes: ['Spotting'], current: 'Bench press',
  next: 'Incline press', note: 'Happy to spot. Just wave between sets.', bio: '',
};

const bellandur: Member[] = [
  ujjwal,
  { ...base, id: 'aditya', name: 'Aditya', modes: ['Spotting'], current:'Squat', window:'Evenings', note:'Finishing up at the rack. Can spot after.', bio:'' },
  { ...base, id: 'vardhman', name:'Vardhman', modes:['Alternate'], current:'Lat pulldown', goal:'Build muscle', frequency:'5 days a week', note:'Two sets left. Happy to alternate.', bio:'' },
  { ...base, id:'jwal', name:'Jwal', modes:['Alternate'], current:'Shoulder press', frequency:'3 days a week', note:'Taking a minute between sets.', bio:'' },
  { ...base, id:'hardik', name:'Hardik', modes:['Partner'], current:'Deadlift', window:'Weekends', split:'Full body', frequency:'3 days a week', note:'Looking for a Saturday lifting buddy.', bio:'' },
  { ...base, id:'shubh', name:'Shubh', modes:['Solo'], current:'Leg press', goal:'Build muscle', note:'', bio:'' },
];

export const demoPeople = recordingDemo ? bellandur : [...originalMembers, ujjwal];

export const demoPartnerSessions: Partial<Record<string, { title: string; daysAgo: number }[]>> = {
  kabir: [
    { title: 'Squat session', daysAgo: 3 },
    { title: 'Strength session', daysAgo: 10 },
  ],
  tara: [{ title: 'Mobility session', daysAgo: 5 }],
};
