import type { LocationObject } from 'expo-location';

export async function startRunLocation(_sample: (points: LocationObject[]) => void, _error: (message: string) => void): Promise<() => Promise<void>> {
  throw new Error('Live run tracking needs Android. Try Demo mode.');
}
