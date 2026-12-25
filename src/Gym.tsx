import { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import * as Location from 'expo-location';
import {
  gymRadiusMeters,
  gyms,
  matches,
  nearby,
  workouts,
  type Profile,
  type Workout,
} from './session';
import { Button, Choices, mint, s } from './ui';
import { Tonic } from './Tonic';

export function Gym({ p, connect }: { p: Profile; connect: (name: string) => void }) {
  const [gym, setGym] = useState(0);
  const [day, setDay] = useState<Workout>('Push');
  const [active, setActive] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [voice, setVoice] = useState(false);
  const [invite, setInvite] = useState<{ name: string; text: string }>();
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
      const found = nearby(coords.latitude, coords.longitude);
      if (!coords.accuracy || coords.accuracy > gymRadiusMeters)
        setMessage('Location too approximate. Select a demo gym.');
      else if (!found)
        setMessage(
          `No demo gym within ${gymRadiusMeters} m. Choose one manually to simulate a visit.`,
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
      <View style={s.card}>
        <Text style={s.label}>GYM VISIT / DEMO LOCATIONS</Text>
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
              Check once for a demo gym within {gymRadiusMeters} m. Your coordinates aren’t saved or
              shared.
            </Text>
            <View style={s.row}>
              <Button title={busy ? 'Locating…' : 'Use GPS'} disabled={busy} onPress={locate} />
              <Button
                title="Map pin"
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
          <Text style={s.title}>{venue.name}</Text>
        )}
        <Text style={s.label}>TODAY’S SESSION</Text>
        <View style={s.wrap}>
          {workouts.map((w) => (
            <Button key={w} title={w} active={day === w} onPress={() => setDay(w)} />
          ))}
        </View>
        {voice ? (
          <Tonic
            close={() => setVoice(false)}
            choose={(w) => {
              setDay(w);
              setVoice(false);
            }}
          />
        ) : (
          <Button title="Talk to Tonic" onPress={() => setVoice(true)} />
        )}
        <Button
          active
          title={active ? 'Check out' : 'Check in & find partners'}
          disabled={busy}
          onPress={() => {
            setActive(!active);
            setInvite(undefined);
          }}
        />
      </View>
      {active && (
        <>
          <Text style={s.label}>PARTNER FIT / SAMPLE MEMBERS</Text>
          <Text style={s.copy}>
            Ranked by shared lifts, goals, routine and experience. Invitations and replies are
            simulated on this device.
          </Text>
          {matches(p, day, gym).map((m) => (
            <View key={m.name} style={s.card}>
              <View style={s.row}>
                <Text style={[s.name, s.fill]}>{m.name}</Text>
                <Text style={[s.title, { color: mint }]}>{m.score}%</Text>
              </View>
              <Text style={s.copy}>{m.why}</Text>
              {p.friends.includes(m.name) && <Text style={s.label}>IN YOUR CREW</Text>}
              {invite?.name === m.name ? (
                <>
                  <Text style={s.copy}>Demo sent: {invite.text}</Text>
                  {!p.friends.includes(m.name) && (
                    <Button
                      title="Simulate meeting & mutual acceptance"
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
                    {['Hey, wanna train together?', 'Can you spot me?'].map((text) => (
                      <Button
                        key={text}
                        title={text}
                        onPress={() => setInvite({ name: m.name, text })}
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
