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
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { Slot, router, usePathname } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { sample, type Profile } from '../session';
import { PreviewContext, routinesFor, type Panel, type SessionDraft } from '../preview';
import { Sheet } from '../Sheet';
import { recapKey, savedSessions, shortSummary, summaryInput, type Session } from '../history';
import { useTonicRequest } from '../Tonic';
import { LanguageProvider, useLanguage } from '../Language';
import { Button, ThemeContext, darkTheme, lightTheme } from '../ui';
import { workoutTemplate } from '../sets';
import { useFonts } from 'expo-font';
import { AccountGate, type Account } from '../Account';
import { mergeCloud } from '../restore';
import { queueSession, queueWorkout } from '../workoutSync';
import { VoiceLog } from '../VoiceLog';
import { FirstVisit } from '../FirstVisit';
import { NearbyVenuePrompt } from '../NearbyVenuePrompt';

const tabs = [
  ['Home', 'home', '/'],
  ['Routines', 'layers', '/routines'],
  ['Progress', 'bar-chart-2', '/progress'],
  ['Circle', 'users', '/circle'],
] as const;

export default function Layout() {
  const [loaded, failure] = useFonts({ Outfit: require('../../assets/outfit.ttf') });
  if (failure) throw failure;
  if (!loaded) return null;
  return (
    <LanguageProvider>
      <AccountGate>
        {(account) => <App key={account?.uid ?? 'preview'} account={account} />}
      </AccountGate>
    </LanguageProvider>
  );
}

