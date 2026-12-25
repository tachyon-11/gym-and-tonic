import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme, Button } from '../ui';
import { usePreview } from '../preview';
import { demoMembers } from '../session';

export default function Circle() {
  const { s, mint } = useTheme();
  const { p, open } = usePreview();
  const hasCrew = p.friends.length > 0;
  const names = hasCrew ? p.friends : demoMembers.map((member) => member.name);
  return (
    <>
      <Text style={s.title}>Circle</Text>
      <Button title="See who’s here" active onPress={() => router.navigate('/partners')} />
      <Text style={s.label}>{hasCrew ? 'YOUR CREW · DEMO' : 'SAMPLE TRAINING PARTNERS'}</Text>
      {names.map((name) => {
        const member = demoMembers.find((item) => item.name === name);
        return (
          <View key={name} style={[s.card, s.row]}>
            <View style={[s.avatar, { width: 44, height: 44, borderWidth: 0 }]}>
              <Text style={[s.name, { color: mint }]}>{name[0]}</Text>
            </View>
            <View style={s.fill}>
              <Text style={s.name}>{name}</Text>
              {member && (
                <>
                  <Text style={s.copy}>{member.goals.join(' · ')}</Text>
                  <Text style={s.copy}>
                    {member.days.join(', ')} · {member.time}
                  </Text>
                </>
              )}
            </View>
          </View>
        );
      })}
      {hasCrew && <Button title="Demo inbox" onPress={() => open('Inbox')} />}
    </>
  );
}
