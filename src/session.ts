export const workouts = ['Push', 'Pull', 'Legs'] as const;
export type Workout = (typeof workouts)[number];

type Goal = { badge: string; cue: RegExp; emphasis?: 'lift' | 'run' | 'both' };
export const goals: Record<string, Goal> = {
  'Build muscle': {
    badge: '💪 Get jacked',
    cue: /jacked|bulk|get big|bigger|muscle|hypertrophy/i,
    emphasis: 'lift',
  },
  'Lean down': {
    badge: '⚡ Lean mode',
    cue: /slim|lean|fat loss|cutting|lose weight|weight loss/i,
    emphasis: 'run',
  },
  Strength: { badge: '🏋️ Chase PRs', cue: /strong|strength|powerlift/i, emphasis: 'lift' },
  Calisthenics: { badge: '🤸 Bar skills', cue: /cal[ie]sthen|bodyweight/i, emphasis: 'lift' },
  Hybrid: { badge: '🔋 Lift + run', cue: /hybrid|hybruid/i, emphasis: 'both' },
  Football: { badge: '⚽ Match fit', cue: /football|soccer/i, emphasis: 'run' },
  Cricket: { badge: '🏏 Cricket ready', cue: /cricket/i },
  Swimming: { badge: '🏊 Lap hunter', cue: /swim/i, emphasis: 'run' },
  Running: { badge: '👟 Chase pace', cue: /run|marathon|\b(5|10)\s?k(m)?\b/i, emphasis: 'run' },
  Badminton: { badge: '🏸 Smash club', cue: /badminton/i },
  Basketball: { badge: '🏀 Hoop ready', cue: /basketball/i },
};
export const tags = Object.keys(goals);
export function classify(text: string) {
  return tags.filter((tag) => goals[tag].cue.test(text));
}

export const lifts = ['Bench', 'Squat', 'Deadlift'];
const recordNames = new Map([
  ['Bench', /^(?:flat )?(?:barbell )?bench(?: press)?$/i],
  ['Squat', /^(?:barbell )?(?:back )?squat$/i],
  ['Deadlift', /^(?:(?:barbell|conventional) )*deadlift$/i],
]);
export const gyms = [
  { name: 'Indiranagar', lat: 12.9784, lon: 77.6408 },
  { name: 'Koramangala', lat: 12.9352, lon: 77.6245 },
];
export const gymRadiusMeters = 150;
export function nearby(lat: number, lon: number, accuracy = 0) {
  return gyms.find(
    (gym) =>
      Math.hypot(
        (gym.lat - lat) * 111320,
        (gym.lon - lon) * 111320 * Math.cos((lat * Math.PI) / 180),
      ) +
        accuracy <=
      gymRadiusMeters,
  );
}
export type SessionInfo = {
  durationSeconds?: number;
  exerciseNotes?: { lift: string; note: string }[];
  name?: string;
  place?: string;
  comment?: string;
  dateOnly?: boolean;
};
type SessionRecord = { sessionId?: string; details?: SessionInfo; restored?: boolean };
export type Entry = SessionRecord & {
  measurement?: string;
  effort?: number;
  lift: string;
  kg: number | null;
  reps: number | null;
  date: string;
  note?: string;
  setNumber?: number;
};
export type Run = SessionRecord & { date: string; minutes: number; km: number; effort?: number };
export const appearances = ['System', 'Light', 'Dark'] as const;
export type Profile = {
  syncCursor?: number;
  cloudActive?: {id:string;sets:number};
  pendingWrites?: {key:string;occurred:number;body:string}[];
  setupDone?: boolean;
  cloudRevision?: number;
  openSets?: number;
  templates?: Record<string, Record<string, Pick<Entry, 'kg' | 'reps'>[]>>;
  appearance?: (typeof appearances)[number];
  runs?: Run[];
  focus?: string[];
  loadGoal?: {
    week: string;
    target: number;
    reason: string;
    context: string;
    priorities: string[];
  };
  name: string;
  email: string;
  phone: string;
  photo: string;
  experience: string;
  goal: string;
  goals: string[];
  split: string;
  days: string[];
  time: string;
  equipment: string;
  plan: string;
  history: Entry[];
  friends: string[];
};
export const sample: Profile = {
  name: 'Pranjal',
  email: '',
  phone: '',
  photo: '',
  experience: 'Intermediate',
  goal: 'Get stronger and build muscle',
  goals: ['Strength', 'Build muscle'],
  split: 'Push / Pull / Legs',
  days: ['Mon', 'Tue', 'Thu', 'Sat'],
  time: 'Evening',
  equipment: 'Barbell, rack, bench, dumbbells',
  plan: '',
  friends: [],
  history: lifts.map((lift, i) => ({ lift, kg: [60, 85, 110][i], reps: 1, date: 'Demo' })),
};
export function best(history: Entry[], lift: string) {
  const equivalent = recordNames.get(lift);
  return history.reduce((max, entry) => {
    if (entry.kg === null || !Number.isFinite(entry.kg) || entry.kg <= max) return max;
    const name = entry.lift.trim().replace(/\s+/g, ' ').replace(/ · barbell · total$/i, '');
    return entry.lift === lift || equivalent?.test(name) ? entry.kg : max;
  }, 0);
}
export const demoMembers = [
  {
    name: 'Arjun S.',
    gym: 0,
    day: 'Push',
    prs: [62.5, 90, 110],
    days: ['Mon', 'Tue', 'Thu', 'Sat'],
    goals: ['Build muscle', 'Strength'],
    split: 'Push / Pull / Legs',
    time: 'Evening',
    experience: 'Intermediate',
  },
  {
    name: 'Mira K.',
    gym: 0,
    day: 'Pull',
    prs: [45, 70, 90],
    days: ['Mon', 'Wed', 'Sat'],
    goals: ['Swimming', 'Hybrid'],
    split: 'Upper / Lower',
    time: 'Morning',
    experience: 'Intermediate',
  },
  {
    name: 'Kabir R.',
    gym: 0,
    day: 'Legs',
    prs: [90, 135, 160],
    days: ['Tue', 'Thu', 'Sat'],
    goals: ['Football', 'Strength'],
    split: 'Full body',
    time: 'Evening',
    experience: 'Advanced',
  },
  {
    name: 'Neha D.',
    gym: 1,
    day: 'Push',
    prs: [40, 55, 70],
    days: ['Mon', 'Thu'],
    goals: ['Lean down', 'Cricket'],
    split: 'Full body',
    time: 'Morning',
    experience: 'Beginner',
  },
];

