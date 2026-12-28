import { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { appearances, best, classify, goals, lifts, tags } from '../session';
import { Button, Choices, Field, useTheme, toggle } from '../ui';
import { usePreview } from '../preview';
import { useLanguage } from '../Language';
import { deviceLocale, isLanguage, languages } from '../languages';
import WearableAccess from '../WearableAccess';
import { SoloWorkoutReminder } from '../SoloWorkoutReminder';

export default function ProfileScreen() {
  const { s, mint, muted, onMint, inset, tint } = useTheme();
  const { p, appearance, selectAppearance, update, open, demoMode } = usePreview();
  const { language, select, t } = useLanguage();
  const [languageOpen, setLanguageOpen] = useState(false);
  const [languageBusy, setLanguageBusy] = useState(false);
  const [focusedLanguage, setFocusedLanguage] = useState('');
  const [all, setAll] = useState(false);
  const [section, setSection] = useState('');
  const [error, setError] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [appearanceBusy, setAppearanceBusy] = useState(false);
  async function pickAppearance(next: typeof appearance) {
    if (appearanceBusy || next === appearance) return;
    setAppearanceBusy(true);
    setError('');
    try {
      await selectAppearance(next);
    } catch {
      setError('Could not save the appearance. Try again.');
    } finally {
      setAppearanceBusy(false);
    }
  }
  async function pickLanguage(code: string) {
    if (languageBusy || !isLanguage(code)) return;
    if (code === language) {
      setLanguageOpen(false);
      return;
    }
    setLanguageBusy(true);
    setError('');
    try {
      await select(code);
      setLanguageOpen(false);
    } catch {
      setError('Could not save the language. Try again.');
    } finally {
      setLanguageBusy(false);
    }
  }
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
    <View>
      {!!error && <Text accessibilityRole="alert" style={[s.error, { marginBottom: 16 }]}>{t(error)}</Text>}
      <View style={[s.row, { gap: 12, marginBottom: 16 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Choose profile photo')}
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
        <View style={[s.fill, { gap: 4 }]}>
          <Text style={s.name}>{p.name || t('Your name')}</Text>
          <Text style={s.copy}>{[p.experience, p.time].filter(Boolean).map(t).join(' · ')}</Text>
          <Text style={s.copy}>{t('Contact details stay on this phone.')}</Text>
        </View>
      </View>
      <View style={s.card}>
        <View style={s.row}>
          <Text style={[s.label, s.fill]}>{t('PERSONAL RECORDS / KG')}</Text>
          <Button
            icon="edit-2"
            title="Edit"
            accessibilityLabel="Edit personal records"
            onPress={() => open('Edit records')}
          />
        </View>
        <View style={[s.row, { alignItems: 'flex-start' }]}>
          {lifts.map((lift) => {
            const kg = best(p.history, lift);
            return (
              <View key={lift} style={s.fill}>
                <Text style={[s.title, { color: mint, fontVariant: ['tabular-nums'] }]}>
                  {kg ? kg.toLocaleString(deviceLocale(language), { maximumFractionDigits: 2 }) : '—'}
                </Text>
                <Text style={s.copy}>{t(lift)}</Text>
              </View>
            );
          })}
        </View>
      </View>
      {sections.map(({ title, summary, icon }, i) => (
        <View key={title} style={s.card}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(title)}
            accessibilityState={{ expanded: section === title }}
            style={[s.row, { minHeight: 44 }]}
            onPress={() => setSection(section === title ? '' : title)}
          >
            <Feather name={icon} size={20} color={mint} />
            <View style={[s.fill, { gap: 4 }]}>
              <Text style={s.name}>{t(title)}</Text>
              {section !== title && <Text style={s.copy}>{t(summary)}</Text>}
            </View>
            <Feather
              name={section === title ? 'chevron-up' : 'chevron-down'}
              size={20}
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
                  {t('Optional contacts are stored locally, unencrypted.')}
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
                  <Text style={s.copy}>{t('Try “build muscle” or browse tags.')}</Text>
                )}
                <View style={[s.wrap, { marginTop: 4 }]}>
                  {(all ? tags : p.goals).map((tag) => (
                    <Button
                      key={tag}
                      title={goals[tag]?.badge ?? tag}
                      selected={p.goals.includes(tag)}
                      style={{ minHeight: 44, paddingHorizontal: 8 }}
                      onPress={() => update({ goals: toggle(p.goals, tag) })}
                    />
                  ))}
                </View>
                <Button
                  title={all ? 'Show selected' : 'Browse tags'}
                  style={{ alignSelf: 'flex-start' }}
                  onPress={() => setAll(!all)}
                />
              </>
            ))}
        </View>
      ))}
      <View style={s.card}>
        <View style={s.row}>
          <Feather name="watch" size={20} color={mint} />
          <Text accessibilityRole="header" aria-level={2} style={s.name}>{t('Wearable data')}</Text>
        </View>
        {demoMode ? (
          <View style={[s.row, s.fieldButton, { padding: 12, columnGap: 12 }]}>
            <Text style={[s.buttonText, s.fill]}>Fitbit Air</Text>
            <Text style={[s.label, { color: mint }]}>{t('Connected · Demo')}</Text>
          </View>
        ) : <WearableAccess />}
      </View>
      <SoloWorkoutReminder manageOnly />
      <View style={s.card}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('Language')} · ${languages[language]}`}
          accessibilityState={{ expanded: languageOpen, disabled: languageBusy }}
          disabled={languageBusy}
          onPress={() => setLanguageOpen(!languageOpen)}
          style={[s.row, { minHeight: 44 }]}
        >
          <Feather name="globe" size={20} color={mint} />
          <Text style={[s.name, s.fill]}>{t('Language')}</Text>
          <Text style={[s.copy, { flexShrink: 1 }]}>{languages[language]}</Text>
          <Feather name={languageOpen ? 'chevron-up' : 'chevron-down'} size={20} color={muted} />
        </Pressable>
        {languageOpen && (
          <>
            <View accessibilityLabel={t('Language')} accessibilityRole="radiogroup" style={{ backgroundColor: inset, borderRadius: 12, padding: 4 }}>
              {Object.entries(languages).map(([code, name]) => (
                <Pressable
                  key={code}
                  accessibilityRole="radio"
                  accessibilityLabel={name}
                  aria-checked={code === language}
                  disabled={languageBusy}
                  onPress={() => void pickLanguage(code)}
                  onFocus={() => setFocusedLanguage(code)}
                  onBlur={() => setFocusedLanguage('')}
                  style={({ pressed }) => [
                    s.row,
                    { minHeight: 44, paddingHorizontal: 12, borderRadius: 8 },
                    (pressed || code === language) && { backgroundColor: tint },
                    focusedLanguage === code && { outlineColor: mint, outlineWidth: 2, outlineStyle: 'solid' },
                  ]}
                >
                  <Text style={[s.buttonText, s.fill]}>{name}</Text>
                  {code === language && <Feather accessible={false} name="check" size={18} color={mint} />}
                </Pressable>
              ))}
            </View>
            <Text style={s.copy}>{t('Changes app text and AI replies on this device.')}</Text>
          </>
        )}
      </View>
      <View style={s.card}>
        <View style={s.row}>
          <Feather name="sun" size={20} color={mint} />
          <Text accessibilityRole="header" aria-level={2} style={s.name}>{t('Appearance')}</Text>
        </View>
        <View style={[s.row, { alignItems: 'stretch' }]}>
          {appearances.map((option) => (
            <Button
              key={option}
              style={s.fill}
              title={option}
              selected={appearance === option}
              disabled={appearanceBusy}
              onPress={() => void pickAppearance(option)}
            />
          ))}
        </View>
      </View>
    </View>
  );
}
