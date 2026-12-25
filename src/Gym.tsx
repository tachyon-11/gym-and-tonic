import { useEffect, useState } from 'react';
import { AppState, Linking, Text, View } from 'react-native';
import * as Location from 'expo-location';
import {
  detectWorkout,
  gymRadiusMeters,
  gyms,
  matches,
  nearby,
  workouts,
  type Profile,
  type Workout,
} from './session';
import { Button, Choices, useTheme } from './ui';
import { Microphone } from './Tonic';

export function Gym({ p, connect }: { p: Profile; connect: (name: string) => void }) {
  const { s } = useTheme();
  const [gym, setGym] = useState(0);
  const [day, setDay] = useState<Workout>('Push');
  const [expires, setExpires] = useState(0);
  const [recurring, setRecurring] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [transcript, setTranscript] = useState('');
  const suggestion = detectWorkout(transcript);
  function chooseDay(workout: Workout) {
    setDay(workout);
    setTranscript('');
  }
  const [invite, setInvite] = useState<{ name: string; text: string }>();
  const active = expires !== 0;
  useEffect(() => {
    if (!expires) return;
    const timer = setTimeout(() => setExpires(0), expires - Date.now());
    const subscription = AppState.addEventListener('change', () => {
      if (Date.now() >= expires) setExpires(0);
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [expires]);
  const partners = active ? matches(p, day, gym, recurring) : [];
  async function locate() {
    setBusy(true);
    setMessage('');
    try {
      if (!(await Location.requestForegroundPermissionsAsync()).granted) {
        setMessage('Location denied. Pick a demo gym instead.');
        return;
      }
      const { coords } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      const found = nearby(coords.latitude, coords.longitude, coords.accuracy ?? Infinity);
      if (!coords.accuracy || coords.accuracy > gymRadiusMeters)
        setMessage('Location too approximate. Select a demo gym.');
      else if (!found)
        setMessage(
          `Couldn’t confirm a demo gym within ${gymRadiusMeters} m. Choose one manually to simulate a visit.`,
        );
      else {
        setGym(gyms.indexOf(found));
        setMessage(`GPS nearby: ${found.name}. Confirm before checking in.`);
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Location unavailable. Choose a demo gym.');
    } finally {
      setBusy(false);
    }
  }
  const venue = gyms[gym];
  return (
    <>
      <Text style={s.title}>Partners</Text>
      <View style={s.card}>
        <Text style={s.label}>DEMO GYMS</Text>
        {!active ? (
          <>
            <Choices
              items={gyms.map((g) => g.name)}
              selected={[venue.name]}
              pick={(value) => {
                if (!busy) {
                  setGym(gyms.findIndex((g) => g.name === value));
                  setMessage('');
                }
              }}
            />
            <Text style={s.copy}>
              One GPS check within {gymRadiusMeters} m. Location isn’t saved or shared.
            </Text>
            <View style={s.row}>
              <Button title={busy ? 'Locating…' : 'Use GPS'} disabled={busy} onPress={locate} />
              <Button
                icon="map-pin"
                title="Open gym in Maps"
                onPress={() =>
                  Linking.openURL(
                    `https://www.google.com/maps/search/?api=1&query=${venue.lat},${venue.lon}`,
                  ).catch(() => setMessage('Cannot open Maps.'))
                }
              />
            </View>
            {!!message && <Text style={s.copy}>{message}</Text>}
          </>
        ) : (
          <>
            <Text style={s.name}>{venue.name}</Text>
            <Text style={s.copy}>
              Demo visit ends at{' '}
              {new Date(expires).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} or
              when you leave Partners.
            </Text>
          </>
        )}
        <View style={s.row}>
          {['Train today', 'Weekly partner'].map((label, i) => (
            <View key={label} style={s.fill}>
              <Button
                title={label}
                active={recurring === (i === 1)}
                onPress={() => {
                  setRecurring(i === 1);
                  setInvite(undefined);
                  setTranscript('');
                }}
              />
            </View>
          ))}
        </View>
        {recurring ? (
          <Text style={s.copy}>
            {p.days.length
              ? `${p.days.join(' · ')} · ${p.time}`
              : 'Set your training days in Routines to find a regular partner.'}
          </Text>
        ) : (
          <>
            <Microphone label="Dictate today’s session" onText={setTranscript}>
              <View style={[s.fill, s.wrap]}>
                {workouts.map((w) => (
                  <Button key={w} title={w} active={day === w} onPress={() => chooseDay(w)} />
                ))}
              </View>
            </Microphone>
            {!!transcript && (
              <View style={s.row}>
                {suggestion ? (
                  <Button title={`Confirm ${suggestion}`} onPress={() => chooseDay(suggestion)} />
                ) : (
                  <Text style={[s.copy, s.fill]}>Say push, pull or legs.</Text>
                )}
                <Button title="Dismiss" onPress={() => setTranscript('')} />
              </View>
            )}
          </>
        )}
        <Button
          active
          title={active ? 'End demo check-in' : 'Start demo check-in'}
          disabled={busy}
          onPress={() => {
            setExpires(active ? 0 : Date.now() + 90 * 60_000);
            setInvite(undefined);
            setMessage('');
          }}
        />
        {!active && <Text style={s.copy}>Try matching for 90 minutes. No real invites are sent.</Text>}
      </View>
      {active && (
        <>
          <Text style={s.label}>SAMPLE MATCHES · SIMULATED INVITES</Text>
          {!partners.length && (
            <Text style={s.copy}>
              No shared weekly slots here. Try Train today or adjust your days in Routines.
            </Text>
          )}
          {partners.map((m) => (
            <View key={m.name} style={s.card}>
              <Text style={s.name}>{m.name}</Text>
              <Text style={s.copy}>{m.why}</Text>
              <Text style={s.label}>DEMO MATCH SCORE · {m.score}/100</Text>
              {p.friends.includes(m.name) && <Text style={s.label}>IN YOUR CREW</Text>}
              {invite?.name === m.name ? (
                <>
                  <Text style={s.copy}>Demo sent: {invite.text}</Text>
                  {!p.friends.includes(m.name) && (
                    <Button
                      title="Simulate mutual acceptance"
                      onPress={() => {
                        connect(m.name);
                        setInvite(undefined);
                      }}
                    />
                  )}
                  <Button title="Dismiss" onPress={() => setInvite(undefined)} />
                </>
              ) : (
                !invite && (
                  <View style={s.wrap}>
                    {(recurring
                      ? m.sharedDays.map((d) => `Every ${d} ${p.time.toLowerCase()}?`)
                      : ['Hey, wanna train together?', 'Can you spot me?']
                    ).map((text) => (
                      <Button
                        key={text}
                        title={text}
                        onPress={() =>
                          setInvite({
                            name: m.name,
                            text: recurring ? `Want to train at ${venue.name}? ${text}` : text,
                          })
                        }
                      />
                    ))}
                  </View>
                )
              )}
            </View>
          ))}
        </>
      )}
      {!!p.friends.length && <Text style={s.copy}>Your crew: {p.friends.join(', ')}</Text>}
    </>
  );
}
