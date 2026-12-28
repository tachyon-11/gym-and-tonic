import { useCallback, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { demoWearable } from './demoWearable';
import { stepDayBoundaries, type DailySteps } from './load';
import { canReadWearable } from './wearablePermissions';

async function readWeeklySteps(now: Date, signal: AbortSignal): Promise<DailySteps> {
  const health = await import('react-native-health-connect');
  if (signal.aborted || await health.getSdkStatus() !== health.SdkAvailabilityStatus.SDK_AVAILABLE) return {};
  if (signal.aborted) return {};
  if (!(await health.initialize())) throw new Error('Health Connect did not initialize.');
  if (signal.aborted) return {};
  const granted = await health.getGrantedPermissions();
  if (signal.aborted || !canReadWearable(granted, 'Steps')) return {};

  const totals: Record<string, number> = {};
  const boundaries = stepDayBoundaries(now);
  for (let i = 0; i < boundaries.length - 1 && !signal.aborted; i++) {
    const start = boundaries[i];
    if (start >= now) break;
    const next = boundaries[i + 1];
    const result = await health.aggregateRecord({
      recordType: 'Steps',
      timeRangeFilter: {
        operator: 'between',
        startTime: start.toISOString(),
        endTime: (next < now ? next : now).toISOString(),
      },
    });
    if (result.dataOrigins.length && Number.isInteger(result.COUNT_TOTAL) && result.COUNT_TOTAL >= 0) {
      totals[start.toDateString()] = result.COUNT_TOTAL;
    }
  }
  return totals;
}

export function useWeeklySteps(demo: boolean, stepCreditKey: string): DailySteps {
  const [totals, setTotals] = useState<DailySteps>({});
  useFocusEffect(useCallback(() => {
    if (demo) return;
    setTotals({});
    let pending: AbortController | undefined;
    async function refresh() {
      if (pending || AppState.currentState !== 'active') return;
      const controller = new AbortController();
      pending = controller;
      try {
        const enabled = await AsyncStorage.getItem(stepCreditKey);
        const next = enabled === 'on' && !controller.signal.aborted
          ? await readWeeklySteps(new Date(), controller.signal) : {};
        if (!controller.signal.aborted) setTotals(next);
      } catch {
        if (!controller.signal.aborted) {
          setTotals({});
          console.warn('Could not refresh step credit from Health Connect.');
        }
      } finally {
        if (pending === controller) pending = undefined;
      }
    }
    void refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
      else {
        pending?.abort();
        pending = undefined;
        setTotals({});
      }
    });
    const timer = setInterval(() => void refresh(), 30 * 60_000);
    return () => {
      pending?.abort();
      subscription.remove();
      clearInterval(timer);
    };
  }, [demo, stepCreditKey]));
  return demo ? demoWearable().dailySteps : totals;
}
