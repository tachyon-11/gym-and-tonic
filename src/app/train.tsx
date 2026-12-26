import { Feather } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';
import { LoadCard } from '../LoadCard';
import { usePreview } from '../preview';
import { Button, useTheme } from '../ui';

import { SessionList } from '../SessionDetails';
import { useLanguage } from '../Language';

export default function Train() {
  const { t } = useLanguage();
  const { s, mint } = useTheme();
  const { open, showTrainActions } = usePreview();
  return (
    <>
      <LoadCard />
      {showTrainActions && (
        <View style={[s.row, { alignItems: 'stretch' }]}>
          <Button title="Start workout" style={s.fill} active onPress={() => open('Start workout')} />
          <Button title="Log session" style={s.fill} outlined onPress={() => open('Log session')} />
        </View>
      )}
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
