import { useState } from 'react';
import { Image, ScrollView, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Profile } from './session';
import { Button, Choices, Field, lightTheme } from './ui';

export function FirstVisit({
  profile,
  onSave,
  error,
}: {
  profile: Profile;
  onSave: (p: Profile) => void;
  error: string;
}) {
  const { s } = lightTheme;
  const [name, setName] = useState(profile.name);
  const [experience, setExperience] = useState(profile.experience);
  const [goal, setGoal] = useState('Strength');
  return (
    <SafeAreaView style={s.base}>
      <ScrollView
        style={s.frame}
        contentContainerStyle={[s.body, { paddingVertical: 32 }]}
        keyboardShouldPersistTaps="handled"
      >
        <Image
          source={require('../assets/day_logo.png')}
          style={{ width: 166, height: 36 }}
          resizeMode="contain"
        />
        <Text style={s.title}>Your training</Text>
        <Field label="First name" value={name} maxLength={48} onChangeText={setName} />
        <Text style={s.name}>Goal</Text>
        <Choices
          items={['Strength', 'Build muscle', 'Running', 'Hybrid', 'Calisthenics']}
          selected={[goal]}
          pick={setGoal}
        />
        <Text style={s.name}>Experience</Text>
        <Choices
          items={['Beginner', 'Intermediate', 'Advanced']}
          selected={[experience]}
          pick={setExperience}
        />
        {!!error && <Text style={s.error}>{error}</Text>}
        <Button
          title="Continue"
          active
          disabled={!name.trim()}
          onPress={() =>
            onSave({
              ...profile,
              name: name.trim(),
              experience,
              goal,
              goals: [goal],
              setupDone: true,
            })
          }
        />
      </ScrollView>
    </SafeAreaView>
  );
}
