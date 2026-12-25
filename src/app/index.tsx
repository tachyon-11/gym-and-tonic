import { Feather } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';
import { LoadCard } from '../LoadCard';
import { usePreview } from '../preview';
import { useTheme } from '../ui';

import { SessionList } from '../SessionDetails';

export default function Home() {
  const { s, mint, onMint, ink } = useTheme();
  const { open } = usePreview();
  return (
    <>
      <View style={s.row}>
        {(
          [
            ['Start workout', 'play'],
            ['Log session', 'plus'],
          ] as const
        ).map(([title, icon]) => {
          const start = title === 'Start workout';
          return (
            <Pressable
              key={title}
              accessibilityRole="button"
              accessibilityLabel={title}
              onPress={() => open(title)}
              style={({ pressed }) => [
                s.button,
                s.row,
                s.fill,
                start && { backgroundColor: mint },
                { opacity: pressed ? 0.6 : 1 },
              ]}
            >
              <Feather name={icon} size={18} color={start ? onMint : ink} />
              <Text style={[s.buttonText, { flexShrink: 1 }, start && { color: onMint }]}>
                {title}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <LoadCard />
      <SessionList recent />
      <View style={s.card}>
        <View style={s.row}>
          <Feather name="zap" size={18} color={mint} />
          <Text style={[s.label, { color: mint }]}>TONIC INSIGHTS · 7 DAYS · SAMPLE</Text>
        </View>
        <Text style={s.name}>Three sessions, one new best</Text>
        <Text style={s.copy}>
          You trained every other day. Your 5K was 42 seconds faster than last week.
        </Text>
        <Text style={s.copy}>
          Bench held at 60 kg for three sessions. Track reps at the same weight before calling it a
          plateau.
        </Text>
      </View>
    </>
  );
}
