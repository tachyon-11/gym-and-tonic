import * as Location from 'expo-location';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState, Image, Platform, Pressable, Text, View } from 'react-native';
import {
  initial,
  intents,
  LiveSession,
  publicCard,
  VisitError,
  zoneName,
  type Member,
} from './LiveGymSession';
import type { Profile } from './session';
import { Button, Choices, useTheme } from './ui';

async function locate(first: boolean, stopped: () => boolean) {
  const permission = await (first
    ? Location.requestForegroundPermissionsAsync()
    : Location.getForegroundPermissionsAsync());
  const precise =
    Platform.OS === 'android'
      ? permission.android?.accuracy === 'fine'
      : permission.ios?.accuracy === 'full';
  if (!permission.granted || !precise)
    throw new VisitError('Allow precise location while using the app in Settings.');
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

type Props = { p: Profile; token?: () => Promise<string>; onDemo: () => void };

export function LiveGym({ p, token, onDemo }: Props) {
  const { s } = useTheme();
  const session = useRef<LiveSession | null>(null);
  const [phase, setPhase] = useState<'off' | 'live' | 'leaving'>('off');
  const [snapshot, setSnapshot] = useState(initial);
  const [selected, select] = useState('');
  const [message, setMessage] = useState('');
  const { visit, intent, visible, saving } = snapshot;
  const member = visit?.members.find((m) => m.id === selected);
  const card = publicCard(p);
  const supported = token && (Platform.OS === 'android' || Platform.OS === 'ios');

  const stop = useCallback((reason = '') => {
    const current = session.current;
    if (!current) return;
    session.current = null;
    select('');
    setSnapshot(initial);
    setMessage(reason);
    setPhase('leaving');
    void current
      .leave()
      .catch(() => {
        setMessage(
          'Leave not confirmed. Your last check-in may remain visible for up to 5 minutes.',
        );
      })
      .finally(() => setPhase('off'));
  }, []);

  useFocusEffect(
    useCallback(() => {
      const listener = AppState.addEventListener('change', (state) => {
        if (state === 'background') stop();
      });
      return () => {
        listener.remove();
        stop();
      };
    }, [stop]),
  );

  function start() {
    if (!token || session.current || phase !== 'off' || AppState.currentState !== 'active') return;
    const current = new LiveSession((next) => {
      setSnapshot(next);
      select((id) => (next.visit?.members.some((m) => m.id === id) ? id : ''));
    }, stop);
    session.current = current;
    setPhase('live');
    setMessage('');
    void current.start(token, (first) => locate(first, () => session.current !== current));
  }

  if (member)
    return (
      <>
        <View style={s.row}>
          <View style={s.fill}>
            <Button title="Back to people" onPress={() => select('')} />
          </View>
          <Button title="Leave" onPress={() => stop()} />
        </View>
        <Details
          key={JSON.stringify([
            member.id,
            member.modes,
            member.goal,
            member.experience,
            member.split,
            member.window,
            member.frequency,
            member.regularity,
            member.current,
            member.next,
          ])}
          member={member}
          run={async (action) => {
            if (!session.current) throw new VisitError('Visit ended.');
            return session.current.member(action, member.id);
          }}
        />
      </>
    );

  return (
    <>
      <View style={{ gap: 4 }}>
        <Text style={s.name}>{zoneName} · 100 m</Text>
        <Text style={s.copy}>Residential complex, not a verified gym.</Text>
      </View>
      {phase === 'off' ? (
        <>
          {supported ? (
            <>
              <Text style={s.copy}>
                Share precise location here every 30 seconds. You start hidden. If you go visible,
                nearby members can see your profile for up to 5 minutes after your last check.
              </Text>
              <Button active title="Use precise location · Start hidden" onPress={start} />
            </>
          ) : (
            <Text style={s.copy}>Sign in on mobile to use live discovery.</Text>
          )}
          {!!message && (
            <Text accessibilityRole="alert" style={s.error}>
              {message}
            </Text>
          )}
          <Button title="Try demo" onPress={onDemo} />
        </>
      ) : phase === 'leaving' ? (
        <Text style={s.copy}>Leaving…</Text>
      ) : (
        <>
          <View style={s.row}>
            <Text style={[s.copy, s.fill]} accessibilityLiveRegion="polite">
              {saving ? 'Updating…' : visible ? 'Visible' : 'Hidden'}
              {visit?.state !== 'inside' && (visit ? ' · Stay here for 2 min' : ' · Locating…')}
            </Text>
            <Button title="Leave" onPress={() => stop()} />
          </View>
          {!!visit && (
            <View style={s.card}>
              <Text style={s.label}>TODAY’S INTENT</Text>
              {saving ? (
                <Text style={s.copy}>{intent}</Text>
              ) : (
                <Choices
                  items={intents}
                  selected={[intent]}
                  pick={(mode) => session.current?.edit(mode, visible ? p : undefined)}
                />
              )}
              {card ? (
                <>
                  <View style={s.row}>
                    <Photo data={card.photo} />
                    <Text style={[s.copy, s.fill]}>
                      {card.name} · {card.goal} · {card.experience}
                    </Text>
                  </View>
                  <Button
                    title={visible ? 'Hide my profile' : 'Show my profile nearby'}
                    disabled={saving}
                    onPress={() => session.current?.edit(intent, visible ? undefined : p)}
                  />
                </>
              ) : (
                <Text style={s.copy}>
                  Add a small JPEG photo, name, goal and experience in Profile to be visible.
                </Text>
              )}
            </View>
          )}
          {visit?.state === 'inside' && (
            <View style={s.card}>
              <Text style={s.label}>PEOPLE HERE</Text>
              {!visit.members.length && <Text style={s.copy}>No visible profiles yet.</Text>}
              {visit.members.map((m) => (
                <Pressable
                  key={m.id}
                  accessibilityRole="button"
                  style={s.row}
                  onPress={() => select(m.id)}
                >
                  <Photo data={m.photo} />
                  <View style={s.fill}>
                    <Text style={s.name}>{m.name}</Text>
                    <Text style={s.copy}>{m.modes.join(' · ')}</Text>
                  </View>
                  <Text style={s.buttonText}>View</Text>
                </Pressable>
              ))}
            </View>
          )}
        </>
      )}
    </>
  );
}

function Photo({ data }: { data: string }) {
  return (
    <Image
      source={{ uri: `data:image/jpeg;base64,${data}` }}
      style={{ width: 48, height: 48, borderRadius: 24 }}
    />
  );
}

function Details({
  member: m,
  run,
}: {
  member: Member;
  run: (action: 'match' | 'report' | 'block') => ReturnType<LiveSession['member']>;
}) {
  const { s } = useTheme();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [match, setMatch] = useState<Awaited<ReturnType<LiveSession['member']>>>();
  async function act(action: 'block' | 'report' | 'match') {
    setBusy(true);
    setMessage('');
    try {
      const result = await run(action);
      if (action === 'report') setMessage('Reported. Blocking is separate.');
      if (result) setMatch(result);
    } catch {
      setMessage(
        action === 'match' ? 'Prism unavailable.' : 'Couldn’t complete that action. Try again.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={s.card}>
      <View style={s.row}>
        <Photo data={m.photo} />
        <View style={s.fill}>
          <Text style={s.name}>{m.name}</Text>
          <Text style={s.copy}>{m.modes.join(' · ')}</Text>
        </View>
      </View>
      <Text style={s.copy}>
        {[m.goal, m.experience, m.split, m.frequency, m.window, m.regularity]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      {!!m.bio && <Text style={s.copy}>{m.bio}</Text>}
      {!!m.note && <Text style={s.copy}>{m.note}</Text>}
      {!!m.current && <Text style={s.copy}>Now: {m.current}</Text>}
      {!!m.next && <Text style={s.copy}>Next: {m.next}</Text>}
      {match ? (
        <>
          <Text style={s.name}>Training fit</Text>
          {(['today', 'regular'] as const).map((key) => {
            const fit = match[key];
            return (
              <Text key={key} style={s.copy}>
                {key === 'today' ? 'Today' : 'Regular'} ·{' '}
                {fit ? `${fit.score}/100 ${fit.reason}` : 'Unavailable'}
              </Text>
            );
          })}
        </>
      ) : (
        <Button
          title={busy ? 'Comparing…' : 'Compare training'}
          disabled={busy}
          onPress={() => act('match')}
        />
      )}
      <View style={s.wrap}>
        <Button title="Block" disabled={busy} onPress={() => act('block')} />
        <Button title="Report" disabled={busy} onPress={() => act('report')} />
      </View>
      {!!message && (
        <Text accessibilityLiveRegion="polite" style={s.copy}>
          {message}
        </Text>
      )}
    </View>
  );
}
