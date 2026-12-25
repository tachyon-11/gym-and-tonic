import { useEffect, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, Text, View, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { Slot, router, usePathname } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { sample, type Profile } from '../session';
import { PreviewContext, type Panel, type SessionDraft } from '../preview';
import { Sheet } from '../Sheet';
import { recapKey, savedSessions, shortSummary, summaryInput, type Session } from '../history';
import { tonicRequest } from '../Tonic';
import { Button, Choices, ThemeContext, darkTheme, lightTheme } from '../ui';
import { workoutTemplate } from '../sets';

const storageKey = 'gym-tonic.profile.v1';
const tabs = [
  ['Home', 'home', '/'],
  ['Routines', 'layers', '/routines'],
  ['Progress', 'bar-chart-2', '/progress'],
  ['Partners', 'users', '/partners'],
] as const;

export default function Layout() {
  const path = usePathname();
  const [saved, setSaved] = useState(sample);
  const [p, setProfile] = useState(sample);
  const scheme = useColorScheme();
  const dark = p.appearance === 'Dark' || (p.appearance !== 'Light' && scheme !== 'light');
  const theme = dark ? darkTheme : lightTheme;
  const { s, mint, surface, line, muted, ink, onMint } = theme;
  const [status, setStatus] = useState<'loading' | 'ready' | 'saving' | 'failed'>('loading');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pendingSession, setPendingSession] = useState<SessionDraft>();
  const [updateTemplate, setUpdateTemplate] = useState(false);
  const [panel, setPanel] = useState<{ title: Panel; routine: number; session?: Session }>();
  const [summaries, setSummaries] = useState<Record<string, { text?: string; error?: string }>>({});
  const [lastSaved, setLastSaved] = useState<Session>();
  function showSession(session: Session) {
    setPanel({ title: 'Session details', routine: 0, session });
  }
  async function summarize(session: Session) {
    const key = recapKey(session);
    setSummaries((current) => ({ ...current, [key]: {} }));
    try {
      const { reply } = await tonicRequest('summary', JSON.stringify(summaryInput(session)));
      const text = shortSummary(reply);
      await AsyncStorage.setItem(key, text);
      setSummaries((current) => ({ ...current, [key]: { text } }));
    } catch {
      setSummaries((current) => ({
        ...current,
        [key]: { error: 'Could not generate or save the recap. Your session is saved.' },
      }));
    }
  }
  const dirty = saved !== p;
  useEffect(() => {
    AsyncStorage.getItem(storageKey)
      .then((raw) => {
        const profile: Profile = raw ? JSON.parse(raw) : sample;
        setSaved(profile);
        setProfile(profile);
        setStatus('ready');
      })
      .catch(() => {
        setStatus('failed');
        setError('Could not read local profile. Check storage and reload.');
      });
  }, []);
  function update(patch: Partial<Profile>, sessionDraft?: SessionDraft) {
    if (pendingSession && (patch.history || patch.runs)) {
      setError('Save or discard the session before changing your history.');
      return;
    }
    setError('');
    setNotice('');
    if (sessionDraft) {
      setPendingSession(sessionDraft);
      setUpdateTemplate(false);
    }
    setProfile((current) => ({ ...current, ...patch }));
  }
  async function save(next: Profile) {
    if (!next.name.trim() || !next.split.trim())
      return setError('Enter your name and training split.');
    if (next.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next.email))
      return setError('Check your email address.');
    if (next.phone && !/^\+?[\d ()-]+$/.test(next.phone))
      return setError('Check your phone number.');
    setStatus('saving');
    setError('');
    setNotice('');
    if (updateTemplate && pendingSession?.kind === 'workout' && pendingSession.routine) {
      const entries = next.history.filter((entry) => entry.sessionId === pendingSession.id);
      next = {
        ...next,
        templates: { ...next.templates, [pendingSession.routine]: workoutTemplate(entries) },
      };
    }
    try {
      await AsyncStorage.setItem(storageKey, JSON.stringify(next));
      setSaved(next);
      setProfile(next);
      if (pendingSession) {
        const session = savedSessions(next).find((item) => item.id === pendingSession.id);
        setLastSaved(session);
        setNotice(pendingSession.kind === 'run' ? 'Run saved.' : 'Workout saved.');
        setPendingSession(undefined);
        if (session && pendingSession.summarize) void summarize(session);
      }
    } catch {
      setError('Could not save. Check available storage and try again.');
    } finally {
      setStatus('ready');
    }
  }
  function open(title: Panel, routine = 0) {
    if (
      pendingSession &&
      (title === 'Workout' || title === 'Start workout' || title === 'Log session')
    ) {
      setError('Save or discard the current session before starting another.');
      return;
    }
    setPanel({ title, routine });
  }
  return (
    <ThemeContext.Provider value={theme}>
      <PreviewContext.Provider
        value={{
          p,
          saved,
          showSession,
          summaries,
          summarize,
          update,
          open,
          connect: (name) => {
            if (pendingSession) {
              setError('Save or discard the current session before adding a partner.');
              return;
            }
            void save({ ...p, friends: [...p.friends, name] });
          },
        }}
      >
        <SafeAreaView style={s.base}>
          <StatusBar style={dark ? 'light' : 'dark'} />
          <View style={[s.frame, Platform.OS === 'web' && { maxHeight: 875, borderRadius: 24 }]}>
            <View
              style={s.fill}
              accessibilityElementsHidden={!!panel}
              importantForAccessibility={panel ? 'no-hide-descendants' : 'auto'}
              pointerEvents={panel ? 'none' : 'auto'}
            >
              <View style={[s.row, { paddingHorizontal: 18, paddingVertical: 8 }]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Profile"
                  style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
                  onPress={() => router.navigate('/profile')}
                >
                  {p.photo ? (
                    <Image
                      source={{ uri: p.photo }}
                      style={[s.avatar, { width: 42, height: 42 }]}
                    />
                  ) : (
                    <View style={[s.avatar, { width: 42, height: 42, borderWidth: 1 }]}>
                      <Text style={[s.name, { color: mint }]}>{p.name[0]?.toUpperCase()}</Text>
                    </View>
                  )}
                </Pressable>
                <View style={[s.fill, { alignItems: 'center', gap: 3 }]}>
                  <Text style={{ color: ink, fontWeight: '900', letterSpacing: 2, fontSize: 16 }}>
                    GYM & TONIC
                  </Text>
                  <Text style={[s.label, { fontSize: 9 }]}>LOCAL PREVIEW</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Inbox"
                  style={{ padding: 11 }}
                  onPress={() => open('Inbox')}
                >
                  <Feather name="bell" size={22} color={ink} />
                  <View
                    style={{
                      position: 'absolute',
                      right: 10,
                      top: 9,
                      width: 8,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: mint,
                    }}
                  />
                </Pressable>
              </View>
              {status === 'loading' || status === 'failed' ? (
                <View style={s.fill}>
                  <Text style={s.copy}>{status === 'loading' ? 'Loading profile…' : ''}</Text>
                </View>
              ) : (
                <ScrollView
                  key={path}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={[s.body, { paddingBottom: path === '/' ? 78 : 24 }]}
                  keyboardShouldPersistTaps="handled"
                  pointerEvents={status === 'saving' ? 'none' : 'auto'}
                >
                  <Slot />
                </ScrollView>
              )}
              {!!error && (
                <Text accessibilityRole="alert" style={[s.error, { padding: 10 }]}>
                  {error}
                </Text>
              )}
              <View aria-live="polite">
                {!!notice && lastSaved && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="View session"
                    onPress={() => showSession(lastSaved)}
                    style={[s.row, { padding: 12, minHeight: 48 }]}
                  >
                    <Text style={[s.copy, s.fill]}>{notice}</Text>
                    <Text style={[s.buttonText, { color: mint }]}>View session</Text>
                  </Pressable>
                )}
              </View>
              {dirty ? (
                <View style={{ padding: 12, gap: 8 }}>
                  {pendingSession && (
                    <Text style={s.copy}>
                      {pendingSession.kind === 'run'
                        ? 'Run not saved yet.'
                        : `Workout not saved yet · ${pendingSession.sets} ${pendingSession.sets === 1 ? 'set' : 'sets'}.`}
                    </Text>
                  )}
                  {pendingSession?.kind === 'workout' && pendingSession.routine && (
                    <View pointerEvents={status === 'saving' ? 'none' : 'auto'}>
                      <Choices
                        items={['Save values only', 'Update template']}
                        selected={[updateTemplate ? 'Update template' : 'Save values only']}
                        pick={(value) => setUpdateTemplate(value === 'Update template')}
                      />
                      {updateTemplate && (
                        <Text style={s.copy}>
                          Replace {pendingSession.routine} with just the exercises and sets you
                          logged.
                        </Text>
                      )}
                    </View>
                  )}
                  <View style={s.row}>
                    <Button
                      disabled={status === 'saving'}
                      title="Discard"
                      onPress={() => {
                        setProfile(saved);
                        setPendingSession(undefined);
                        setError('');
                      }}
                    />
                    <View style={s.fill}>
                      <Button
                        disabled={status === 'saving'}
                        active
                        title={
                          status === 'saving'
                            ? 'Saving…'
                            : pendingSession?.kind === 'run'
                              ? 'Save run'
                              : pendingSession
                                ? 'Save workout'
                                : path === '/profile'
                                  ? 'Save profile'
                                  : 'Save changes'
                        }
                        onPress={() => save(p)}
                      />
                    </View>
                  </View>
                </View>
              ) : (
                <View
                  accessibilityRole="tablist"
                  style={[
                    s.row,
                    {
                      backgroundColor: surface,
                      paddingVertical: 10,
                      borderTopWidth: 1,
                      borderColor: line,
                    },
                  ]}
                >
                  {tabs.map(([title, icon, url]) => {
                    const color = path === url ? mint : muted;
                    return (
                      <Pressable
                        key={title}
                        accessibilityRole="tab"
                        accessibilityLabel={title}
                        aria-selected={path === url}
                        style={[s.fill, { alignItems: 'center', gap: 5, paddingVertical: 3 }]}
                        onPress={() => router.navigate(url)}
                      >
                        <Feather name={icon} size={21} color={color} />
                        <Text style={{ fontSize: 12, color, fontWeight: '600' }}>{title}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
              {path === '/' && !pendingSession && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Ask coach"
                  onPress={() => open('Ask coach')}
                  style={[
                    s.row,
                    {
                      position: 'absolute',
                      right: 16,
                      bottom: notice ? 130 : 82,
                      backgroundColor: mint,
                      paddingHorizontal: 17,
                      paddingVertical: 13,
                      borderRadius: 28,
                    },
                  ]}
                >
                  <Feather name="message-circle" size={18} color={onMint} />
                  <Text style={{ fontWeight: '800', color: onMint }}>Ask coach</Text>
                </Pressable>
              )}
            </View>
            {panel && <Sheet key={panel.title} {...panel} close={() => setPanel(undefined)} />}
          </View>
        </SafeAreaView>
      </PreviewContext.Provider>
    </ThemeContext.Provider>
  );
}
