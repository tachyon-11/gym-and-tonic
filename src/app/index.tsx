import { useLocalSearchParams } from 'expo-router';
import { Social } from '../Social';

export default function Around() {
  const { find } = useLocalSearchParams<{ find?: string }>();
  return <Social findPeople={find === '1'} />;
}
