import { useEffect, useRef, useState, type RefObject } from 'react';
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
import { Miniature, Wordmark } from '../Brand';
import { Feather } from '@expo/vector-icons';
import { demoProfile, recordingDemo } from '../demoProfile';
import { demoShortSleep, demoWearable } from '../demoWearable';
import { readShortSleep } from '../readShortSleep';
import type { LighterPlan } from '../lighterWorkout';
import { circleMobile } from '../circleLocation';
import { StatusBar } from 'expo-status-bar';
import { Slot, router, usePathname } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { appearances, sample, type Profile } from '../session';
import type { WorkoutInvite } from '../workoutInvite';
import { PreviewContext, routinesFor, type Panel, type SessionDraft } from '../preview';
import { Sheet } from '../Sheet';
import { comebackGap, recapKey, savedSessions, shortSummary, summaryInput, type Session } from '../history';
import { useTonicRequest } from '../Tonic';
import { LanguageProvider, useLanguage } from '../Language';
import { Button, ThemeContext, darkTheme, lightTheme } from '../ui';
import { workoutTemplate } from '../sets';
import { AccountGate, type Account } from '../Account';
import { mergeCloud } from '../restore';
import { queueSession, queueWorkout } from '../workoutSync';
import { VoiceLog } from '../VoiceLog';
import { FirstVisit } from '../FirstVisit';
import { NearbyVenuePrompt } from '../NearbyVenuePrompt';
import '../runLocation';

const tabs = [
  ['Around', '/'],
  ['Circle', '/circle'],
  [
    'Train',
    '/train',
    require('../../assets/brand/train-outline.png'),
    require('../../assets/brand/train-active.png'),
  ],
  [
    'Progress',
    '/progress',
    require('../../assets/brand/progress-outline.png'),
    require('../../assets/brand/progress-active.png'),
  ],
] as const;
const training = [
  ['Overview', '/train'],
  ['Routines', '/routines'],
  ['History', '/history'],
] as const;

export default function Layout() {
  return (
    <LanguageProvider>
      <AccountGate>
        {(account) => <AccountSession key={account?.uid ?? 'preview'} account={account} />}
      </AccountGate>
    </LanguageProvider>
  );
}

function AccountSession({ account }: { account?: Account }) {
  const [demoMode, setDemoMode] = useState(recordingDemo);
  const lastSleepCheckIn = useRef('');
  const { language } = useLanguage();
  // Remount all drafts, partners and pending sync state at the mode boundary.
  const app = (
    <App
      key={demoMode ? 'demo' : 'personal'}
      account={demoMode ? undefined : account}
      signedIn={!!account}
      demoMode={demoMode}
      lastSleepCheckIn={lastSleepCheckIn}
      toggleDemo={() => setDemoMode(!demoMode)}
    />
  );
  return demoMode ? <LanguageProvider temporary={language}>{app}</LanguageProvider> : app;
}

