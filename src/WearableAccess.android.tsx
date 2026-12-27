import { useCallback, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Linking, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useLanguage } from './Language';
import { usePreview } from './preview';
import { Button, useTheme } from './ui';
import { canReadWearable } from './wearablePermissions';

const statusText = {
  checking: 'Checking Health Connect…',
  unavailable: 'Health Connect is not available on this device.',
  update: 'Install or update Health Connect to continue.',
  available: 'Health Connect available',
  error: 'Could not check Health Connect. Try again.',
};

export default function WearableAccess() {
  const { t } = useLanguage();
  const { s } = useTheme();
  const { sleepCheckInKey, stepCreditKey } = usePreview();
  const [status, setStatus] = useState<keyof typeof statusText>('checking');
  const [sleepAllowed, setSleepAllowed] = useState(false);
  const [stepsAllowed, setStepsAllowed] = useState(false);
  const [stepCredit, setStepCredit] = useState(false);
  const [checkIn, setCheckIn] = useState<boolean>();
  const [savingCheckIn, setSavingCheckIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);

  const refresh = useCallback(async (ask?: 'SleepSession' | 'Steps') => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    setSleepAllowed(false);
    setStepsAllowed(false);
    try {
      const settings = new Map(await AsyncStorage.multiGet([sleepCheckInKey, stepCreditKey]));
      setCheckIn(settings.get(sleepCheckInKey) === 'on');
      setStepCredit(settings.get(stepCreditKey) === 'on');
      const health = await import('react-native-health-connect');
      const availability = await health.getSdkStatus();
      if (availability !== health.SdkAvailabilityStatus.SDK_AVAILABLE) {
        setStatus(availability === health.SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED
          ? 'update' : 'unavailable');
        return;
      }
      if (!(await health.initialize())) throw new Error('Health Connect did not initialize.');
      let granted = await health.getGrantedPermissions();
      if (ask && !canReadWearable(granted, ask)) {
        await health.requestPermission([{ accessType: 'read', recordType: ask }]);
        granted = await health.getGrantedPermissions();
      }
      const steps = canReadWearable(granted, 'Steps');
      if (ask === 'Steps' && steps) {
        await AsyncStorage.setItem(stepCreditKey, 'on');
        setStepCredit(true);
      }
      setStepsAllowed(steps);
      setSleepAllowed(canReadWearable(granted, 'SleepSession'));
      setStatus('available');
      if (ask && !canReadWearable(granted, ask)) {
        setError('Health Connect access was not granted.');
      }
    } catch {
      setStatus('error');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }, [sleepCheckInKey, stepCreditKey]);

  useFocusEffect(useCallback(() => {
    void refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => subscription.remove();
  }, [refresh]));

  async function openSettings() {
    setError('');
    try {
      if (status === 'update') {
        await Linking.openURL('https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata');
      } else {
        const health = await import('react-native-health-connect');
        health.openHealthConnectSettings();
      }
    } catch {
      setError('Could not open Health Connect. Try opening it from Android settings.');
    }
  }

  async function toggleCheckIn() {
    setSavingCheckIn(true);
    setError('');
    try {
      if (checkIn) await AsyncStorage.removeItem(sleepCheckInKey);
      else await AsyncStorage.setItem(sleepCheckInKey, 'on');
      setCheckIn(!checkIn);
    } catch {
      setError('Could not save your sleep check-in preference. Try again.');
    } finally {
      setSavingCheckIn(false);
    }
  }

  async function stopStepCredit() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await AsyncStorage.removeItem(stepCreditKey);
      setStepCredit(false);
    } catch {
      setError('Could not turn off step credit. Try again.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const available = status === 'available';
  return (
    <>
      <Text style={s.copy}>{t('Manage read-only access through Health Connect. Gym & Tonic does not read workout heart rate yet.')}</Text>
      <Text accessibilityLiveRegion="polite" style={status === 'error' ? s.error : s.copy}>{t(statusText[status])}</Text>
      {!!error && <Text accessibilityRole="alert" style={s.error}>{t(error)}</Text>}
      {((available && !sleepAllowed) || status === 'error') && (
        <Button
          title={status === 'error' ? 'Try again' : 'Connect wearable'}
          icon="link"
          outlined
          disabled={busy}
          onPress={() => void refresh(status === 'error' ? undefined : 'SleepSession')}
        />
      )}
      {(available || status === 'update') && (
        <Button
          title={status === 'update' ? 'Get Health Connect' : 'Manage Health Connect access'}
          disabled={busy}
          onPress={() => void openSettings()}
        />
      )}
      {checkIn !== undefined && (sleepAllowed || checkIn) && (
        <>
          <Text style={s.copy}>{t('Sleep check-ins compare recent overnight sessions on this phone. No sleep readings are saved by Gym & Tonic or sent to Sarvam.')}</Text>
          <Button
            title={checkIn ? 'Turn off sleep check-ins' : 'Turn on sleep check-ins'}
            outlined
            disabled={busy || savingCheckIn}
            onPress={() => void toggleCheckIn()}
          />
          {checkIn && !sleepAllowed && !busy && (
            <Text style={s.copy}>{t('Sleep check-ins are paused without Health Connect sleep access.')}</Text>
          )}
        </>
      )}
      {(available || stepCredit) && (
        <View style={s.card}>
          <Text style={s.buttonText}>{t('Steps in Tonic Load')}</Text>
          <Text style={s.copy}>{t('Optional. Steps stay on this phone and can add a small bonus on days without a logged run.')}</Text>
          {stepCredit && !stepsAllowed && !busy && (
            <Text style={s.copy}>{t('Step credit is paused without Health Connect steps access.')}</Text>
          )}
          {available && (!stepCredit || !stepsAllowed) && (
            <Button title="Count steps in Tonic Load" outlined disabled={busy} onPress={() => void refresh('Steps')} />
          )}
          {stepCredit && (
            <Button title="Turn off step credit" disabled={busy} onPress={() => void stopStepCredit()} />
          )}
        </View>
      )}
    </>
  );
}
