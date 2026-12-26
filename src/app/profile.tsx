import { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { appearances, best, classify, goals, lifts, tags } from '../session';
import { Button, Choices, Field, useTheme, toggle } from '../ui';
import { usePreview } from '../preview';

export default function ProfileScreen() {
  const { s, mint, muted, onMint } = useTheme();
  const { p, update, open } = usePreview();
  const [all, setAll] = useState(false);
  const [section, setSection] = useState('');
  const [error, setError] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  async function photo() {
    setError('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
      });
      if (result.canceled) return;
      setPhotoBusy(true);
      const { uri, width, height } = result.assets[0];
      const size = Math.min(width, height);
      const image = await ImageManipulator.manipulate(uri)
        .crop({
          originX: Math.floor((width - size) / 2),
          originY: Math.floor((height - size) / 2),
          width: size,
          height: size,
        })
        .resize({ width: 192, height: 192 })
        .renderAsync();
      const output = await image.saveAsync({
        format: SaveFormat.JPEG,
        compress: 0.8,
        base64: true,
      });
      if (!output.base64) throw new Error('No image data');
      update({ photo: `data:image/jpeg;base64,${output.base64}` });
    } catch {
      setError('Could not load this photo. Try a JPEG or PNG.');
    } finally {
      setPhotoBusy(false);
    }
  }
  const sections = [
    { title: 'Personal details', summary: 'Name, private contacts & experience', icon: 'user' },
    {
      title: 'Goals',
      summary: p.goals.map((g) => goals[g]?.badge ?? g).join('  ·  ') || 'Add your goals',
      icon: 'target',
    },
  ] as const;
  return (
    <>
      <Text accessibilityRole="header" style={s.title}>
        Profile
      </Text>
      {!!error && <Text style={s.error}>{error}</Text>}
      <View style={s.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Choose profile photo"
          onPress={photo}
          disabled={photoBusy}
        >
          {p.photo ? (
            <Image source={{ uri: p.photo }} style={s.avatar} />
          ) : (
            <View style={s.avatar}>
              <Text style={[s.title, { color: mint }]}>
                {p.name.trim()[0]?.toUpperCase() || '?'}
              </Text>
            </View>
          )}
          <View
            style={{
              position: 'absolute',
              right: 0,
              bottom: 0,
              backgroundColor: mint,
              padding: 5,
              borderRadius: 15,
            }}
          >
            <Feather name="camera" size={14} color={onMint} />
          </View>
        </Pressable>
        <View style={s.fill}>
          <Text style={s.name}>{p.name || 'Your name'}</Text>
          <Text style={s.copy}>{[p.experience, p.time].filter(Boolean).join(' · ')}</Text>
          <Text style={s.copy}>Contact details stay on this phone.</Text>
        </View>
      </View>
      <View style={s.card}>
        <View style={s.row}>
          <Text style={[s.label, s.fill]}>PERSONAL RECORDS / KG</Text>
          <Button
            icon="edit-2"
            title="Edit"
            accessibilityLabel="Edit personal records"
            onPress={() => open('Edit records')}
          />
        </View>
        <View style={s.row}>
          {lifts.map((l) => (
            <View key={l} style={s.fill}>
              <Text style={[s.title, { color: mint }]}>{best(p.history, l) || '—'}</Text>
              <Text style={s.copy}>{l}</Text>
            </View>
          ))}
        </View>
        {p.history.some((e) => e.date === 'Demo') && (
          <Text style={s.copy}>Includes sample lifts.</Text>
        )}
      </View>
      <View style={s.card}>
        <Text style={s.label}>APPEARANCE</Text>
        <View style={s.row}>
          {appearances.map((appearance) => (
            <View key={appearance} style={s.fill}>
              <Button
                title={appearance}
                selected={(p.appearance ?? 'System') === appearance}
                onPress={() => update({ appearance })}
              />
            </View>
          ))}
        </View>
      </View>
      {sections.map(({ title, summary, icon }, i) => (
        <View key={title} style={s.card}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={title}
            accessibilityState={{ expanded: section === title }}
            style={[s.row, { minHeight: 44 }]}
            onPress={() => setSection(section === title ? '' : title)}
          >
            <Feather name={icon} size={21} color={mint} />
            <View style={s.fill}>
              <Text style={s.name}>{title}</Text>
              {section !== title && <Text style={s.copy}>{summary}</Text>}
            </View>
            <Feather
              name={section === title ? 'chevron-up' : 'chevron-down'}
              size={19}
              color={muted}
            />
          </Pressable>
          {section === title &&
            (i === 0 ? (
              <>
                <Field
                  label="Public name"
                  value={p.name}
                  onChangeText={(name) => update({ name })}
                />
                <Text style={s.copy}>
                  Optional contacts are stored locally, unencrypted. Use sample data on shared
                  devices.
                </Text>
                <Field
                  label="Private email"
                  autoCapitalize="none"
                  keyboardType="email-address"
                  value={p.email}
                  onChangeText={(email) => update({ email })}
                />
                <Field
                  label="Private phone"
                  keyboardType="phone-pad"
                  value={p.phone}
                  onChangeText={(phone) => update({ phone })}
                />
                <Choices
                  items={['Beginner', 'Intermediate', 'Advanced']}
                  selected={[p.experience]}
                  pick={(experience) => update({ experience })}
                />
                {!!p.photo && <Button title="Remove photo" onPress={() => update({ photo: '' })} />}
              </>
            ) : (
              <>
                <Field
                  label="What are you training for?"
                  value={p.goal}
                  multiline
                  onChangeText={(goal) => {
                    setAll(false);
                    update({ goal, goals: classify(goal) });
                  }}
                />
                {!p.goals.length && !all && (
                  <Text style={s.copy}>Try “build muscle” or browse tags.</Text>
                )}
                <View style={s.wrap}>
                  {(all ? tags : p.goals).map((tag) => (
                    <Button
                      key={tag}
                      title={goals[tag]?.badge ?? tag}
                      selected={p.goals.includes(tag)}
                      onPress={() => update({ goals: toggle(p.goals, tag) })}
                    />
                  ))}
                </View>
                <Button
                  title={all ? 'Show selected' : 'Browse tags'}
                  onPress={() => setAll(!all)}
                />
              </>
            ))}
        </View>
      ))}
    </>
  );
}