export function matches(p: Profile, day: Workout, gym: number, recurring = false) {
  const prs = lifts.map((lift) => best(p.history, lift));
  return demoMembers
    .filter((m) => m.gym === gym)
    .flatMap((m) => {
      const common = p.goals.filter((goal) => m.goals.includes(goal));
      const shared = m.days.filter((d) => p.days.includes(d));
      const days = shared.length;
      if (recurring && (!days || m.time !== p.time)) return [];
      const ratios = prs.flatMap((kg, i) =>
        kg ? [Math.min(kg, m.prs[i]) / Math.max(kg, m.prs[i])] : [],
      );
      const strength = ratios.reduce((a, b) => a + b, 0) / (ratios.length || 1);
      const split = p.split.toLowerCase() === m.split.toLowerCase();
      const points =
        30 * strength +
        (25 * common.length) / (p.goals.length || 1) +
        (15 * days) / (p.days.length || 1) +
        10 * Number(m.time === p.time) +
        10 * Number(split) +
        (recurring ? 0 : 5 * Number(day === m.day)) +
        5 * Number(p.experience === m.experience);
      const available =
        (recurring ? 95 : 100) -
        (!ratios.length ? 30 : 0) -
        (!p.goals.length ? 25 : 0) -
        (!p.days.length ? 15 : 0);
      const reasons = [
        strength >= 0.85 && 'Similar lifts',
        common.length && 'Shared goals',
        days && `${days} shared ${days === 1 ? 'day' : 'days'}`,
        m.time === p.time && 'Same time',
        split && 'Same split',
        !recurring && day === m.day && 'Same session',
        p.experience === m.experience && 'Similar experience',
      ].filter(Boolean);
      return {
        name: m.name,
        score: Math.round((points * 100) / available),
        why: reasons.join('  /  ') || 'At this gym',
        sharedDays: recurring ? shared : [],
      };
    })
    .sort((a, b) => b.score - a.score);
}

export function detectWorkout(text: string) {
  const patterns = {
    Push: /\b(push|chest|bench)\b/i,
    Pull: /\b(pull|back|biceps)\b/i,
    Legs: /\b(legs?|squats?)\b/i,
  };
  const found = workouts.filter((day) => patterns[day].test(text));
  return found.length === 1 ? found[0] : undefined;
}
