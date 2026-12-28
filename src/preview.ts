import { createContext, useContext } from 'react';
import type { Profile } from './session';
import type { Session } from './history';
import { exerciseCatalog } from './sets';
import type { WorkoutInvite } from './workoutInvite';

const routines = [
  {
    name: 'Upper push',
    moves: ['Bench', 'Shoulder press', 'Triceps extension'],
    targets: ['Chest', 'Shoulders', 'Triceps'],
  },
  {
    name: 'Pull & core',
    moves: ['Lat pulldown', 'Cable row', 'Biceps curl', 'Crunch'],
    targets: ['Back', 'Biceps', 'Core'],
  },
  {
    name: 'Lower body',
    moves: ['Squat', 'Deadlift', 'Leg press'],
    targets: ['Quads', 'Hamstrings', 'Glutes'],
  },
];
export function routinesFor(profile: Profile) {
  const custom = Object.keys(profile.templates ?? {})
    .filter((name) => !routines.some((routine) => routine.name === name))
    .map((name) => ({ name, moves: [], targets: [] }));
  return [...routines, ...custom];
}
export function routinePlan(profile: Profile, routine: (typeof routines)[number]) {
  const plan = profile.templates?.[routine.name];
  const moves = plan ? Object.keys(plan) : routine.moves;
  const count = moves.reduce((sum, move) => sum + (plan?.[move]?.length ?? 3), 0);
  const targets = plan
    ? [
        ...new Set(
          moves.flatMap((move) => {
            if (move === 'Deadlift') return ['Hamstrings', 'Glutes'];
            if (move === 'Squat' || move === 'Leg press') return ['Quads', 'Glutes'];
            if (move === 'Triceps extension') return ['Triceps'];
            if (move === 'Biceps curl') return ['Biceps'];
            return [exerciseCatalog[move].muscle];
          }),
        ),
      ]
    : routine.targets;
  return { moves, plan, count, targets };
}
export type Panel =
  | 'Inbox'
  | 'Sleep check-in'
  | 'Get back into training'
  | 'Ask coach'
  | 'Log session'
  | 'Start workout'
  | 'Create routine'
  | 'Edit routine'
  | 'Workout'
  | 'Equipment'
  | 'Session details'
  | 'Edit records';
export type SessionDraft = { id: string; summarize: boolean; kind: 'workout' | 'run' };

type Preview = {
  demoMode: boolean;
  demoSlots: number[];
  setDemoSlots: (slots: number[]) => void;
  previousWorkoutProfile?: Profile;
  sleepCheckInKey: string;
  stepCreditKey: string;
  blocked: string[];
  hideBlocked: (id: string) => void;
  demoFriends: string[];
  setDemoFriend: (id: string, added: boolean) => void;
  demoInvites: Record<string, WorkoutInvite | null>;
  setDemoInvite: (id: string, invite: WorkoutInvite | null) => void;
  token?: () => Promise<string>;
  accountId?: string;
  p: Profile;
  saved: Profile;
  appearance: NonNullable<Profile['appearance']>;
  selectAppearance: (appearance: NonNullable<Profile['appearance']>) => Promise<void>;
  showSession: (session: Session) => void;
  summaries: Record<string, { text?: string; error?: string }>;
  summarize: (session: Session) => void;
  update: (patch: Partial<Profile>, sessionDraft?: SessionDraft & { kind: 'run' }) => void;
  finishWorkout: (entries: Profile['history'], id: string, recap: boolean, routine?: string) => Promise<boolean>;
  saveRoutine: (name: string, plan: NonNullable<Profile['templates']>[string]) => Promise<boolean>;
  saving: boolean;
  saveError: string;
  showTrainActions: boolean;
  panelOpen: boolean;
  open: (panel: Panel, routine?: number, onRoutineCreated?: (name: string) => void) => void;
};
export const PreviewContext = createContext<Preview | null>(null);
export function usePreview() {
  const value = useContext(PreviewContext);
  if (!value) throw new Error('Missing preview layout');
  return value;
}
