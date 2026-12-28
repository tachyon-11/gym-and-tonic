function localTime(now: Date, daysAgo: number, hour: number) {
  const date = new Date(now);
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hour, 0, 0, 0);
  return date.getTime();
}

export function demoWearable(now = new Date()) {
  const source = 'Fitbit Air · Demo';
  const workoutStart = localTime(now, 2, 18);
  const day = localTime(now, 0, 0);
  const oxygenSaturation: { at: number; percent: number; source: string }[] = [];
  return {
    source,
    dailySteps: Object.fromEntries(
      [6400, 4800, 7200, 3300, 5600, 4100, 6900]
        .slice(0, (now.getDay() + 6) % 7 + 1)
        .map((steps, daysAgo) => [new Date(localTime(now, daysAgo, 0)).toDateString(), steps]),
    ),
    sleep: [276, 445, 430, 456, 420, 439, 450].map((minutesAsleep, i) => {
      const endedAt = i === 0 ? Math.min(localTime(now, 0, 7), now.getTime()) : localTime(now, i, 7);
      return { endedAt, minutesAsleep, source };
    }),
    heartRate: [108, 124, 141, 153, 132].map((bpm, i) => ({ at: workoutStart + i * 300_000, bpm, source })),
    restingHeartRate: [{ at: day, bpm: 61, source }, { at: localTime(now, 2, 0), bpm: 57, source }],
    hrv: [{ at: localTime(now, 2, 0), rmssdMs: 44, source }], // No reading today.
    activity: [{ startedAt: workoutStart, endedAt: workoutStart + 30 * 60_000, workout: 'Strength', steps: 6400, distanceMeters: 4200, source }],
    oxygenSaturation,
  };
}

export function demoShortSleep(sleep: ReturnType<typeof demoWearable>['sleep'], now: Date) {
  const latest = sleep.find(({ endedAt }) => endedAt >= localTime(now, 0, 0) && endedAt <= now.getTime());
  // Demo trigger only; not a validated recovery threshold.
  return !!latest && latest.minutesAsleep > 0 && latest.minutesAsleep < 360;
}
