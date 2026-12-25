import { Feather } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';
import { LoadCard } from '../LoadCard';
import { usePreview } from '../preview';
import { useTheme } from '../ui';

import { SessionList } from '../SessionDetails';
import { useLanguage } from '../Language';

export default function Train() {
  const { t } = useLanguage();
  const { s, mint } = useTheme();
  const { open, saved } = usePreview();
  const showExample = !saved.runs?.length && !saved.history.some(({ date }) => date !== 'Demo');
  return (
    <>
      <LoadCard />
      <Pressable
        accessibilityRole="button"
        onPress={() => open('Ask coach')}
        style={[s.row, { minHeight: 44 }]}
      >
        <Feather name="message-circle" size={19} color={mint} />
        <Text style={[s.buttonText, s.fill, { color: mint }]}>{t('Ask coach')}</Text>
        <Feather name="chevron-right" size={17} color={mint} />
      </Pressable>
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
