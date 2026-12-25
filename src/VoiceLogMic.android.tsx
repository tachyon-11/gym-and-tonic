import { Feather } from '@expo/vector-icons';
import { getAuth, onAuthStateChanged } from '@react-native-firebase/auth';
import { uuid } from 'expo';
import {
  AudioModule,
  getRecordingPermissionsAsync,
  requestRecordingPermissionsAsync,
} from 'expo-audio';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { maxBytes, parseDraft, voiceWav, type Draft } from './VoiceLogData';
import type { VoiceProps } from './VoiceLogMic';
import { VoiceReview } from './VoiceLogReview';

const endpoint = 'https://gtvoice-lq3yrddzvbiwk.azurewebsites.net/api/voice';
const auth = getAuth();
type Attempt = {
  uid: string;
  x: number;
  abort: AbortController;
  timer?: ReturnType<typeof setTimeout>;
  stop?: () => void;
  send?: () => void;
};

export function VoiceLog({ disabled, onSave }: VoiceProps) {
  const active = useRef<Attempt | null>(null);
  const [phase, setPhase] = useState<'idle' | 'starting' | 'recording' | 'sending' | 'review'>(
    'idle',
  );
  const [hint, setHint] = useState('');
  const [draft, setDraft] = useState<Draft>();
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
    const state = AppState.addEventListener('change', (value) => {
      if (value !== 'active') reset();
    });
    const blur = AppState.addEventListener('blur', () => {
      if (active.current) reset();
    });
    return () => {
      unsubscribe();
      state.remove();
      blur.remove();
      reset();
    };
  }, [disabled, reset]);

  function current(attempt: Attempt) {
    return (
      active.current === attempt &&
      auth.currentUser?.uid === attempt.uid &&
      AppState.currentState === 'active'
    );
  }

  async function upload(attempt: Attempt, body: ArrayBuffer) {
    setPhase('sending');
    setHint('Sending… Tap to cancel');
    attempt.timer = setTimeout(() => reset('Timed out. Try again.'), 75000);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!current(attempt)) return;
      if (!token) return reset('Sign in again to use voice.');
      const response = await fetch(endpoint, {
        method: 'POST',
        signal: attempt.abort.signal,
        body,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'audio/wav', 'X-Unit': 'kg' },
      });
      if (!current(attempt)) return;
      if (response.status === 401) return reset('Sign in again to use voice.');
      if (response.status === 429) return reset('Voice limit reached. Log manually.');
      if (!response.ok) throw Error();
      const data = await response.json();
      if (!current(attempt)) return;
      clearTimeout(attempt.timer);
      setDraft(parseDraft(data));
      setHint('');
      setPhase('review');
    } catch {
      if (current(attempt)) reset('Could not read sets. Try again.');
    }
  }

  async function begin(x: number) {
    if (disabled || active.current || AppState.currentState !== 'active') return;
    const uid = auth.currentUser?.uid;
    if (!uid) return reset('Sign in to use voice.');
    const attempt: Attempt = { uid, x, abort: new AbortController() };
    active.current = attempt;
    setPhase('starting');
    setHint('Hold to record');
    try {
      const permission = await getRecordingPermissionsAsync();
      if (!current(attempt)) return;
      if (!permission.granted) {
        // Permission dialogs interrupt the gesture. Never start on a stale touch.
        const result = await requestRecordingPermissionsAsync();
        if (current(attempt))
          reset(result.granted ? 'Hold again to record' : 'Enable microphone in Settings');
        return;
      }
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
        if (used + buffer.data.byteLength > maxBytes) return reset('Keep clips under 90 seconds');
        pcm.set(new Uint8Array(buffer.data), used);
        used += buffer.data.byteLength;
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
      setPhase('recording');
      setHint('Release to send · ← Cancel');
      attempt.timer = setTimeout(() => reset('Keep clips under 90 seconds'), 90000);
      attempt.send = () => {
        clearTimeout(attempt.timer);
        attempt.send = undefined;
        attempt.stop?.();
        attempt.stop = undefined;
        if (used < 8000) return reset('Hold longer to record');
        void upload(attempt, voiceWav(pcm.subarray(0, used)));
      };
    } catch {
      if (active.current === attempt) reset('Microphone unavailable. Try again.');
    }
  }

  function cancelSlide(x: number) {
    if (active.current && active.current.x - x >= 60) reset('Cancelled');
  }

  return (
    <View style={{ alignItems: 'flex-end' }}>
      {!!hint && (
        <Text accessibilityLiveRegion="polite" style={s.hint}>
          {hint}
        </Text>
      )}
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={phase === 'sending' ? 'Cancel upload' : 'Hold to record sets'}
        accessibilityState={{ disabled }}
        style={[s.mic, disabled && { opacity: 0.4 }, phase === 'recording' && s.live]}
        onStartShouldSetResponder={() => !disabled && (phase === 'idle' || phase === 'sending')}
        onResponderGrant={(e) => {
          if (phase === 'sending') reset('Cancelled');
          else void begin(e.nativeEvent.pageX);
        }}
        onResponderMove={(e) => cancelSlide(e.nativeEvent.pageX)}
        onResponderTerminate={() => reset()}
        onResponderRelease={(e) => {
          cancelSlide(e.nativeEvent.pageX);
          const attempt = active.current;
          if (!attempt) return;
          if (attempt.send && current(attempt)) attempt.send();
          else reset('Hold to record');
        }}
      >
        <Feather name={phase === 'sending' ? 'x' : 'mic'} size={26} color="#151914" />
      </View>
      {draft && !disabled && (
        <VoiceReview
          draft={draft}
          onClose={() => reset()}
          onSave={(sets) => {
            const attempt = active.current;
            if (!attempt || !current(attempt)) return reset();
            reset();
            onSave(sets, uuid.v4());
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
    backgroundColor: '#C0FA42',
    elevation: 5,
  },
  live: { borderWidth: 4, borderColor: '#fff' },
  hint: {
    position: 'absolute',
    bottom: 68,
    right: 0,
    width: 216,
    padding: 10,
    borderRadius: 14,
    backgroundColor: '#151914',
    color: '#fff',
    textAlign: 'center',
  },
});
