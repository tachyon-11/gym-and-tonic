import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Platform, Switch, Text, TextInput, View } from 'react-native';
import { type LocationObject } from 'expo-location';
import { useLanguage } from '../Language';
import { useSpokenReply } from '../Tonic';
import { distanceMetres } from '../circleVenues';
import { usePreview } from '../preview';
import { runCueTracker, type RunCue, type RunGoal } from '../runCues';
import { runCueText } from '../runCueCopy';
import { openRunHeartRate, type RunSensor } from '../runHeartRate';
import { startRunLocation } from '../runLocation';
import { Button, useTheme } from '../ui';

function paceLabel(pace: number) {
  const seconds = Math.round(pace);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export default function RunHelper() {
  const { demoMode } = usePreview();
  const { t, language } = useLanguage();
  const { s } = useTheme();
  const [km, setKm] = useState('5');
  const [pace, setPace] = useState('6:00');
  const [voice, setVoice] = useState(false);
  const [muted, setMuted] = useState(false);
  const [goal, setGoal] = useState<RunGoal & { started: number }>();
  const [finished, setFinished] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState({ metres: 0, elapsed: 0, pace: undefined as number | undefined, bpm: undefined as number | undefined });
  const [cue, setCue] = useState('');
  const [spokenCue, setSpokenCue] = useState('');
  const [error, setError] = useState('');
  const [audioNote, setAudioNote] = useState('');
  const [sensors, setSensors] = useState<RunSensor[]>([]);
  const [sensorStatus, setSensorStatus] = useState('');
  const [scanning, setScanning] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const mounted = useRef(false);
  const sensor = useRef<Awaited<ReturnType<typeof openRunHeartRate>>>(undefined);
  const scanTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const heart = useRef<{ bpm: number; at: number }>(undefined);
  const stopGps = useRef<() => Promise<void>>(undefined);
  useSpokenReply(voice && !muted ? spokenCue : '', setAudioNote, !demoMode);
  const publishCue = useEffectEvent((next: RunCue) => {
    const text = runCueText(next, language);
    setCue(text);
    if (!voice || muted) return false;
    setAudioNote('');
    setSpokenCue(text);
    return true;
  });

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(scanTimer.current);
      void sensor.current?.close().catch(console.warn);
    };
  }, []);

  async function scan() {
    setError('');
    setSensors([]);
    setSensorStatus('Looking for nearby heart-rate sensors…');
    setScanning(true);
    heart.current = undefined;
    async function stop(message: string) {
      clearTimeout(scanTimer.current);
      try {
        await sensor.current?.stopScan();
      } catch {
        message = 'Bluetooth scan stopped unexpectedly. Try again.';
      }
      if (mounted.current) {
        setScanning(false);
        setSensorStatus(message);
      }
    }
    try {
      await sensor.current?.close();
      const next = await openRunHeartRate();
      if (!mounted.current) return await next.close();
      sensor.current = next;
      scanTimer.current = setTimeout(() => void stop('Scan complete. Select your sensor or start sharing and try again.'), 12_000);
      await next.scan(found => {
        if (mounted.current) setSensors(list => list.some(item => item.id === found.id) ? list : [...list, found]);
      }, () => void stop('Couldn’t scan. Turn Bluetooth on and try again.'));
    } catch (e) {
      clearTimeout(scanTimer.current);
      if (!mounted.current) return;
      setScanning(false);
      setSensorStatus(e instanceof Error ? e.message : 'Couldn’t scan for a heart-rate sensor.');
    }
  }

  async function connect(device: RunSensor) {
    clearTimeout(scanTimer.current);
    setScanning(false);
    setConnecting(true);
    setSensorStatus('Connecting…');
    const lost = () => {
      heart.current = undefined;
      if (mounted.current) setSensorStatus('Heart-rate signal unavailable. Pace tracking can continue.');
    };
    try {
      await sensor.current?.stopScan();
      await sensor.current?.connect(device.id, bpm => {
        heart.current = bpm === undefined ? undefined : { bpm, at: Date.now() };
        if (mounted.current) setSensorStatus(bpm === undefined ? 'Waiting for a usable heart-rate reading.' : `Connected: ${device.name}`);
      }, lost);
      if (mounted.current) {
        setSensors([]);
        if (!heart.current) setSensorStatus('Waiting for a usable heart-rate reading.');
      }
    } catch {
      lost();
    } finally {
      if (mounted.current) setConnecting(false);
    }
  }

  useEffect(() => {
    if (!goal) return;
    let active = true;
    const { started } = goal;
    const track = runCueTracker(goal);
    let metres = 0;
    let currentPace: number | undefined;
    let prior: LocationObject | undefined;
    let fixAt = 0;
    let demoSeconds = 0;
    let clearSpeech: ReturnType<typeof setTimeout> | undefined;
    function update() {
      if (!active) return;
      const at = Date.now();
      const elapsed = demoMode ? demoSeconds : Math.max(0, (at - started) / 1000);
      const samplePace = demoMode || at - fixAt <= 12_000 ? currentPace : undefined;
      const bpm = demoMode ? (demoSeconds < 100 ? 138 : demoSeconds < 200 ? 164 : 145)
        : heart.current && at - heart.current.at <= 10_000 ? heart.current.bpm : undefined;
      setStats({ metres, elapsed, pace: samplePace, bpm });
      const next = track({ at: demoMode ? started + elapsed * 1000 : at, metres, pace: samplePace });
      if (!next) return;
      if (publishCue(next)) {
        clearTimeout(clearSpeech);
        clearSpeech = setTimeout(() => setSpokenCue(''), 20_000);
      }
    }
    const timer = setInterval(() => {
      if (demoMode) {
        demoSeconds += 10;
        currentPace = demoSeconds < 75 ? goal.pace - 30 : demoSeconds < 165 ? goal.pace + 35 : goal.pace;
        metres += 10_000 / currentPace;
      }
      update();
    }, demoMode ? 1000 : 2000);
    if (!demoMode) {
      void startRunLocation(points => {
        for (const point of points) {
          const c = point.coords;
          if (point.timestamp <= (prior?.timestamp ?? started) || Date.now() - point.timestamp > 12_000 ||
            c.accuracy == null || !Number.isFinite(c.accuracy) || c.accuracy > 25 ||
            !Number.isFinite(c.latitude) || !Number.isFinite(c.longitude)) continue;
          if (prior && point.timestamp - prior.timestamp <= 20_000) {
            const delta = distanceMetres(
              { lat: prior.coords.latitude, lon: prior.coords.longitude },
              { lat: c.latitude, lon: c.longitude },
            );
            const seconds = (point.timestamp - prior.timestamp) / 1000;
            const speed = c.speed != null && c.speed >= 0 ? c.speed : delta / seconds;
            if (delta / seconds <= 11 && speed <= 11) {
              if (speed >= 0.65 && delta >= 2) metres += delta;
              currentPace = speed < 0.65 ? undefined
                : currentPace == null ? 1000 / speed
                : 0.3 * (1000 / speed) + 0.7 * currentPace;
              fixAt = point.timestamp;
            }
          }
          prior = point;
        }
        update();
      }, message => { if (active) setError(message); }).then(async stop => {
        if (!active) await stop();
        else stopGps.current = stop;
      }).catch(e => {
        if (!active) return;
        setError(e instanceof Error ? e.message : 'Couldn’t start GPS tracking.');
        setGoal(undefined);
      }).finally(() => {
        if (active) setBusy(false);
      });
    }
    return () => {
      active = false;
      clearInterval(timer);
      clearTimeout(clearSpeech);
      const stop = stopGps.current;
      stopGps.current = undefined;
      void stop?.().catch(console.warn);
    };
  }, [demoMode, goal]);

  function start() {
    if (!demoMode && Platform.OS !== 'android') return;
    const match = /^(\d{1,2}):([0-5]\d)$/.exec(pace.trim());
    const seconds = match ? Number(match[1]) * 60 + Number(match[2]) : 0;
    const distance = Number(km);
    if (!(distance >= 0.1 && distance <= 100) || seconds < 120 || seconds > 1200) {
      setError('Enter 0.1–100 km and a target pace from 2:00 to 20:00 per km.');
      return;
    }
    setError('');
    setCue('');
    setMuted(false);
    setAudioNote('');
    setFinished(false);
    setStats({ metres: 0, elapsed: 0, pace: undefined, bpm: undefined });
    setBusy(!demoMode);
    setGoal({ km: distance, pace: seconds, started: Date.now() });
  }

  async function finish() {
    setSpokenCue('');
    setMuted(true);
    setBusy(true);
    try {
      if (stopGps.current) {
        await stopGps.current();
        stopGps.current = undefined;
      }
      await sensor.current?.close();
      sensor.current = undefined;
      heart.current = undefined;
      setSensorStatus('');
      setGoal(undefined);
      setFinished(true);
    } catch {
      setError('Couldn’t stop all run sensors. Tap End run to retry.');
    } finally {
      setBusy(false);
    }
  }

  const fields = [
    ['Distance goal (km)', km, setKm],
    ['Target pace (min:sec per km)', pace, setPace],
  ] as const;
  const canRun = demoMode || Platform.OS === 'android';
  return (
    <View style={{ gap: 16 }}>
      <Text accessibilityRole="header" style={s.name}>{t('Run Helper')}</Text>
      {demoMode && <Text style={s.label}>{t('Demo · Simulated GPS and heart rate · 10× speed')}</Text>}
      {!canRun && <Text style={s.copy}>{t('Live runs need Android. Turn on Demo mode in Around to try it here.')}</Text>}
      {canRun && !goal && (
        <>
          {!demoMode && (
            <View style={s.card}>
              <Text style={s.copy}>{t('On Fitbit Air, open Google Health → Connections → Fitbit Air → Share heart rate. You can also run using GPS only.')}</Text>
              <Button title="Find heart-rate sensor" outlined disabled={scanning || connecting || busy} onPress={() => void scan()} />
              {sensors.map(device => <Button key={device.id} title={device.name} translateTitle={false} disabled={connecting || busy} onPress={() => void connect(device)} />)}
            </View>
          )}
          {fields.map(([label, value, change]) => (
            <View key={label} style={{ gap: 4 }}>
              <Text style={s.label}>{t(label)}</Text>
              <TextInput style={s.input} accessibilityLabel={t(label)} value={value} onChangeText={change}
                keyboardType={label.startsWith('Target') ? 'default' : 'decimal-pad'} />
            </View>
          ))}
          <View style={s.row}>
            <Text style={[s.copy, s.fill]}>{t('Spoken cues')}</Text>
            <Switch accessibilityLabel={t('Spoken cues')} value={voice} onValueChange={setVoice} />
          </View>
          <Text style={s.copy}>{t('Voice is optional. Sarvam receives cue text, not GPS coordinates or heart-rate readings.')}</Text>
          {!demoMode && <Text style={s.copy}>{t('You can lock your phone. Leaving this screen ends tracking.')}</Text>}
          <Button title="Start run" active disabled={busy || scanning || connecting} onPress={start} />
        </>
      )}
      {!!sensorStatus && <Text style={s.copy} accessibilityLiveRegion="polite">{t(sensorStatus)}</Text>}
      {(goal || finished) && (
        <View style={s.card}>
          <Text style={s.name}>{(stats.metres / 1000).toFixed(2)} km{goal ? ` / ${goal.km} km` : ''}</Text>
          <Text style={s.copy}>{t('Elapsed')}: {paceLabel(stats.elapsed)}</Text>
          <Text style={s.copy}>{t('Pace')}: {stats.pace == null ? t('Waiting for a GPS pace') : `${paceLabel(stats.pace)} / km`}</Text>
          <Text style={s.copy}>{t('Heart rate')}: {stats.bpm == null ? t('No current reading') : `${stats.bpm} bpm`}</Text>
          {!!cue && <Text accessibilityLiveRegion="polite" style={s.copy}>{cue}</Text>}
          {!!audioNote && <Text style={s.copy}>{t(audioNote)}</Text>}
          {goal
            ? <Button title={muted ? 'Unmute voice' : 'Mute voice'} disabled={!voice} onPress={() => {
              setSpokenCue('');
              setMuted(!muted);
            }} />
            : <Text style={s.copy}>{t('Run ended. This preview does not save to history.')}</Text>}
          {goal && <Button title="End run" active disabled={busy} onPress={() => void finish()} />}
        </View>
      )}
      {!!error && <Text accessibilityRole="alert" style={s.error}>{t(error)}</Text>}
    </View>
  );
}
