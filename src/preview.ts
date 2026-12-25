import { createContext, useContext } from 'react';
import type { Profile } from './session';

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
  | 'Edit records';
type Preview = {
  p: Profile;
  update: (patch: Partial<Profile>) => void;
  connect: (name: string) => void;
  open: (panel: Panel, routine?: number) => void;
};
export const PreviewContext = createContext<Preview | null>(null);
export function usePreview() {
  const value = useContext(PreviewContext);
  if (!value) throw new Error('Missing preview layout');
  return value;
}
