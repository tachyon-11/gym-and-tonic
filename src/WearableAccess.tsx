import { Text } from 'react-native';
import { useLanguage } from './Language';
import { useTheme } from './ui';

export default function WearableAccess() {
  const { t } = useLanguage();
  const { s } = useTheme();
  return <Text style={s.copy}>{t('Connect your wearable in the Gym & Tonic Android app.')}</Text>;
}
