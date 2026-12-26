import { Feather } from '@expo/vector-icons';
import { Pressable, Text } from 'react-native';
import { LoadCard } from '../LoadCard';
import { usePreview } from '../preview';
import { useTheme } from '../ui';

import { SessionList } from '../SessionDetails';
import { useLanguage } from '../Language';

export default function Train() {
  const { t } = useLanguage();
  const { s, mint } = useTheme();
  const { open } = usePreview();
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
    </>
  );
}
