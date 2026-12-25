import { Feather } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';
import { LoadCard } from '../LoadCard';
import { usePreview } from '../preview';
import { useTheme } from '../ui';

import { SessionList } from '../SessionDetails';

export default function Home() {
  const { s, mint, onMint, ink } = useTheme();
  const { open, saved } = usePreview();
  const showExample = !saved.runs?.length && !saved.history.some(({ date }) => date !== 'Demo');
  return (
    <>
      <Text accessibilityRole="header" style={s.title}>
        Home
      </Text>
      <View style={[s.row, { flexWrap: 'wrap', alignItems: 'stretch' }]}>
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
                { flexGrow: 1, flexBasis: 148 },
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
      {showExample && (
        <View style={s.card}>
          <View style={s.row}>
            <Feather name="zap" size={18} color={mint} />
            <Text style={[s.label, { color: mint }]}>EXAMPLE TONIC INSIGHT</Text>
          </View>
          <Text style={s.name}>Three sessions, one new best</Text>
          <Text style={s.copy}>
            In this example, a runner trained every other day and ran a 5K 42 seconds faster than
            the previous week.
          </Text>
        </View>
      )}
    </>
  );
}
