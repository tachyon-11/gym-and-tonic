import { useEffect, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import { detectWorkout, gyms, matches, workouts, type Profile, type Workout } from './session';
import { Button, Choices, useTheme } from './ui';
import { Microphone } from './Tonic';

export function Gym({ p, connect }: { p: Profile; connect: (name: string) => void }) {
  const { s } = useTheme();
  const [gym, setGym] = useState(0);
  const [day, setDay] = useState<Workout>('Push');
  const [expires, setExpires] = useState(0);
  const [recurring, setRecurring] = useState(false);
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
  const venue = gyms[gym];
  return (
    <>
      <View style={s.card}>
        <Text style={s.label}>DEMO GYMS</Text>
        {!active ? (
          <Choices
            items={gyms.map((g) => g.name)}
            selected={[venue.name]}
            pick={(value) => setGym(gyms.findIndex((g) => g.name === value))}
          />
        ) : (
          <>
            <Text style={s.name}>{venue.name}</Text>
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
          onPress={() => {
            setExpires(active ? 0 : Date.now() + 90 * 60_000);
            setInvite(undefined);
          }}
        />
      </View>
      {active && (
        <>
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
