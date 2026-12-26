import { sample, type Profile } from './session.ts';
import { exampleHistory } from './stats.ts';

export function demoProfile(now = new Date()): Profile {
  const runs = Array.from({ length: 6 }, (_, i) => {
    const date = new Date(now);
    date.setDate(date.getDate() - 7 * i);
    return { date: date.toISOString(), effort: 6, km: 5, minutes: 30 + i };
  });
  return {
    ...sample,
    name: 'Ari',
    goals: [...sample.goals],
    days: [...sample.days],
    friends: [],
    history: exampleHistory(now),
    runs,
  };
}
