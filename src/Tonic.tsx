import {
  AudioModule,
  createAudioPlayer,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import { File } from 'expo-file-system';
import * as Speech from 'expo-speech';
import { Feather } from '@expo/vector-icons';
import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { Button, useTheme } from './ui';

const canSpeak = Platform.OS !== 'web' || typeof speechSynthesis !== 'undefined';

export async function tonicRequest(
  path: 'voice' | 'question' | 'speak' | 'chat' | 'target' | 'coach' | 'equipment' | 'summary',
  body: BodyInit,
  type = 'application/json',
  signal?: AbortSignal,
) {
  const headers: Record<string, string> = { 'Content-Type': type };
  const controller = new AbortController();
  const stop = () => controller.abort();
  const timeout = setTimeout(stop, 55000);
  signal?.addEventListener('abort', stop);
  try {
    if (Platform.OS === 'android') {
      const { getAuth } = await import('@react-native-firebase/auth');
      const user = getAuth().currentUser;
      if (!user) throw new Error('Sign in again.');
      headers.Authorization = `Bearer ${await user.getIdToken()}`;
      if (getAuth().currentUser?.uid !== user.uid) throw new Error('Account changed.');
    }
    const base =
      Platform.OS === 'android'
        ? 'https://gtvoice-lq3yrddzvbiwk.azurewebsites.net/api/tonic'
        : 'http://127.0.0.1:8787';
    if (signal?.aborted) stop();
    const response = await fetch(`${base}/${path}`, {
      method: 'POST',
      headers,
      body,
      signal: controller.signal,
      redirect: 'error',
    });
    if (response.status === 429) throw new Error('Daily limit reached. Try again tomorrow.');
    if (response.status === 401) throw new Error('Sign in again.');
    if (!response.ok) throw new Error('Couldn’t process this request. Please try again.');
    return await response.json();
  } catch (e) {
    if (controller.signal.aborted) throw new Error('Request stopped. Try again.');
    if (
      e instanceof Error &&
      [
        'Sign in again.',
        'Daily limit reached. Try again tomorrow.',
        'Couldn’t process this request. Please try again.',
      ].includes(e.message)
    )
      throw e;
    throw new Error('Couldn’t connect. Check your connection and retry.');
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', stop);
  }
}

export function useSpokenReply(text: string, notify: (message: string) => void) {
  useEffect(() => {
    if (!text) return;
    const request = new AbortController();
    let stop = () => {};
    function fallback() {
      if (request.signal.aborted) return;
      request.abort();
      stop();
      const unavailable = () => notify('Playback unavailable. Read the reply above.');
      if (!canSpeak) return unavailable();
      notify('Bulbul unavailable. Using device voice.');
      stop = () => void Speech.stop();
      Speech.speak(text, {
        language: /[\u0900-\u097f]/.test(text) ? 'hi-IN' : 'en-IN',
        onError: unavailable,
      });
    }
    async function play() {
      const { audio } = await tonicRequest(
        'speak',
        JSON.stringify({ text }),
        'application/json',
        request.signal,
      );
      if (request.signal.aborted) return;
      if (typeof audio !== 'string' || !audio) return fallback();
      const uri = `data:audio/mpeg;base64,${audio}`;
      if (Platform.OS === 'web') {
        const player = new Audio(uri);
        stop = () => player.pause();
        player.onerror = fallback;
        await player.play();
      } else {
        const player = createAudioPlayer(uri);
        stop = () => player.remove();
        player.addListener('playbackStatusUpdate', (status) => {
          if (status.error) fallback();
        });
        player.play();
      }
    }
    void play().catch(fallback);
    return () => {
      request.abort();
      stop();
    };
  }, [text, notify]);
}

export function Microphone({
  onText,
  onQuestionStart,
  label = 'Record',
  children,
}: {
  onText: (text: string) => void;
  onQuestionStart?: () => void;
  label?: string;
  children?: React.ReactNode;
}) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const { s, mint, inset } = useTheme();
  const [state, setState] = useState<'idle' | 'starting' | 'recording' | 'sending'>('idle');
  const [error, setError] = useState('');

  async function start() {
    onQuestionStart?.();
    setError('');
    setState('starting');
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) throw new Error('Microphone permission denied.');
      if (canSpeak) await Speech.stop();
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setState('recording');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Microphone unavailable.');
      setState('idle');
    }
  }

  const stop = useCallback(
    async (send: boolean) => {
      setState('sending');
      try {
        await recorder.stop();
        if (!send) return;
        if (!recorder.uri) throw new Error('No recording found.');
        const clip =
          Platform.OS === 'web'
            ? await (await fetch(recorder.uri)).blob()
            : await new File(recorder.uri).arrayBuffer();
        const { transcript } = await tonicRequest(
          onQuestionStart ? 'question' : 'voice',
          clip,
          clip instanceof ArrayBuffer ? 'audio/mp4' : clip.type,
        );
        if (typeof transcript !== 'string' || !transcript.trim())
          throw new Error('No speech detected.');
        onText(transcript);
      } catch (e) {
        setError(
          e instanceof TypeError
            ? 'Voice unavailable. Try again or type below.'
            : e instanceof Error
              ? e.message
              : 'Recording failed.',
        );
      } finally {
        setState('idle');
      }
    },
    [recorder, onText, onQuestionStart],
  );

  const expire = useEffectEvent(
    () => void stop(false).then(() => setError('25 second limit reached. Try a shorter clip.')),
  );
  useEffect(() => {
    if (state !== 'recording') return;
    const timer = setTimeout(() => expire(), 25000);
    return () => clearTimeout(timer);
  }, [state]);

  return (
    <View style={{ gap: 8 }}>
      {state === 'idle' && children ? (
        <View
          style={[
            s.row,
            {
              alignItems: 'center',
              backgroundColor: inset,
              borderRadius: 24,
              paddingHorizontal: 6,
              gap: 4,
            },
          ]}
        >
          {children}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={start}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Feather name="mic" size={21} color={mint} />
          </Pressable>
        </View>
      ) : state === 'idle' ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={label}
            style={[s.row, s.button, { alignItems: 'center', justifyContent: 'center' }]}
            onPress={start}
          >
            <Feather name="mic" size={19} color={mint} />
            <Text style={[s.buttonText, { color: mint }]}>{label}</Text>
          </Pressable>
          <Text style={s.copy}>Only “Stop & send” shares audio with Sarvam.</Text>
        </>
      ) : state === 'recording' ? (
        <>
          <Text style={s.copy}>Listening… 25s max · Send to Sarvam</Text>
          <View style={s.row}>
            <Button title="Stop & send" onPress={() => stop(true)} />
            <Button title="Discard" onPress={() => stop(false)} />
          </View>
        </>
      ) : (
        <Text style={s.copy}>{state === 'starting' ? 'Starting microphone…' : 'Processing…'}</Text>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
    </View>
  );
}
