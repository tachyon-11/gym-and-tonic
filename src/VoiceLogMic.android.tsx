import { Feather } from '@expo/vector-icons';
import { getAuth, onAuthStateChanged } from '@react-native-firebase/auth';
import { uuid } from 'expo';
import {
  AudioModule,
  getRecordingPermissionsAsync,
  requestRecordingPermissionsAsync,
} from 'expo-audio';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, Text, View } from 'react-native';
import { useTheme } from './ui';
import { maxBytes, parseDraft, voiceWav, type Draft } from './VoiceLogData';
import type { VoiceProps } from './VoiceLogMic';
import { VoiceReview } from './VoiceLogReview';
import { apiBase } from './backend';
import { useLanguage } from './Language';

const endpoint = `${apiBase}/voice`;
const auth = getAuth();
type Attempt = {
  uid: string;
  stage: 'permission' | 'starting' | 'recording' | 'sending' | 'review';
  released: boolean;
  abort: AbortController;
  timer?: ReturnType<typeof setTimeout>;
  stop?: () => void;
  send?: () => void;
};

export function VoiceLog({ disabled, onSave, onBusy }: VoiceProps) {
  const { language, t } = useLanguage();
  const { s: theme, ink, surface } = useTheme();
  const [seconds, setSeconds] = useState(0);
  const active = useRef<Attempt | null>(null);
  const [phase, setPhase] = useState<'idle' | 'starting' | 'recording' | 'sending' | 'review'>(
    'idle',
  );
  const [hint, setHint] = useState('');
  const [draft, setDraft] = useState<Draft>();
  useLayoutEffect(() => {
    onBusy(!!hint || phase !== 'idle');
    return () => onBusy(false);
  }, [hint, phase, onBusy]);
  useEffect(() => {
    if (!hint || phase !== 'idle') return;
    const timer = setTimeout(() => setHint(''), 4500);
    return () => clearTimeout(timer);
  }, [hint, phase]);

  const reset = useCallback((message = '') => {
    const attempt = active.current;
    active.current = null;
    clearTimeout(attempt?.timer);
    attempt?.abort.abort();
    attempt?.stop?.();
    setDraft(undefined);
    setPhase('idle');
    setHint(message);
  }, []);

  useLayoutEffect(() => {
    if (disabled) return;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (active.current && active.current.uid !== user?.uid) reset();
    });
    // Android permission dialogs and our own review Modal both take window focus.
    function interruptCapture() {
      const stage = active.current?.stage;
      if (stage === 'starting' || stage === 'recording') reset('Recording cancelled');
    }
    const state = AppState.addEventListener('change', (value) => {
      if (value !== 'active') interruptCapture();
    });
    const blur = AppState.addEventListener('blur', interruptCapture);
    return () => {
      unsubscribe();
      state.remove();
      blur.remove();
      reset();
    };
  }, [disabled, reset]);

  function current(attempt: Attempt) {
    return active.current === attempt && auth.currentUser?.uid === attempt.uid;
  }

  async function upload(attempt: Attempt, body: ArrayBuffer) {
    attempt.stage = 'sending';
    setPhase('sending');
    setHint('Reading sets…');
    attempt.timer = setTimeout(() => reset('Timed out. Try again.'), 75000);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!current(attempt)) return;
      if (!token) return reset('Sign in again to use voice.');
      const response = await fetch(endpoint, {
        method: 'POST',
        signal: attempt.abort.signal,
        body,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'audio/wav', 'X-Unit': 'kg', 'X-Tonic-Language': language },
      });
      if (!current(attempt)) return;
      if (response.status === 401) return reset('Sign in again to use voice.');
      if (response.status === 429) return reset('Voice limit reached. Log manually.');
      if (response.status === 422) return reset('Couldn’t read the workout. Try a shorter clip.');
      if (!response.ok) return reset('Voice unavailable. Try again.');
      const data = await response.json();
      if (!current(attempt)) return;
      clearTimeout(attempt.timer);
      if (Array.isArray(data?.sets) && !data.sets.length) return reset('No completed sets heard.');
      setDraft(parseDraft(data));
      attempt.stage = 'review';
      setHint('');
      setPhase('review');
    } catch (error) {
      if (current(attempt))
        reset(
          error instanceof TypeError
            ? 'Couldn’t connect. Check your connection.'
            : 'Could not read sets. Try again.',
        );
    }
  }

  async function begin() {
    if (disabled || active.current || AppState.currentState !== 'active') return;
    const uid = auth.currentUser?.uid;
    if (!uid) return reset('Sign in to use voice.');
    const attempt: Attempt = {
      uid,
      stage: 'permission',
      released: false,
      abort: new AbortController(),
    };
    active.current = attempt;
    setPhase('starting');
    setHint('Starting…');
    try {
      const permission = await getRecordingPermissionsAsync();
      if (!current(attempt)) return;
      if (!permission.granted) {
        // Permission dialogs interrupt the gesture. Never start on a stale touch.
        setHint('Allow microphone access');
        const result = permission.canAskAgain
          ? await requestRecordingPermissionsAsync()
          : permission;
        if (current(attempt))
          reset(result.granted ? 'Hold again to record' : 'Enable microphone in Settings');
        return;
      }
      if (attempt.released || AppState.currentState !== 'active')
        return reset('Hold to record. Release to send.');
      attempt.stage = 'starting';
      // A fresh stream isolates late native buffer events from the next press.
      const audio = AudioModule;
      const stream = new audio.AudioStream({ sampleRate: 16000, channels: 1, encoding: 'int16' });
      const pcm = new Uint8Array(maxBytes);
      let used = 0;
      let starting = true;
      const subscription = stream.addListener('audioStreamBuffer', (buffer) => {
        if (!current(attempt) || !attempt.stop) return;
        if (buffer.channels !== 1 || buffer.sampleRate !== 16000 || buffer.data.byteLength % 2)
          return reset('Unsupported microphone format');
        const chunk = new Uint8Array(
          buffer.data,
          0,
          Math.min(buffer.data.byteLength, maxBytes - used),
        );
        pcm.set(chunk, used);
        used += chunk.byteLength;
        setSeconds(Math.floor(used / 32000));
        if (used === maxBytes) {
          clearTimeout(attempt.timer);
          attempt.stop();
          attempt.stop = undefined;
        }
      });
      attempt.stop = () => {
        subscription.remove();
        if (!starting) {
          try {
            stream.stop();
          } finally {
            stream.release();
          }
        }
      };
      try {
        await stream.start();
      } finally {
        starting = false;
        if (active.current !== attempt) stream.release();
      }
      if (!current(attempt)) return;
      attempt.stage = 'recording';
      setSeconds(Math.floor(used / 32000));
      setPhase('recording');
      setHint('Release to send · Slide off to cancel');
      attempt.timer = setTimeout(() => reset('Microphone stopped. Try again.'), 95000);
      attempt.send = () => {
        clearTimeout(attempt.timer);
        attempt.send = undefined;
        attempt.stop?.();
        attempt.stop = undefined;
        if (!used) return reset('No audio captured. Hold the mic while speaking.');
        if (used < 8000) return reset('Hold longer to record');
        void upload(attempt, voiceWav(pcm.subarray(0, used)));
      };
    } catch {
      if (active.current === attempt) reset('Microphone unavailable. Try again.');
    }
  }

  function finish(cancel: boolean) {
    const attempt = active.current;
    if (!attempt || attempt.stage === 'sending' || attempt.stage === 'review') return;
    attempt.released = true;
    if (attempt.stage === 'permission') return;
    if (cancel) return reset('Cancelled');
    if (attempt.send && current(attempt)) attempt.send();
    else reset('Hold until you see Listening');
  }

  function outside({ locationX, locationY }: { locationX: number; locationY: number }) {
    return locationX < 0 || locationY < 0 || locationX > 58 || locationY > 58;
  }

  return (
    <View style={[theme.row, { width: '100%', minHeight: 58, gap: 0 }]}>
      <View style={theme.fill} pointerEvents="none" accessibilityLiveRegion="polite">
        {phase === 'recording' && (
          <Text style={theme.name}>{seconds === 90 ? t('Time’s up') : `${t('Listening')} · ${seconds}s`}</Text>
        )}
        {!!hint && (
          <View style={theme.row}>
            {phase === 'sending' && <ActivityIndicator color={ink} size="small" />}
            <Text style={[theme.copy, theme.fill, { fontSize: 13, lineHeight: 18 }]}>{t(hint)}</Text>
          </View>
        )}
      </View>
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={t(phase === 'sending' ? 'Cancel upload' : 'Hold to record sets')}
        accessibilityState={{ disabled }}
        style={[
          s.mic,
          { backgroundColor: ink },
          disabled && { opacity: 0.4 },
          phase === 'recording' && s.live,
        ]}
        onStartShouldSetResponder={() => !disabled && (phase === 'idle' || phase === 'sending')}
        onResponderGrant={() => {
          if (phase === 'sending') reset('Cancelled');
          else void begin();
        }}
        onResponderMove={(e) => {
          if (outside(e.nativeEvent)) finish(true);
        }}
        onResponderTerminate={() => finish(true)}
        onResponderRelease={(e) => finish(outside(e.nativeEvent))}
      >
        <View pointerEvents="none">
          <Feather name={phase === 'sending' ? 'x' : 'mic'} size={26} color={surface} />
        </View>
      </View>
      {draft && !disabled && (
        <VoiceReview
          draft={draft}
          onClose={() => reset()}
          onSave={async (sets) => {
            const attempt = active.current;
            if (!attempt || !current(attempt)) return false;
            const saved = await onSave(sets, uuid.v4());
            if (saved && current(attempt)) reset();
            return saved;
          }}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  mic: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
  },
  live: { borderWidth: 3, borderColor: '#151914' },
});
