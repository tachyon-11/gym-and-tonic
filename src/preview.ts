import { createContext, useContext } from 'react';
import type { Profile } from './session';
import type { Session } from './history';

export const routines = [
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
export type Panel =
  | 'Inbox'
  | 'Ask coach'
  | 'Log session'
  | 'Start workout'
  | 'Create routine'
  | 'Edit routine'
  | 'Workout'
  | 'Equipment'
  | 'Session details'
  | 'Edit records';
export type SessionDraft = { id: string; summarize: boolean } & (
  { kind: 'workout'; sets: number } | { kind: 'run' }
);

type Preview = {
  p: Profile;
  saved: Profile;
  showSession: (session: Session) => void;
  summaries: Record<string, { text?: string; error?: string }>;
  summarize: (session: Session) => void;
  update: (patch: Partial<Profile>, sessionDraft?: SessionDraft) => void;
  connect: (name: string) => void;
  open: (panel: Panel, routine?: number) => void;
};
export const PreviewContext = createContext<Preview | null>(null);
export function usePreview() {
  const value = useContext(PreviewContext);
  if (!value) throw new Error('Missing preview layout');
  return value;
}