function App({ account }: { account?: Account }) {
  const { t } = useLanguage();
  const tonicRequest = useTonicRequest();
  const { width } = useWindowDimensions();
  const storageKey = account ? `gym-tonic.owner.v1.${account.uid}` : 'gym-tonic.profile.v1';
  const path = usePathname();
  const [saved, setSaved] = useState(sample);
  const [p, setProfile] = useState(sample);
  const scheme = useColorScheme();
  const dark = p.appearance === 'Dark' || (p.appearance !== 'Light' && scheme !== 'light');
  const theme = dark ? darkTheme : lightTheme;
  const { s, mint, surface, line, muted, tint } = theme;
  const [status, setStatus] = useState<'loading' | 'ready' | 'saving' | 'failed'>('loading');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [syncError, setSyncError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [pendingSession, setPendingSession] = useState<SessionDraft>();
  const [demoFriends, setDemoFriends] = useState<string[]>([]);
  const [panel, setPanel] = useState<{
    title: Panel;
    routine: number;
    session?: Session;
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
      const input = summaryInput(session, saved.history);
      const { reply } = await tonicRequest('summary', JSON.stringify(input));
      const text = shortSummary(reply, input.oneLine);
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
    if (sessionDraft) setPendingSession(sessionDraft);
    setProfile((current) => ({ ...current, ...patch }));
  }
  function finishWorkout(entries: Profile['history'], id: string, recap: boolean, routine?: string) {
    const next = { ...p, history: [...p.history, ...entries] };
    if (routine) next.templates = { ...p.templates, [routine]: workoutTemplate(entries) };
    return save(next, undefined, { kind: 'workout', id, summarize: recap });
  }
  async function saveRoutine(name: string, plan: ReturnType<typeof workoutTemplate>) {
    if (dirty) {
      setError('Save or discard your other changes before creating a routine.');
      return false;
    }
    if (routinesFor(p).some((routine) => routine.name.toLowerCase() === name.toLowerCase())) {
      setError('A routine with that name already exists. Choose another name.');
      return false;
    }
    return save({ ...p, templates: { ...p.templates, [name]: plan } });
  }
  async function save(next: Profile, voiceId?: string, draft = pendingSession) {
    const validationError =
      !next.name.trim() || !next.split.trim()
        ? 'Enter your name and training split.'
        : next.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next.email)
          ? 'Check your email address.'
          : next.phone && !/^\+?[\d ()-]+$/.test(next.phone)
            ? 'Check your phone number.'
            : '';
    if (validationError) {
      setError(validationError);
      return false;
    }
    setStatus('saving');
    setError('');
    setNotice('');
    try {
      if (account && draft) next = queueSession(next, draft.id);
      await AsyncStorage.setItem(storageKey, JSON.stringify(next));
      setSaved(next);
      setProfile(next);
      if (draft) {
        const session = savedSessions(next).find(
          (item) => item.id === (account ? `android:${draft.id}` : draft.id),
        );
        setLastSaved(session);
        setNotice(draft.kind === 'run' ? 'Run saved.' : 'Workout saved.');
        setPendingSession(undefined);
        if (session && draft.summarize) void summarize(session);
        if (session && draft.kind === 'workout') showSession(session);
      }
      if (voiceId) {
        setLastSaved(savedSessions(next).find((item) => item.id === `android:${voiceId}`));
        setNotice('Workout saved');
      }
      if (account && next.pendingWrites?.length) setRefresh((n) => n + 1);
      return true;
    } catch {
      setError('Could not save. Check available storage and try again.');
      return false;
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
    (status === 'ready' || status === 'saving') &&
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
          demoFriends,
          setDemoFriend: (id, added) => setDemoFriends((ids) =>
            added ? [...new Set([...ids, id])] : ids.filter((item) => item !== id),
          ),
          showSession,
          summaries,
          summarize,
          finishWorkout,
          saveRoutine,
          saving: status === 'saving',
          saveError: error,
          update,
          open,
        }}
      >
        <SafeAreaView style={s.base}>
          <StatusBar style={dark ? 'light' : 'dark'} />
          <View
            style={[s.frame, Platform.OS === 'web' && width > 600 && { maxHeight: 875, borderRadius: 24 }]}
          >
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
                  accessibilityLabel={t('Profile')}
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
                  <Text style={s.copy}>{status === 'failed' ? '' : t('Loading…')}</Text>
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
                  <Text style={s.copy}>{t('Sync paused · Tap to retry')}</Text>
                </Pressable>
              )}
              {!!error && (
                <Text accessibilityRole="alert" style={[s.error, { padding: 10 }]}>
                  {t(error)}
                </Text>
              )}
              {account &&
                !dirty &&
                !panel &&
                status === 'ready' &&
                (p.setupDone ||
                  p.history.length > 0 ||
                  p.cloudRevision !== undefined ||
                  syncError) && (
                  <View
                    style={{ alignItems: 'flex-end', paddingHorizontal: 20, paddingVertical: 8 }}
                  >
                    <VoiceLog
                      disabled={false}
                      onSave={async (sets, id) => {
                        try {
                          return save(queueWorkout(p, id, sets, Date.now(), { name: 'Workout' }), id);
                        } catch {
                          setError('Check the set details before saving.');
                          return false;
                        }
                      }}
                    />
                  </View>
                )}
              <View aria-live="polite">
                {!!notice && lastSaved && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('View session')}
                    onPress={() => showSession(lastSaved)}
                    style={[s.row, { padding: 12, minHeight: 48 }]}
                  >
                    <Text style={[s.copy, s.fill]}>{t(notice)}</Text>
                    <Text style={[s.buttonText, { color: mint }]}>{t('View session')}</Text>
                  </Pressable>
                )}
              </View>
              {dirty ? (
                <View style={{ padding: 12, gap: 8 }}>
                  {pendingSession && <Text style={s.copy}>{t('Run not saved yet.')}</Text>}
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
                            : pendingSession
                              ? 'Save run'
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
                      paddingVertical: 8,
                      borderTopWidth: 1,
                      borderColor: line,
                    },
                  ]}
                >
                  {tabs.map(([title, icon, url]) => {
                    const selected =
                      path === url ||
                      (path === '/partners' && url === '/circle') ||
                      (path === '/history' && url === '/routines');
                    const color = selected ? mint : muted;
                    return (
                      <Pressable
                        key={title}
                        accessibilityRole="tab"
                        accessibilityLabel={t(title)}
                        aria-selected={selected}
                        style={({ pressed }) => [
                          s.fill,
                          { alignItems: 'center', gap: 4, minHeight: 48 },
                          pressed && { opacity: 0.72 },
                        ]}
                        onPress={() => router.navigate(url)}
                      >
                        <View style={{
                          width: 44, height: 28, borderRadius: 12,
                          alignItems: 'center', justifyContent: 'center',
                          backgroundColor: selected ? tint : undefined,
                        }}>
                          <Feather name={icon} size={20} color={color} />
                        </View>
                        <Text style={{ fontSize: 12, lineHeight: 18, color, textAlign: 'center', fontWeight: selected ? '700' : '600' }}>{t(title)}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
              {path === '/' && !pendingSession && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('Ask coach')}
                  onPress={() => open('Ask coach')}
                  style={({ pressed }) => [
                    s.row,
                    {
                      position: 'absolute',
                      right: 16,
                      bottom: (notice ? 130 : 82) + (account ? 72 : 0),
                      backgroundColor: pressed ? tint : surface,
                      borderColor: mint,
                      borderWidth: 1,
                      minHeight: 44,
                      paddingHorizontal: 16,
                      borderRadius: 24,
                    },
                  ]}
                >
                  <Feather name="message-circle" size={18} color={mint} />
                  <Text style={[s.buttonText, { color: mint }]}>{t('Ask coach')}</Text>
                </Pressable>
              )}
            </View>
            <NearbyVenuePrompt
              eligible={!panel && !pendingSession && status === 'ready' && tabs.some(([, , tab]) => tab === path)}
              storageKey={`${storageKey}.nearby-dismissed`}
            />
            {panel && <Sheet key={panel.title} {...panel} close={() => setPanel(undefined)} />}
          </View>
        </SafeAreaView>
      </PreviewContext.Provider>
    </ThemeContext.Provider>
  );
}
