import { Text } from 'react-native';
import { SessionList } from '../SessionDetails';
import { useTheme } from '../ui';

export default function History() {
  const { s } = useTheme();
  return (
    <>
      <Text accessibilityRole="header" style={s.title}>
        Workout history
      </Text>
      <SessionList />
    </>
  );
}
