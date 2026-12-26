import { Feather } from '@expo/vector-icons';
import { Text, View } from 'react-native';
import { LoadCard } from '../LoadCard';
import { usePreview } from '../preview';
import { Button, useTheme } from '../ui';

import { SessionList } from '../SessionDetails';

export default function Home() {
  const { s, mint } = useTheme();
  const { open, saved } = usePreview();
  const showExample = !saved.runs?.length && !saved.history.some(({ date }) => date !== 'Demo');
  return (
    <>
      <Text accessibilityRole="header" style={s.title}>
        Home
      </Text>
      <View style={s.wrap}>
        {(
          [
            ['Start workout', 'play'],
            ['Log session', 'plus'],
          ] as const
        ).map(([title, icon]) => (
          <View key={title} style={{ flexGrow: 1, flexBasis: 136 }}>
            <Button title={title} icon={icon} active={title === 'Start workout'} onPress={() => open(title)} />
          </View>
        ))}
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
