import * as Location from 'expo-location';
import { AppState, Platform } from 'react-native';
import { VisitError } from './LiveGymSession';

export const circleMobile = Platform.OS === 'android' || Platform.OS === 'ios';

export async function preciseCirclePermission(prompt: boolean) {
  const permission = await (prompt
    ? Location.requestForegroundPermissionsAsync()
    : Location.getForegroundPermissionsAsync());
  return permission.granted && (Platform.OS === 'android'
    ? permission.android?.accuracy === 'fine'
    : permission.ios?.accuracy === 'full');
}

export async function circleFix(stopped: () => boolean) {
  if (stopped() || AppState.currentState !== 'active') throw new VisitError('Location stopped.');
  const { coords, timestamp, mocked } = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.High,
    mayShowUserSettingsDialog: false,
  });
  if (mocked || stopped() || AppState.currentState !== 'active')
    throw new VisitError('Live location unavailable.');
  return {
    lat: coords.latitude,
    lon: coords.longitude,
    accuracy: coords.accuracy ?? 0,
    at: Math.floor(timestamp),
  };
}

export async function locateCircle(prompt: boolean, stopped: () => boolean) {
  if (!(await preciseCirclePermission(prompt)))
    throw new VisitError('Allow precise location while using the app in Settings.');
  return circleFix(stopped);
}
