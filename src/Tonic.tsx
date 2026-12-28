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
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { Button, useTheme } from './ui';

import { apiBase } from './backend';
import { parseDraft, type Draft } from './VoiceLogData';
import { useLanguage } from './Language';
import { deviceLocale, type Language } from './languages';

const canSpeak = Platform.OS !== 'web' || typeof speechSynthesis !== 'undefined';

async function tonicRequest(
  language: Language,
  path: 'voice' | 'question' | 'speak' | 'chat' | 'target' | 'coach' | 'equipment' | 'summary' | 'workout-edits' | 'translate' | 'demo-lighter-workout' | 'quick-transcribe' | 'quick-sets',
  body: BodyInit,
  type = 'application/json',
  signal?: AbortSignal,
) {
  const headers: Record<string, string> = { 'Content-Type': type, 'X-Tonic-Language': language };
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
    const base = Platform.OS === 'android' ? `${apiBase}/tonic` : 'http://127.0.0.1:8787';
    if (signal?.aborted) stop();
    const response = await fetch(`${base}/${path}`, {
      method: 'POST',
      headers,
      body,
      signal: controller.signal,
      redirect: 'error',
    });
    if (response.status === 429) throw new Error('Daily limit reached. Try again tomorrow.');
    if (response.status === 401) throw new Error(Platform.OS === 'android'
      ? 'Sign in again.'
      : 'Sarvam rejected the local API key. Check the proxy configuration.');
    if (!response.ok) throw new Error('Couldn’t process this request. Please try again.');
    return await response.json();
  } catch (e) {
    if (controller.signal.aborted) throw new Error('Request stopped. Try again.');
    if (
      e instanceof Error &&
      [
        'Sign in again.',
        'Sarvam rejected the local API key. Check the proxy configuration.',
        'Daily limit reached. Try again tomorrow.',
        'Couldn’t process this request. Please try again.',
      ].includes(e.message)
    )
      throw e;
    throw new Error(Platform.OS === 'web'
      ? 'Couldn’t reach the local AI service. Run npm run voice, then retry.'
      : 'Couldn’t connect. Check your connection and retry.');
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', stop);
  }
}

export function useTonicRequest() {
  const { language } = useLanguage();
  return useCallback(
    (path: Parameters<typeof tonicRequest>[1], body: BodyInit, type?: string, signal?: AbortSignal) =>
      tonicRequest(language, path, body, type, signal),
    [language],
  );
}

export function useSpokenReply(text: string, notify: (message: string) => void, background = false) {
  const { language } = useLanguage();
  const tonicRequest = useTonicRequest();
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
        language: deviceLocale(language),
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
        if (background) {
          await setAudioModeAsync({ shouldPlayInBackground: true, interruptionMode: 'doNotMix' });
          if (request.signal.aborted) {
            await setAudioModeAsync({ shouldPlayInBackground: false });
            return;
          }
        }
        const player = createAudioPlayer(uri);
        stop = () => {
          player.remove();
          if (background) void setAudioModeAsync({ shouldPlayInBackground: false }).catch(console.warn);
        };
        player.addListener('playbackStatusUpdate', (status) => {
          if (status.error) fallback();
          else if (background && status.didJustFinish) {
            stop();
            stop = () => {};
          }
        });
        if (background) player.setActiveForLockScreen(true, { title: 'Run Helper' });
        player.play();
      }
    }
    void play().catch(fallback);
    return () => {
      request.abort();
      stop();
    };
  }, [text, notify, language, tonicRequest, background]);
}

