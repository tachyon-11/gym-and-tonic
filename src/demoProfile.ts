import { sample, type Profile } from './session.ts';
import { exampleHistory } from './stats.ts';

// A web export for screen recording only. Never select a fixture in an Android account.
export const recordingDemo = process.env.EXPO_PUBLIC_RECORDING === 'bellandur' &&
  typeof document !== 'undefined';

export function demoProfile(now = new Date()): Profile {
  if (recordingDemo) return bellandurProfile(now);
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

export function bellandurProfile(now: Date): Profile {
  const history: Profile['history'] = [];
  const monday = new Date(now);
  monday.setDate(now.getDate() - (now.getDay() + 6) % 7 - 49);
  const tops = [65, 67.5, 67.5, 70, 72.5, 75, 75, 77.5];
  tops.forEach((top, week) => {
    const extra = Math.floor(week / 2) * 2.5;
    function session(day: number, name: string, lifts: [string, number | number[] | null, number[]][], minutes: number, effort = 8) {
      const when = new Date(monday);
      when.setDate(monday.getDate() + week * 7 + day);
      when.setHours(7, 8 + (week * 13 + day * 7) % 43, 0, 0);
      if (when >= now) return;
      for (const [lift, load, reps] of lifts) {
        reps.forEach((count, i) => history.push({
          sessionId: `week${week}-${day}`, details: {name, durationSeconds: minutes * 60, place: "Gold's Gym, Bellandur"},
          date: when.toISOString(), lift, kg: Array.isArray(load) ? load[i] : load, reps: count, setNumber: i + 1, effort,
        }));
      }
    }
    session(0, 'Upper body', [
      ['Bench', [top-15,top-10,top-5,top], [8,5,3,1]],
      ['Incline bench',40+extra,[10,9,8]], ['Cable row',40+extra,[10,10,9]], ['Triceps extension',15+extra,[12,10,10]],
    ],48+week%4);
    if (week !== 5) session(1, 'Lower body', [
      ['Squat',[70+extra,80+extra,90+extra,week===6?110:95+extra],[8,6,4,2]],
      ['Leg press',120+2*extra,[12,10,10]], ['Crunch',null,[15,12,12]],
    ],43+week%6);
    if (week !== 2) session(3,'Pull day',[
      ['Deadlift',[90+extra,105+extra,115+extra,week===6?135:120+extra],[5,4,3,1]],
      ['Lat pulldown',42.5+extra,[10,10,8]], ['Biceps curl',10,[12,10,9]],
    ],46+week%3);
    if (week!==7 && week!==4) session(week===5?6:5,'Upper volume',[
      ['Bench',top-17.5,[8,8,7]], ['Shoulder press',25+extra,[8,8,7]], ['Cable row',40+extra,[12,10,10]],
    ],39+week%6,7);
  });
  return {...sample, name:'Pranjal', goal:'Strength', goals:['Strength'], split:'Upper / Lower',
    days:['Mon','Tue','Thu','Sat'], time:'Morning', appearance:'Light', history, friends:[], runs:[]};
}
