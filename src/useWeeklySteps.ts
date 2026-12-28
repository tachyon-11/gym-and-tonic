import { demoWearable } from './demoWearable';
import { recordingDemo } from './demoProfile';
import type { DailySteps } from './load';

export function useWeeklySteps(demo: boolean, _stepCreditKey: string): DailySteps {
  return demo && !recordingDemo ? demoWearable().dailySteps : {};
}