function App({
  account,
  signedIn,
  demoMode,
  lastSleepCheckIn,
  toggleDemo,
}: {
  account?: Account;
  signedIn: boolean;
  demoMode: boolean;
  lastSleepCheckIn: RefObject<string>;
  toggleDemo: () => void;
}) {
  const { t } = useLanguage();
  const tonicRequest = useTonicRequest();
  const { width } = useWindowDimensions();
  const storageKey = account ? `gym-tonic.owner.v1.${account.uid}` : 'gym-tonic.profile.v1';
  const appearanceKey = `${storageKey}.appearance`;
  const sleepCheckInKey = `${storageKey}.sleep-check-in`;
  const sleepShownKey = `${sleepCheckInKey}.shown`;
  const comebackShownKey = `${storageKey}.comeback.shown`;
  const lastPersonalSleepCheckIn = useRef('');
  const lastComeback = useRef('');
  const path = usePathname();
  const inTrain = training.some(([, url]) => path === url);
  const currentTab = inTrain || path === '/run-helper' ? '/train' : path === '/partners' ? '/' : path;
  const title = path === '/profile' ? 'Profile' : tabs.find(([, url]) => url === currentTab)?.[0];
  const [saved, setSaved] = useState<Profile>(() =>
    demoMode ? demoProfile() : { ...sample, name: account?.name || 'Member', history: [] },
  );
  const [p, setProfile] = useState(saved);
  const [previousWorkoutProfile, setPreviousWorkoutProfile] = useState<Profile>();
  const [demoSlots, setDemoSlots] = useState<number[]>(() => demoMode ? [5 * 1440 + 420] : []);
  const [appearancePreference, setAppearancePreference] = useState<Profile['appearance']>();
  const appearance = appearancePreference ?? p.appearance ?? 'System';
  const scheme = useColorScheme();
  const dark = appearance === 'Dark' || (appearance === 'System' && scheme !== 'light');
  const theme = dark ? darkTheme : lightTheme;
  const { s, mint, surface, line, muted, tint } = theme;
  const [status, setStatus] = useState<'loading' | 'ready' | 'saving' | 'failed'>(
    demoMode ? 'ready' : 'loading',
  );
  const [error, setError] = useState('');
  const [saveNotice, setSaveNotice] = useState<{ message: string; session: Session }>();
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [syncError, setSyncError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [pendingSession, setPendingSession] = useState<SessionDraft>();
  const [demoFriends, setDemoFriends] = useState<string[]>(() => demoMode && !recordingDemo ? ['kabir', 'tara'] : []);
  const [demoInvites, setDemoInvites] = useState<Record<string, WorkoutInvite | null>>((): Record<string, WorkoutInvite | null> => demoMode && !recordingDemo ? {
    tara: { id: 'demo-tara', from: 'tara', at: Date.now() + 2 * 86400_000, routine: 'Upper push', accepted: false },
  } : {});
  const [blocked, setBlocked] = useState<string[]>([]);
  const [panel, setPanel] = useState<{
    title: Panel;
    routine: number;
    session?: Session;
    lighterPlan?: LighterPlan;
    comebackGap?: string;
    onRoutineCreated?: (name: string) => void;
  }>();
  const [summaries, setSummaries] = useState<Record<string, { text?: string; error?: string }>>({});
  useEffect(() => {
    if (!previousWorkoutProfile || panel) return;
    const timer = setTimeout(() => setPreviousWorkoutProfile(undefined), 15000);
    return () => clearTimeout(timer);
  }, [previousWorkoutProfile, panel]);
  useEffect(() => {
    if (!saveNotice) return;
    const timer = setTimeout(() => setSaveNotice(undefined), 6000);
    return () => clearTimeout(timer);
  }, [saveNotice]);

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
      if (!demoMode) await AsyncStorage.setItem(key, text);
      setSummaries((current) => ({ ...current, [key]: { text } }));
    } catch {
      setSummaries((current) => ({
        ...current,
        [key]: { error: 'Could not generate or save the recap. Your session is saved.' },
      }));
    }
  }
  const dirty = saved !== p;
  const checkInEligible = status === 'ready' && !dirty && !panel && !pendingSession && !voiceBusy;
  const personalCheckInEligible = checkInEligible && (path === '/' || path === '/train') &&
    (!account || p.setupDone || !!p.history.length);
  useEffect(() => {
    if (!checkInEligible || !demoMode || recordingDemo) return;
    function showCheckIn() {
      const now = new Date();
      if (lastSleepCheckIn.current === now.toDateString() || !demoShortSleep(demoWearable(now).sleep, now)) return;
      lastSleepCheckIn.current = now.toDateString();
      setPanel({ title: 'Sleep check-in', routine: 0 });
    }
    if (AppState.currentState === 'active' || AppState.currentState == null) showCheckIn();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') showCheckIn();
    });
    return () => subscription.remove();
  }, [checkInEligible, demoMode, lastSleepCheckIn]);
  useEffect(() => {
    if (!personalCheckInEligible || demoMode || Platform.OS !== 'android') return;
    let pending: AbortController | undefined;
    async function checkSleep() {
      const now = new Date();
      const day = now.toDateString();
      if (pending || lastPersonalSleepCheckIn.current === day) return;
      const controller = new AbortController();
      pending = controller;
      const { signal } = controller;
      try {
        const entries = new Map(await AsyncStorage.multiGet([sleepCheckInKey, sleepShownKey]));
        const enabled = entries.get(sleepCheckInKey);
        if (signal.aborted || enabled !== 'on' || entries.get(sleepShownKey) === day) return;
        if (!(await readShortSleep(now, signal)) || signal.aborted || new Date().toDateString() !== day) return;
        setPanel((current) => current ?? { title: 'Sleep check-in', routine: 0 });
      } catch {
        if (!signal.aborted) console.warn('Could not check sleep through Health Connect.');
      } finally {
        if (pending === controller) pending = undefined;
      }
    }
    if (AppState.currentState === 'active') void checkSleep();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void checkSleep();
      else {
        pending?.abort();
        pending = undefined;
      }
    });
    const retry = setInterval(() => {
      if (AppState.currentState === 'active') void checkSleep();
    }, 30 * 60_000);
    return () => {
      pending?.abort();
      subscription.remove();
      clearInterval(retry);
    };
  }, [personalCheckInEligible, demoMode, sleepCheckInKey, sleepShownKey]);
  useEffect(() => {
    if (demoMode || panel?.title !== 'Sleep check-in') return;
    const day = new Date().toDateString();
    lastPersonalSleepCheckIn.current = day;
    void AsyncStorage.setItem(sleepShownKey, day).catch(() => {
      console.warn('Could not save the sleep check-in reminder state.');
    });
  }, [demoMode, panel?.title, sleepShownKey]);
  useEffect(() => {
    if (demoMode) return;
    Promise.all([AsyncStorage.getItem(storageKey), AsyncStorage.getItem(appearanceKey)])
      .then(([raw, storedAppearance]) => {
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
            : {
                ...sample,
                name: 'Member',
                history: [],
                goal: '',
                goals: [],
                days: [],
                time: '',
                equipment: '',
                split: 'Not set',
              };
        // Old browser previews stored seeded records alongside user-created lifts.
        if (!account) profile.history = profile.history.filter((entry) => entry.date !== 'Demo');
        const preference = appearances.find((item) => item === storedAppearance);
        if (storedAppearance !== null && !preference) setError('Could not read the appearance setting. Choose it again in Profile.');
        setAppearancePreference(preference);
        setSaved(profile);
        setProfile(profile);
        setStatus('ready');
      })
      .catch(() => {
        setStatus('failed');
        setError('Could not read local profile. Check storage and reload.');
      });
  }, [account, storageKey, appearanceKey, demoMode]);
  async function selectAppearance(next: NonNullable<Profile['appearance']>) {
    if (!demoMode) await AsyncStorage.setItem(appearanceKey, next);
    setAppearancePreference(next);
  }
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
  const comebackEligible = checkInEligible && !demoMode && path === '/train' && (!account || synced === refresh);
  useEffect(() => {
    if (!comebackEligible || (AppState.currentState && AppState.currentState !== 'active')) return;
    const gap = comebackGap(saved, new Date());
    if (!gap || lastComeback.current === gap) return;
    let active = true;
    void AsyncStorage.getItem(comebackShownKey).then((shown) => {
      if (active && shown !== gap) {
        setPanel((current) => current ?? { title: 'Get back into training', routine: 0, comebackGap: gap });
      }
    }).catch((cause) => {
      console.warn('Could not read the comeback popup state.', cause);
    });
    return () => { active = false; };
  }, [comebackEligible, comebackShownKey, refresh, saved]);
  const shownComebackGap = panel?.comebackGap;
  useEffect(() => {
    if (!shownComebackGap) return;
    lastComeback.current = shownComebackGap;
    void AsyncStorage.setItem(comebackShownKey, shownComebackGap).catch((cause) => {
      console.warn('Could not save the comeback popup state.', cause);
    });
  }, [comebackShownKey, shownComebackGap]);
  function update(patch: Partial<Profile>, sessionDraft?: SessionDraft) {
    if (pendingSession && (patch.history || patch.runs)) {
      setError('Save or discard the session before changing your history.');
      return;
    }
    setError('');
    setSaveNotice(undefined);
    if (sessionDraft) setPendingSession(sessionDraft);
    setProfile((current) => ({ ...current, ...patch }));
  }
  function finishWorkout(
    entries: Profile['history'],
    id: string,
    recap: boolean,
    routine?: string,
  ) {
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
    setSaveNotice(undefined);
    try {
      if (account && draft) next = queueSession(next, draft.id);
      if (!demoMode) await AsyncStorage.setItem(storageKey, JSON.stringify(next));
      setPreviousWorkoutProfile(voiceId || draft?.kind === 'workout' ? saved : undefined);
      setSaved(next);
      setProfile(next);
      if (draft) {
        const session = savedSessions(next).find(
          (item) => item.id === (account ? `android:${draft.id}` : draft.id),
        );
        setPendingSession(undefined);
        if (session && draft.summarize) void summarize(session);
        if (session && draft.kind === 'workout') showSession(session);
        if (session && draft.kind === 'run') setSaveNotice({ message: 'Run saved.', session });
      }
      if (voiceId) {
        const session = savedSessions(next).find((item) => item.id === `android:${voiceId}`);
        if (session) showSession(session);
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
  function open(title: Panel, routine = 0, onRoutineCreated?: (name: string) => void) {
    if (
      pendingSession &&
      (title === 'Workout' || title === 'Start workout' || title === 'Log session')
    ) {
      setError('Save or discard the current session before starting another.');
      return;
    }
    setPanel({ title, routine, onRoutineCreated });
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
  const showQuickActions =
    !dirty && !panel && status === 'ready' &&
    (!account || p.setupDone || p.history.length > 0 || p.cloudRevision !== undefined || syncError);
  return (
    <ThemeContext.Provider value={theme}>
      <PreviewContext.Provider
        value={{
          p,
          saved,
          appearance,
          selectAppearance,
          token: account?.token,
          accountId: account?.uid,
          demoMode,
          demoSlots,
          setDemoSlots,
          previousWorkoutProfile,
          sleepCheckInKey,
          stepCreditKey: `${storageKey}.step-credit`,
          demoFriends,
          demoInvites,
          setDemoInvite: (id, invite) => setDemoInvites((current) => ({ ...current, [id]: invite })),
          blocked,
          hideBlocked: (id) => setBlocked((ids) => [...ids, id]),
          setDemoFriend: (id, added) => {
            if (!added) setDemoInvites((current) => ({ ...current, [id]: null }));
            setDemoFriends((ids) =>
              added ? [...new Set([...ids, id])]               : ids.filter((item) => item !== id),
            );
          },
          panelOpen: !!panel,
          showSession,
          summaries,
          summarize,
          finishWorkout,
          saveRoutine,
          saving: status === 'saving',
          saveError: error,
          showTrainActions: showQuickActions && !voiceBusy,
          update,
          open,
        }}
      >
        <SafeAreaView style={s.base}>
          <StatusBar style={dark ? 'light' : 'dark'} />
          <View
            style={[
              s.frame,
              Platform.OS === 'web' && width > 600 && { maxHeight: 875, borderRadius: 24 },
            ]}
          >
            <View
              style={s.fill}
              accessibilityElementsHidden={!!panel}
              importantForAccessibility={panel ? 'no-hide-descendants' : 'auto'}
              pointerEvents={panel ? 'none' : 'auto'}
            >
              <View style={[s.row, { minHeight: 60, paddingHorizontal: 20, paddingVertical: 6 }]}>
                {title === 'Around' ? (
                  <View style={s.fill}>
                    <Wordmark />
                  </View>
                ) : (
                  <Text accessibilityRole="header" style={[s.title, s.fill]}>
                    {title && t(title)}
                  </Text>
                )}
                {title === 'Around' && !recordingDemo && (
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityLabel={t('Demo mode')}
                    aria-checked={demoMode}
                    aria-disabled={dirty || voiceBusy || status !== 'ready'}
                    disabled={dirty || voiceBusy || status !== 'ready'}
                    onPress={toggleDemo}
                    style={[s.row, { minHeight: 48, gap: 6, maxWidth: '44%' }]}
                  >
                    <Feather
                      name={demoMode ? 'check-square' : 'square'}
                      size={17}
                      color={mint}
                      style={{ flexShrink: 0 }}
                    />
                    <Text style={[s.copy, { flexShrink: 1, minWidth: 0, color: mint }]}>
                      {t('Demo mode')}
                    </Text>
                  </Pressable>
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('Profile')}
                  style={{
                    width: 44,
                    height: 44,
                    flexShrink: 0,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                  onPress={() => router.navigate('/profile')}
                >
                  {p.photo ? (
                    <Image
                      source={{ uri: p.photo }}
                      style={[s.avatar, { width: 36, height: 36 }]}
                    />
                  ) : (
                    <View style={[s.avatar, { width: 36, height: 36 }]}>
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
                  contentContainerStyle={[s.body, { paddingBottom: 24 }]}
                  keyboardShouldPersistTaps="handled"
                  pointerEvents={status === 'saving' ? 'none' : 'auto'}
                >
                  {title &&
                    title !== 'Profile' &&
                    title !== 'Around' &&
                    title !== 'Progress' &&
                    (!inTrain || path === '/train') && <Miniature scene={title} />}
                  {inTrain && (
                    <View
                      accessibilityRole="tablist"
                      style={[s.row, { flexWrap: 'wrap', gap: 20 }]}
                    >
                      {training.map(([label, url]) => (
                        <Pressable
                          key={url}
                          accessibilityRole="tab"
                          aria-selected={path === url}
                          onPress={() => router.navigate(url)}
                          style={{
                            minHeight: 44,
                            justifyContent: 'center',
                            borderBottomWidth: 2,
                            borderBottomColor: path === url ? mint : 'transparent',
                          }}
                        >
                          <Text style={[s.buttonText, { color: path === url ? mint : muted }]}>
                            {t(label)}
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
                  <Text style={s.copy}>{t('Sync paused · Tap to retry')}</Text>
                </Pressable>
              )}
              {!!error && (
                <Text accessibilityRole="alert" style={[s.error, { padding: 10 }]}>
                  {t(error)}
                </Text>
              )}
              {showQuickActions && (signedIn || (recordingDemo && path === '/train')) && (
                <View style={{ paddingHorizontal: 20, paddingVertical: 6 }}>
                  <VoiceLog
                    onBusy={setVoiceBusy}
                    disabled={false}
                    onSave={async (sets, id) => {
                      try {
                        return save(
                          queueWorkout(p, id, sets, Date.now(), { name: 'Workout' }),
                          id,
                        );
                      } catch {
                        setError('Check the set details before saving.');
                        return false;
                      }
                    }}
                  />
                </View>
              )}
              <View aria-live="polite">
                {saveNotice && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('View session')}
                    onPress={() => {
                      showSession(saveNotice.session);
                      setSaveNotice(undefined);
                    }}
                    style={[s.row, { padding: 12, minHeight: 48 }]}
                  >
                    <Text style={[s.copy, s.fill]}>{t(saveNotice.message)}</Text>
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
                  {tabs.map(([title, url, outline, active]) => {
                    const selected = currentTab === url;
                    const color = selected ? mint : muted;
                    return (
                      <Pressable
                        key={title}
                        accessibilityRole="tab"
                        accessibilityLabel={t(title)}
                        aria-selected={selected}
                        style={({ pressed }) => [
                          s.fill,
                          { alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 48 },
                          pressed && { opacity: 0.72 },
                        ]}
                        onPress={() => router.navigate(url)}
                      >
                        <View style={{ width: 40, height: 28, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? tint : undefined }}>
                          {title === 'Circle' || title === 'Around' ? (
                            <Feather accessible={false} name={title === 'Around' ? 'map-pin' : 'users'} size={24} color={color} />
                          ) : (
                            <Image
                              accessible={false}
                              source={selected ? active : outline}
                              resizeMode="contain"
                              style={{ width: 24, height: 24, tintColor: dark ? color : undefined }}
                            />
                          )}
                        </View>
                        <Text style={[s.label, { color, letterSpacing: 0, textAlign: 'center', fontWeight: selected ? '700' : '400' }]}>
                          {t(title)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>
            {!demoMode && circleMobile && (
              <NearbyVenuePrompt
                eligible={
                  !panel &&
                  !pendingSession &&
                  !dirty &&
                  status === 'ready' &&
                  tabs.some(([, tab]) => tab === path)
                }
                storageKey={`${storageKey}.nearby-dismissed`}
              />
            )}
            {panel && (
              <Sheet
                key={panel.title}
                {...panel}
                startLighterWorkout={(routine, lighterPlan) => setPanel({ title: 'Workout', routine, lighterPlan })}
                close={() => setPanel(undefined)}
              />
            )}
          </View>
        </SafeAreaView>
      </PreviewContext.Provider>
    </ThemeContext.Provider>
  );
}