export function Microphone({
  onText,
  onDraft,
  onQuestionStart,
  label = 'Record',
  children,
  startOnOpen = false,
}: {
  onQuestionStart?: () => void;
  label?: string;
  children?: React.ReactNode;
  startOnOpen?: boolean;
} & ({onText: (text: string) => void; onDraft?: never} | {onDraft: (draft: Draft) => void; onText?: never})) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const tonicRequest = useTonicRequest();
  const { t } = useLanguage();
  const { s, mint, inset, danger } = useTheme();
  const [state, setState] = useState<'idle' | 'starting' | 'recording' | 'sending'>(
    startOnOpen ? 'starting' : 'idle',
  );
  const [error, setError] = useState('');
  const [structuring, setStructuring] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const active = useRef<{ controller: AbortController; recording: boolean } | null>(null);
  const latestOnText = useRef(onText);
  useLayoutEffect(() => {
    latestOnText.current = onText;
  }, [onText]);

  useLayoutEffect(
    () => () => {
      const attempt = active.current;
      active.current = null;
      attempt?.controller.abort();
      if (attempt?.recording) {
        void recorder.stop().catch((error) => console.warn('Could not stop microphone on close.', error));
      }
    },
    [recorder],
  );

  async function capture() {
    if (active.current) return;
    const attempt = { controller: new AbortController(), recording: false };
    active.current = attempt;
    const { signal } = attempt.controller;
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (signal.aborted) return;
      if (!permission.granted) throw new Error('Microphone permission denied.');
      if (canSpeak) await Speech.stop();
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      if (signal.aborted) return;
      await recorder.prepareToRecordAsync();
      if (signal.aborted) {
        if (Platform.OS === 'web') {
          // Expo's web recorder releases the prepared stream only after MediaRecorder stops.
          recorder.record();
          await recorder.stop();
        }
        return;
      }
      recorder.record();
      attempt.recording = true;
      setState('recording');
    } catch (e) {
      if (signal.aborted) {
        console.warn('Could not clean up microphone startup.', e);
        return;
      }
      active.current = null;
      setError(e instanceof Error ? e.message : 'Microphone unavailable.');
      setState('idle');
    }
  }
  function start() {
    if (active.current) return;
    onQuestionStart?.();
    setError('');
    setSeconds(0);
    setState('starting');
    void capture();
  }
  const startFromLauncher = useEffectEvent(capture);
  useEffect(() => {
    if (!startOnOpen) return;
    const frame = requestAnimationFrame(() => void startFromLauncher());
    return () => cancelAnimationFrame(frame);
  }, [startOnOpen]);

  const stop = useCallback(
    async (send: boolean) => {
      const attempt = active.current;
      if (!attempt?.recording) return;
      attempt.recording = false;
      const { signal } = attempt.controller;
      setState('sending');
      try {
        await recorder.stop();
        if (!send || signal.aborted) return;
        if (!recorder.uri) throw new Error('No recording found.');
        const clip =
          Platform.OS === 'web'
            ? await (await fetch(recorder.uri, { signal })).blob()
            : await new File(recorder.uri).arrayBuffer();
        if (signal.aborted) return;
        const { transcript } = await tonicRequest(
          onDraft ? 'quick-transcribe' : onQuestionStart ? 'question' : 'voice',
          clip,
          clip instanceof ArrayBuffer ? 'audio/mp4' : clip.type,
          signal,
        );
        if (signal.aborted) return;
        if (typeof transcript !== 'string' || !transcript.trim())
          throw new Error('No speech detected.');
        if (onDraft) {
          setStructuring(true);
          const result = await tonicRequest('quick-sets', JSON.stringify({transcript}), 'application/json', signal);
          if (!signal.aborted) onDraft(parseDraft(result));
        } else latestOnText.current?.(transcript);
      } catch (e) {
        if (signal.aborted) return;
        setError(
          e instanceof TypeError
            ? 'Voice unavailable. Try again or type below.'
            : e instanceof Error
              ? e.message
              : 'Recording failed.',
        );
      } finally {
        if (active.current === attempt) {
          active.current = null;
          setStructuring(false);
          setState('idle');
        }
      }
    },
    [recorder, onQuestionStart, onDraft, tonicRequest],
  );

  const expire = useEffectEvent(
    () => void stop(false).then(() => setError('25 second limit reached. Try a shorter clip.')),
  );
  useEffect(() => {
    if (state !== 'recording') return;
    const started = Date.now();
    const clock = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    const timer = setTimeout(() => expire(), 25000);
    return () => {
      clearInterval(clock);
      clearTimeout(timer);
    };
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
            accessibilityLabel={t(label)}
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
            accessibilityLabel={t(label)}
            style={[s.row, s.button, { alignItems: 'center', justifyContent: 'center' }]}
            onPress={start}
          >
            <Feather name="mic" size={19} color={mint} />
            <Text style={[s.buttonText, { color: mint }]}>{t(label)}</Text>
          </Pressable>
          <Text style={s.copy}>{t('Audio is sent only if you choose Use recording.')}</Text>
        </>
      ) : state === 'recording' ? (
        <>
          <View style={s.row}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: danger }} />
            <Text accessibilityLiveRegion="polite" aria-live="polite" style={s.buttonText}>
              {t('Recording')}
            </Text>
            <Text style={[s.copy, { fontVariant: ['tabular-nums'] }]}>
              0:{String(seconds).padStart(2, '0')} / 0:25
            </Text>
          </View>
          <Text style={s.copy}>{t('Use recording stops and sends the audio for transcription.')}</Text>
          <View style={[s.row, { flexWrap: 'wrap' }]}>
            <Button active title="Use recording" onPress={() => stop(true)} />
            <Button title="Discard recording" onPress={() => stop(false)} />
          </View>
        </>
      ) : (
        <Text style={s.copy} accessibilityLiveRegion="polite">{t(state === 'starting' ? 'Starting microphone…' :
          !onDraft || state !== 'sending' ? 'Processing…' : structuring ? 'Structuring sets · Sarvam 105B' : 'Transcribing · Saaras v3')}</Text>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={s.error}>
          {t(error)}
        </Text>
      )}
    </View>
  );
}
