import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { LoadCard } from '../LoadCard';
import { usePreview } from '../preview';
import { useTheme } from '../ui';

const sessions = [
  ['Upper push', 'Indiranagar', 'Today', '7:10 PM', 'arrow-up-right'],
  ['5K run', 'Cubbon Park', 'Wed', '6:35 AM', 'wind'],
  ['Lower body', 'Indiranagar', 'Mon', '7:05 PM', 'activity'],
] as const;

export default function Home() {
  const { s, mint, onMint, ink, inset, chart } = useTheme();
  const { open } = usePreview();
  return (
    <>
      <LoadCard />
      <Text style={s.label}>RECENT SESSIONS / SAMPLE</Text>
      <View style={[s.card, { gap: 12 }]}>
        {sessions.map(([name, place, date, time, icon]) => (
          <View key={name} style={s.row}>
            <View style={{ padding: 10, backgroundColor: inset, borderRadius: 12 }}>
              <Feather name={icon} color={chart[2]} size={19} />
            </View>
            <View style={s.fill}>
              <Text style={[s.name, { fontSize: 15 }]}>{name}</Text>
              <Text style={s.copy}>{place}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={s.buttonText}>{date}</Text>
              <Text style={s.copy}>{time}</Text>
            </View>
          </View>
        ))}
      </View>
      <View style={s.row}>
        {(
          [
            ['Log', 'plus'],
            ['Start', 'play'],
            ['Data', 'bar-chart-2'],
          ] as const
        ).map(([name, icon]) => {
          const start = name === 'Start';
          return (
            <Pressable
              key={name}
              accessibilityRole="button"
              accessibilityLabel={name}
              onPress={() =>
                name === 'Data'
                  ? router.navigate('/progress')
                  : open(start ? 'Start workout' : 'Log session')
              }
              style={[
                s.button,
                s.row,
                s.fill,
                { paddingVertical: 16, paddingHorizontal: 5, gap: 6 },
                start && { backgroundColor: mint },
              ]}
            >
              <Feather name={icon} size={18} color={start ? onMint : ink} />
              <Text style={[s.buttonText, start && { color: onMint }]}>{name}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={s.card}>
        <View style={s.row}>
          <Feather name="zap" size={18} color={mint} />
          <Text style={[s.label, { color: mint }]}>TONIC INSIGHTS / LAST 7 DAYS</Text>
        </View>
        <Text style={s.name}>Three sessions, one new best</Text>
        <Text style={s.copy}>
          You trained every other day. Your 5K was 42 seconds faster than last week.
        </Text>
        <Text style={s.copy}>
          Bench held at 60 kg for three sessions. Track reps at the same weight before calling it a
          plateau.
        </Text>
        <Text style={s.label}>SAMPLE INSIGHTS</Text>
      </View>
    </>
  );
}
