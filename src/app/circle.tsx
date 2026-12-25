import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme, Button } from '../ui';
import { usePreview } from '../preview';

export default function Circle() {
  const { s } = useTheme();
  const { p, open } = usePreview();
  return (
    <>
      <Text style={s.title}>Circle</Text>
      {!p.friends.length ? (
        <View style={{ gap: 16, paddingVertical: 24 }}>
          <Text style={s.name}>Find someone to train with</Text>
          <Button title="See who’s here" active onPress={() => router.navigate('/partners')} />
        </View>
      ) : (
        <>
          <Text style={s.label}>Demo partners</Text>
          {p.friends.map((name) => (
            <Text key={name} style={s.name}>
              {name}
            </Text>
          ))}
          <Button title="Demo inbox" onPress={() => open('Inbox')} />
        </>
      )}
    </>
  );
}
