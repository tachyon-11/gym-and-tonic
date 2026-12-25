import { useEffect, useState } from 'react';
import {
  AppState,
  Image,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  useColorScheme,
} from 'react-native';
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
import { useFonts } from 'expo-font';
import { AccountGate, type Account } from '../Account';
import { mergeCloud } from '../restore';
import { queueSession, queueWorkout } from '../workoutSync';
import { VoiceLog } from '../VoiceLog';
import { FirstVisit } from '../FirstVisit';

const tabs = [
  ['Here now', 'compass', '/partners'],
  ['Circle', 'users', '/circle'],
  ['Train', 'activity', '/'],
] as const;

export default function Layout() {
  const [loaded, failure] = useFonts({ Outfit: require('../../assets/outfit.ttf') });
  if (failure) throw failure;
  if (!loaded) return null;
  return (
    <AccountGate>
      {(account) => <App key={account?.uid ?? 'preview'} account={account} />}
    </AccountGate>
  );
}

function App({ account }: { account?: Account }) {
  const storageKey = account ? `gym-tonic.owner.v1.${account.uid}` : 'gym-tonic.profile.v1';
  const path = usePathname();
  const training = ['/', '/routines', '/progress', '/history'].includes(path);
  const [saved, setSaved] = useState(sample);
  const [p, setProfile] = useState(sample);
  const scheme = useColorScheme();
  const dark = p.appearance === 'Dark' || (p.appearance !== 'Light' && scheme !== 'light');
  const theme = dark ? darkTheme : lightTheme;
  const { s, mint, surface, line, muted, ink } = theme;
  const [status, setStatus] = useState<'loading' | 'ready' | 'saving' | 'failed'>('loading');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [syncError, setSyncError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [pendingSession, setPendingSession] = useState<SessionDraft>();
  const [updateTemplate, setUpdateTemplate] = useState(false);
  const [panel, setPanel] = useState<{
    title: Panel;
    routine: number;
    session?: Session;
    voice?: boolean;
  }>();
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
        const profile: Profile = raw
          ? JSON.parse(raw)
          : account
            ? {
                ...sample,
                name: account.name,
                goal: '',
                goals: [],
                days: [],
                time: '',
                equipment: '',
                history: [],
                friends: [],
                appearance: 'Light',
                split: 'Not set',
                experience: 'Beginner',
              }
            : sample;
        setSaved(profile);
        setProfile(profile);
        setStatus('ready');
      })
      .catch(() => {
        setStatus('failed');
        setError('Could not read local profile. Check storage and reload.');
      });
  }, [account, storageKey]);
  const [synced, setSynced] = useState(-1);
  useEffect(() => {
    const listener = AppState.addEventListener('change', (value) => {
      if (value === 'active') setRefresh((n) => n + 1);
    });
    return () => listener.remove();
  }, []);
  useEffect(() => {
    if (!account || status !== 'ready' || dirty || panel || synced === refresh) return;
    let cancelled = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    async function sync(owner: Account) {
      try {
        for (const event of saved.pendingWrites ?? []) {
          if (cancelled) return;
          await owner.append(event);
        }
        if (cancelled) return;
        const snapshot = await owner.read(saved);
        if (cancelled) return;
        const next = mergeCloud({ ...saved, pendingWrites: [] }, snapshot);
        await AsyncStorage.setItem(storageKey, JSON.stringify(next));
        if (cancelled) return;
        setSaved(next);
        setProfile(next);
        setSyncError(false);
        setSynced(refresh);
      } catch {
        if (!cancelled) {
          setSyncError(true);
          retry = setTimeout(() => setRefresh((n) => n + 1), 30000);
        }
      }
    }
    void sync(account);
    return () => {
      cancelled = true;
      clearTimeout(retry);
    };
  }, [account, dirty, status, saved, storageKey, refresh, synced, panel]);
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
  async function save(next: Profile, voiceId?: string) {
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
      if (account && pendingSession) next = queueSession(next, pendingSession.id);
      await AsyncStorage.setItem(storageKey, JSON.stringify(next));
      setSaved(next);
      setProfile(next);
      if (pendingSession) {
        const session = savedSessions(next).find(
          (item) => item.id === (account ? `android:${pendingSession.id}` : pendingSession.id),
        );
        setLastSaved(session);
        setNotice(pendingSession.kind === 'run' ? 'Run saved.' : 'Workout saved.');
        setPendingSession(undefined);
        if (session && pendingSession.summarize) void summarize(session);
      }
      if (voiceId) {
        setLastSaved(savedSessions(next).find((item) => item.id === `android:${voiceId}`));
        setNotice('Workout saved');
      }
      if (account && next.pendingWrites?.length) setRefresh((n) => n + 1);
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
  if (
    account &&
    status === 'ready' &&
    !p.setupDone &&
    !p.history.length &&
    !p.runs?.length &&
    synced === refresh
  )
    return <FirstVisit profile={p} onSave={(next) => save(next)} error={error} />;
  return (
    <ThemeContext.Provider value={theme}>
      <PreviewContext.Provider
        value={{
          p,
          saved,
          token: account?.token,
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
              <View style={[s.row, { paddingHorizontal: 20, paddingVertical: 6 }]}>
                <Image
                  source={
                    dark
                      ? require('../../assets/night_logo.png')
                      : require('../../assets/day_logo.png')
                  }
                  resizeMode="contain"
                  style={{ width: 162, height: 40 }}
                  accessibilityLabel="Gym & Tonic"
                />
                <View style={s.fill} />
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
              </View>
              {status === 'loading' ||
              status === 'failed' ||
              (account &&
                p.cloudRevision === undefined &&
                !syncError &&
                !p.setupDone &&
                !p.history.length) ? (
                <View style={[s.fill, { padding: 20 }]}>
                  <Text style={s.copy}>{status === 'failed' ? '' : 'Loading…'}</Text>
                </View>
              ) : (
                <ScrollView
                  key={path}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={[s.body, { paddingBottom: 24 }]}
                  keyboardShouldPersistTaps="handled"
                  pointerEvents={status === 'saving' ? 'none' : 'auto'}
                >
                  {training && <Text style={s.title}>Train</Text>}
                  {training && (
                    <View
                      style={[
                        s.row,
                        {
                          flexWrap: 'wrap',
                          justifyContent: 'space-between',
                          gap: 4,
                          borderBottomWidth: 1,
                          borderColor: line,
                        },
                      ]}
                    >
                      {(
                        [
                          ['Workout', '/'],
                          ['Routines', '/routines'],
                          ['Progress', '/progress'],
                          ['History', '/history'],
                        ] as const
                      ).map(([label, url]) => (
                        <Pressable
                          key={url}
                          accessibilityRole="tab"
                          aria-selected={path === url}
                          style={{
                            minHeight: 48,
                            justifyContent: 'center',
                            borderBottomWidth: 2,
                            borderColor: path === url ? ink : 'transparent',
                          }}
                          onPress={() => router.navigate(url)}
                        >
                          <Text style={[s.buttonText, { color: path === url ? ink : muted }]}>
                            {label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  )}
                  <Slot />
                  {account && path === '/profile' && (
                    <Button
                      title="Sign out"
                      disabled={dirty || status !== 'ready'}
                      onPress={() =>
                        account.signOut().catch(() => setError('Unable to finish sign-out.'))
                      }
                    />
                  )}
                </ScrollView>
              )}
              {syncError && (
                <Pressable
                  style={{ paddingHorizontal: 20, paddingVertical: 10 }}
                  onPress={() => setRefresh((n) => n + 1)}
                >
                  <Text style={s.copy}>Sync paused · Tap to retry</Text>
                </Pressable>
              )}
              {!!error && (
                <Text accessibilityRole="alert" style={[s.error, { padding: 10 }]}>
                  {error}
                </Text>
              )}
              {!dirty &&
                !panel &&
                status === 'ready' &&
                (p.setupDone ||
                  p.history.length > 0 ||
                  p.cloudRevision !== undefined ||
                  syncError ||
                  !account) && (
                  <View
                    style={{ alignItems: 'flex-end', paddingHorizontal: 20, paddingVertical: 8 }}
                  >
                    {account ? (
                      <VoiceLog
                        disabled={false}
                        onSave={(sets, id) => {
                          try {
                            void save(
                              queueWorkout(p, id, sets, Date.now(), { name: 'Workout' }),
                              id,
                            );
                          } catch {
                            setError('Check the set details before saving.');
                          }
                        }}
                      />
                    ) : (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Voice log"
                        onPress={() => setPanel({ title: 'Log session', routine: 0, voice: true })}
                        style={{
                          backgroundColor: '#C0FA42',
                          width: 56,
                          height: 56,
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderRadius: 28,
                        }}
                      >
                        <Feather name="mic" size={24} color="#151914" />
                      </Pressable>
                    )}
                  </View>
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
                    const selected = path === url || (url === '/' && training);
                    const color = selected ? ink : muted;
                    return (
                      <Pressable
                        key={title}
                        accessibilityRole="tab"
                        accessibilityLabel={title}
                        aria-selected={selected}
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
            </View>
            {panel && <Sheet key={panel.title} {...panel} close={() => setPanel(undefined)} />}
          </View>
        </SafeAreaView>
      </PreviewContext.Provider>
    </ThemeContext.Provider>
  );
}
