import { Feather } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { AppState, Text, View } from 'react-native';
import { circleFix, circleMobile, preciseCirclePermission } from './circleLocation';
import { nearbyPrompt, nearbyVenues, pilotVenues, type Zone } from './circleVenues';
import { BottomSheet } from './Gym';
import { Button, useTheme } from './ui';
import { useLanguage } from './Language';

function NearbyDetector({ render }: { render: (venues: Zone[]) => ReactNode }) {
  const [foreground, setForeground] = useState(() => AppState.currentState === 'active');
  const [venues, setVenues] = useState<Zone[]>([]);

  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      setForeground(state === 'active');
      if (state !== 'active') setVenues([]);
    });
    return () => listener.remove();
  }, []);

  useEffect(() => {
    if (!foreground) return;
    let stopped = false;
    let checking = false;
    let reported = false;
    async function check() {
      if (checking || AppState.currentState !== 'active') return;
      checking = true;
      try {
        if (!(await preciseCirclePermission(false)) || stopped) {
          if (!stopped) setVenues([]);
          return;
        }
        const fix = await circleFix(() => stopped);
        if (!stopped) setVenues(fix.accuracy > 0 && fix.accuracy <= 30
          ? nearbyVenues(fix).map(({ venue }) => venue) : []);
      } catch {
        if (!stopped && AppState.currentState === 'active') {
          setVenues([]);
          if (!reported) console.warn('Nearby venues could not be refreshed.');
          reported = true;
        }
      } finally {
        checking = false;
      }
    }
    void check();
    const timer = setInterval(() => void check(), 30000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [foreground]);

  return foreground ? render(venues) : null;
}

export function NearbyVenuePrompt({
  eligible, storageKey,
}: { eligible: boolean; storageKey: string }) {
  const { t } = useLanguage();
  const { s, mint } = useTheme();
  const [dismissed, setDismissed] = useState<string[]>();

  useEffect(() => {
    let stopped = false;
    void AsyncStorage.getItem(storageKey).then((raw) => {
      const ids: unknown = raw === null ? [] : JSON.parse(raw);
      if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string'))
        throw new Error('Invalid nearby venue preferences.');
      if (!stopped) setDismissed(ids);
    }).catch(() => {
      if (!stopped) console.warn('Could not load dismissed nearby venues.');
    });
    return () => { stopped = true; };
  }, [storageKey]);

  if (!eligible || !dismissed) return null;
  const render = (venues: Zone[]) => {
    const { venue, acknowledged } = nearbyPrompt(venues, dismissed);
    if (!venue) return null;
    const dismiss = () => {
      setDismissed(acknowledged);
      void AsyncStorage.setItem(storageKey, JSON.stringify(acknowledged)).catch(() => {
        console.warn('Could not save dismissed nearby venues.');
      });
    };
    return (
      <BottomSheet close={dismiss}>
        <View style={{ gap: 8, paddingRight: 44 }}>
          <View style={s.row}>
            <Feather name="map-pin" size={16} color={mint} />
            <Text style={[s.label, { color: mint }]}>{t('GYM NEARBY')}</Text>
          </View>
          <Text accessibilityRole="header" style={s.title}>{t('Ready for today?')}</Text>
          <Text style={s.name}>{circleMobile ? venue.name : `(Demo) ${venue.name}`}</Text>
          <Text style={s.copy}>{t('Opens a demo roster with fictional members.')}</Text>
        </View>
        <Button
          active
          title="See who’s here"
          onPress={() => {
            dismiss();
            router.navigate({ pathname: '/partners', params: { demo: '1', venue: venue.id } });
          }}
        />
        <Button title="Not now" onPress={dismiss} />
      </BottomSheet>
    );
  };
  return circleMobile ? <NearbyDetector render={render} /> : render(pilotVenues.slice(0, 1));
}
