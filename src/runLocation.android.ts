import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

const name = 'gym-tonic-run-location';
const stop = async () => {
  if (await Location.hasStartedLocationUpdatesAsync(name)) await Location.stopLocationUpdatesAsync(name);
};
let current: ((points: Location.LocationObject[]) => void) | undefined;
let report: ((message: string) => void) | undefined;

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(name, async ({ data, error }) => {
  if (!current) return stop();
  if (error) report?.('GPS updates stopped. Check location settings or end the run.');
  else if (data?.locations) current(data.locations);
});

export async function startRunLocation(sample: (points: Location.LocationObject[]) => void, error: (message: string) => void) {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted || permission.android?.accuracy !== 'fine') {
    throw new Error('Allow precise location to track your run.');
  }
  await stop();
  current = sample;
  report = error;
  try {
    await Location.startLocationUpdatesAsync(name, {
      accuracy: Location.Accuracy.Highest,
      timeInterval: 2000,
      distanceInterval: 4,
      foregroundService: {
        notificationTitle: 'Run Helper is tracking your run',
        notificationBody: 'Open Gym & Tonic to end your run.',
        killServiceOnDestroy: true,
      },
    });
  } catch (error) {
    current = undefined;
    report = undefined;
    await stop().catch(console.warn);
    throw error;
  }
  return async () => {
    current = undefined;
    report = undefined;
    await stop();
  };
}
