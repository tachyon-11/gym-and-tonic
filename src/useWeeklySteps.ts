import { demoWearable } from './demoWearable';
import type { DailySteps } from './load';

export function useWeeklySteps(demo: boolean, _stepCreditKey: string): DailySteps {
  return demo ? demoWearable().dailySteps : {};
}
