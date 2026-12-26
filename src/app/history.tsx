import { Text } from 'react-native';
import { SessionList } from '../SessionDetails';
import { useTheme } from '../ui';

import { useLanguage } from '../Language';

export default function History() {
  const { t } = useLanguage();
  const { s } = useTheme();
  return (
    <>
      <Text accessibilityRole="header" style={s.title}>
        Workout         {t('History')}
      </Text>
      <SessionList />
    </>
  );
}
