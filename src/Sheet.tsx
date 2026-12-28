import { type ComponentRef, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Microphone, useTonicRequest, useSpokenReply } from './Tonic';
import { useLanguage } from './Language';
import { indicText, languages } from './languages';
import { Equipment } from './Equipment';
import { ExerciseThumbnail } from './ExerciseThumbnail';
import { LiveGym } from './LiveGym';
import { uuid } from 'expo';
import { useAudioPlayer } from 'expo-audio';
import * as Location from 'expo-location';
import { SessionDetails } from './SessionDetails';
import { RecoveryCheckIn } from './RecoveryCheckIn';
import { SoloWorkoutReminder } from './SoloWorkoutReminder';
import type { LighterPlan } from './lighterWorkout';
import { circleFix, circleMobile, preciseCirclePermission } from './circleLocation';
import { nearbyVenues } from './circleVenues';
import { clock, type Session } from './history';
import { lastSet } from './stats';
import { changedRoutine, exercises, mergeSets, parseSets, parseWorkout, routineTranscript, validSet, workoutTemplate, type SetRow } from './sets';
import { editContext, planEdits } from './workoutEdits';
import {
  AccessibilityInfo,
  AppState,
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { best, lifts } from './session';
import { type Panel, routinePlan, routinesFor, usePreview } from './preview';
import { Button, Choices, Field, useTheme, toggle } from './ui';

function RecordEditor() {
  const { p } = usePreview();
  const [selected, setSelected] = useState(lifts);
  return (
    <>
      <Choices
        items={[...lifts, '5K run', '10K run', 'Half marathon', 'Pull-ups']}
        selected={selected}
        pick={(name) => setSelected(toggle(selected, name))}
      />
      {selected.map((name) => {
        const weighted = lifts.includes(name);
        return (
          <Field
            key={name}
            label={`${name} · ${weighted ? 'kg' : name === 'Pull-ups' ? 'reps' : 'hh:mm:ss'}`}
            defaultValue={weighted ? String(best(p.history, name) || '') : ''}
            placeholder={weighted ? 'Weight' : name === 'Pull-ups' ? 'Reps' : '00:00:00'}
          />
        );
      })}
    </>
  );
}

const emptySet = { kg: '', reps: '' };
const defaults = [emptySet, emptySet, emptySet];
const example = 'Bench press 3 sets 10, 9, 12 with 25 kg, then shoulder press 2 sets of 8 at 15 kg';
type Rest = { move: string; set: SetRow; startedAt: number };
const setStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  setRow: { borderWidth: 1, borderColor: 'transparent', borderRadius: 12 },
  restRow: { minHeight: 44, paddingHorizontal: 12, borderRadius: 12 },
  number: { width: 30 },
  cell: { width: 0, minWidth: 0, flex: 1, paddingHorizontal: 6 },
  action: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});

function Exercise({
  name,
  sets,
  plan,
  setSets,
  note,
  onNote,
  onRest,
  rest,
  editRest,
}: {
  name: string;
  sets: SetRow[];
  plan?: { kg: number | null; reps: number | null }[];
  setSets: (sets: SetRow[]) => void;
  note?: string;
  onNote?: (note: string | undefined) => void;
  onRest?: (set: SetRow) => void;
  rest?: Rest & { until: number };
  editRest: () => void;
}) {
  const { s, mint, muted, danger } = useTheme();
  const { t } = useLanguage();
  const { p, token } = usePreview();
  const last = onRest && lastSet(p.history, name);
  const [invalid, setInvalid] = useState('');
  function edit(index: number, patch: Partial<SetRow>) {
    setInvalid('');
    const next = { ...sets[index], ...patch };
    setSets(sets.map((set, i) => (i === index ? next : set)));
    return next;
  }
  return (
    <View style={s.card}>
      <View style={s.row}>
        <Text style={[s.name, s.fill]}>{t(name)}</Text>
        {onNote && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('Comment')} · ${t(name)}`}
            style={setStyles.action}
            onPress={() => onNote(note === '' ? undefined : (note ?? ''))}
          >
            <Feather name="message-square" color={note !== undefined ? mint : muted} size={18} />
          </Pressable>
        )}
      </View>
      {note !== undefined && (
        <TextInput
          accessibilityLabel={`${t(name)} · ${t('Comment')}`}
          value={note}
          onChangeText={onNote}
          multiline
          placeholder={t('Exercise note')}
          placeholderTextColor={muted}
          style={s.input}
        />
      )}
      <View style={setStyles.row}>
        <Text style={[s.label, setStyles.number]}>{t('SET')}</Text>
        <Text style={[s.label, setStyles.cell]}>{t('KG')}</Text>
        <Text style={[s.label, setStyles.cell]}>{t('REPS')}</Text>
        <View style={{ width: onRest ? 94 : 44 }} />
      </View>
      {sets.map((set, i) => {
        const hint = set.target ?? last ?? plan?.[i];
        const kgHint = hint?.kg?.toString() ?? '';
        const repsHint = hint?.reps?.toString() ?? '';
        const suggested = !!onRest && !set.kg && !set.reps;
        const kgValue = suggested ? kgHint : set.kg;
        const repsValue = suggested ? repsHint : set.reps;
        const resting = rest?.set === set;
        return (
          <View key={i} style={{ gap: 6 }}>
            <View style={[setStyles.row, setStyles.setRow, resting && { borderColor: mint }]}>
              <Text style={[s.copy, setStyles.number]}>{i + 1}</Text>
              <TextInput
                accessibilityLabel={`${t(name)} · ${t('set')} ${i + 1} · ${t('KG')}`}
                value={kgValue}
                selectTextOnFocus={suggested}
                onChangeText={(kg) => edit(i, { kg, reps: repsValue, checked: undefined })}
                keyboardType="decimal-pad"
                placeholder={onRest ? '—' : kgHint || '—'}
                placeholderTextColor={muted}
                style={[s.input, setStyles.cell, suggested && { opacity: 0.72 }]}
              />
              <TextInput
                accessibilityLabel={`${t(name)} · ${t('set')} ${i + 1} · ${t('REPS')}`}
                keyboardType="number-pad"
                value={repsValue}
                selectTextOnFocus={suggested}
                placeholder={onRest ? '—' : repsHint || '—'}
                placeholderTextColor={muted}
                onChangeText={(reps) => edit(i, { reps, kg: kgValue, checked: undefined })}
                style={[s.input, setStyles.cell, suggested && { opacity: 0.72 }]}
              />
              <Pressable
                style={setStyles.action}
                accessibilityRole="button"
                accessibilityLabel={`Delete ${name} set ${i + 1}`}
                onPress={() => setSets(sets.filter((_, index) => index !== i))}
              >
                <Feather name="trash-2" color={danger} size={18} />
              </Pressable>
              {onRest && (
                <Pressable
                  accessibilityRole="checkbox"
                  aria-checked={!!set.checked}
                  accessibilityLabel={`Complete ${name} set ${i + 1}`}
                  style={setStyles.action}
                  onPress={() => {
                    if (set.checked) {
                      edit(i, { checked: false });
                      return;
                    }
                    const values = { kg: kgValue, reps: repsValue };
                    if (!validSet(values) || (token && !values.reps)) {
                      setInvalid(`Check the values for set ${i + 1}.`);
                      return;
                    }
                    onRest(edit(i, { ...values, checked: true }));
                  }}
                >
                  <Feather
                    name={set.checked ? 'check-square' : 'square'}
                    color={set.checked ? mint : muted}
                    size={22}
                  />
                </Pressable>
              )}
            </View>
            {resting && <RestCountdown key={rest.until} until={rest.until} edit={editRest} />}
          </View>
        );
      })}
      {!!invalid && (
        <Text accessibilityRole="alert" style={s.error}>
          {invalid}
        </Text>
      )}
      <Button
        title="+ Add set"
        onPress={() =>
          setSets([
            ...sets,
            onRest ? emptySet : { kg: sets.at(-1)?.kg ?? '', reps: sets.at(-1)?.reps ?? '' },
          ])
        }
      />
    </View>
  );
}

type EditorProps = {
  title: Panel;
  routine: number;
  lighterPlan?: LighterPlan;
  close: () => void;
  cancel: () => void;
  end?: number;
  setEnd: (time?: number) => void;
  help: string;
  setHelp: (value: string) => void;
  onDraftChange: (dirty: boolean) => void;
  onRoutineCreated?: (name: string) => void;
  renderBody: (content: ReactNode) => ReactNode;
};

function VoiceDock({ onText, close }: { onText: (text: string) => void; close: () => void }) {
  const { t } = useLanguage();
  const { s, ink, line, surface } = useTheme();
  const [offset] = useState(() => new Animated.Value(0));
  const closeControl = useRef<ComponentRef<typeof Pressable>>(null);
  useEffect(() => {
    if (Platform.OS === 'web') closeControl.current?.focus();
    let mounted = true;
    const slide = Animated.timing(offset, {
      toValue: 0,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    });
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (reduced || !mounted) return;
      offset.setValue(12);
      slide.start();
    });
    const preference = AccessibilityInfo.addEventListener('reduceMotionChanged', (reduced) => {
      if (!reduced) return;
      slide.stop();
      offset.setValue(0);
    });
    return () => {
      mounted = false;
      preference.remove();
      slide.stop();
    };
  }, [offset]);
  return (
    <View style={{ overflow: 'hidden' }}>
      <Animated.View
        style={{
          backgroundColor: surface,
          borderColor: line,
          borderTopWidth: 1,
          paddingHorizontal: 16,
          paddingBottom: 12,
          transform: [{ translateY: offset }],
        }}
      >
        <View style={s.row}>
          <Text style={[s.name, s.fill]}>{t('Voice input')}</Text>
          <Pressable
            ref={closeControl}
            accessibilityRole="button"
            accessibilityLabel={t('Close dictation')}
            onPress={close}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Feather name="x" size={20} color={ink} />
          </Pressable>
        </View>
        <Microphone label="Record again" onText={onText} startOnOpen />
      </Animated.View>
    </View>
  );
}


function parseTranscript(value: string, allowRoutine: boolean) {
  const { name, body: text } = allowRoutine ? routineTranscript(value) : { name: undefined, body: value };
  const named = text ? parseWorkout(text, exercises) : undefined;
  return { name, named, unnamed: text && !named ? parseSets(text) : undefined };
}

function RestCountdown({ until, edit }: { until: number; edit: () => void }) {
  const { t } = useLanguage();
  const { s, mint, tint } = useTheme();
  const player = useAudioPlayer(require('../assets/rest-countdown.wav'));
  const [remaining, setRemaining] = useState(() => Math.ceil((until - Date.now()) / 1000));
  useEffect(() => {
    const tick = setInterval(() => {
      const seconds = Math.ceil((until - Date.now()) / 1000);
      setRemaining(seconds);
      if (seconds <= 0) clearInterval(tick);
    }, 250);
    const cueAt = until - 3000;
    const cue = cueAt >= Date.now() ? setTimeout(() => {
      if (AppState.currentState !== 'active' || Date.now() >= until - 2000) return;
      try {
        player.play();
      } catch {
        console.warn('Could not play the rest countdown.');
      }
    }, cueAt - Date.now()) : undefined;
    const listener = AppState.addEventListener('change', (state) => {
      if (state !== 'active' && player.playing) player.pause();
    });
    return () => {
      clearInterval(tick);
      clearTimeout(cue);
      listener.remove();
    };
  }, [player, until]);
  return remaining > 0 ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Rest: ${remaining} seconds remaining. Edit duration`}
      onPress={edit}
      style={[s.row, setStyles.restRow, { backgroundColor: tint }]}
    >
      <Feather name="clock" size={16} color={mint} />
      <Text style={[s.buttonText, s.fill, { color: mint }]}>{t('Rest')}</Text>
      <Text style={[s.buttonText, { color: mint, fontVariant: ['tabular-nums'] }]}>{remaining}s</Text>
      <Feather name="edit-2" size={14} color={mint} />
    </Pressable>
  ) : null;
}

function WorkoutClock({ start, end }: { start: number; end?: number }) {
  const { s } = useTheme();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (end) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [end]);
  return (
    <Text style={[s.copy, { fontVariant: ['tabular-nums'] }]}>
      Workout · {clock(Math.max(0, Math.floor(((end ?? now) - start) / 1000)))}
    </Text>
  );
}

function Editor({ title, routine, lighterPlan, close, cancel, end, setEnd, help, setHelp, onDraftChange, onRoutineCreated, renderBody }: EditorProps) {
  const tonicRequest = useTonicRequest();
  const { t } = useLanguage();
  const { s, mint, muted, ink, inset } = useTheme();
  const workout = title === 'Workout';
  const [start] = useState(Date.now);
  const [rest, setRest] = useState<Rest>();
  const [restSeconds, setRestSeconds] = useState(60);
  const [restEntry, setRestEntry] = useState<string>();
  const restDuration = Number(restEntry);
  const restValid = /^\d+$/.test(restEntry ?? '') && restDuration >= 3 && restDuration <= 600;
  const restUntil = rest ? rest.startedAt + restSeconds * 1000 : 0;
  useEffect(() => {
    if (!rest) return;
    const expiry = setTimeout(() => {
      setRest((current) => current === rest ? undefined : current);
    }, Math.max(0, restUntil - Date.now()));
    return () => clearTimeout(expiry);
  }, [rest, restUntil]);
  function keepRest(move: string, sets: SetRow[]) {
    setRest((current) => current?.move === move && !sets.includes(current.set) ? undefined : current);
  }
  const [renaming, setRenaming] = useState(false);
  const [notes, setNotes] = useState<Record<string, string | undefined>>({});
  const { p, update, token, finishWorkout, saveRoutine, saving, saveError, demoMode } = usePreview();
  const creating = title === 'Create routine';
  const allowRoutine = creating || title === 'Log session';
  const initial = title === 'Edit routine' || workout ? routinesFor(p)[routine] : undefined;
  const originalTemplate = initial && routinePlan(p, initial);
  const template = originalTemplate && lighterPlan ? { ...originalTemplate, plan: lighterPlan } : originalTemplate;
  const [moves, setMoves] = useState(template?.moves ?? []);
  function setRowsFor(move: string) {
    return rows[move] ?? template?.plan?.[move]?.map((target) =>
      lighterPlan && (target.kg != null || target.reps != null) ? { ...emptySet, target } : emptySet) ??
      (template?.moves.includes(move) ? defaults : [emptySet]);
  }
  const [selection, setSelection] = useState<string[]>();
  function finishPicking() {
    if (selection && selection !== moves) {
      invalidateReview();
      setActiveMove(undefined);
      setPrompt('');
      setPrevious(undefined);
      setFilled('');
      if (rest && !selection.includes(rest.move)) setRest(undefined);
      setMoves(selection);
    }
    setSelection(undefined);
  }
  const [rows, setRows] = useState<Record<string, SetRow[]>>({});
  const [text, setText] = useState('');
  const [activeMove, setActiveMove] = useState<string>();
  const [previous, setPrevious] = useState<{
    name: string;
    notes: typeof notes;
    moves: string[];
    rows: Record<string, SetRow[]>;
    activeMove?: string;
  }>();
  const destination = moves.length === 1 ? moves[0] : activeMove;
  const [prompt, setPrompt] = useState('');
  const [filled, setFilled] = useState('');
  const [proposal, setProposal] = useState<ReturnType<typeof planEdits>>();
  const request = useRef<AbortController | null>(null);
  const [interpreting, setInterpreting] = useState(false);
  useLayoutEffect(() => () => request.current?.abort(), []);
  function invalidateReview() {
    request.current?.abort();
    request.current = null;
    setProposal(undefined);
    setInterpreting(false);
  }

  async function interpret(translateOnly = false) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setInterpreting(true);
    setPrompt('');
    setProposal(undefined);
    try {
      if (translateOnly) {
        const { transcript } = await tonicRequest('translate', JSON.stringify({ text }), 'application/json', controller.signal);
        if (typeof transcript !== 'string' || !transcript.trim())
          throw new Error('Could not interpret this workout.');
        if (!controller.signal.aborted) setText(transcript);
      } else {
        const current = Object.fromEntries(moves.map(move => [move, setRowsFor(move)]));
        const result: unknown = await tonicRequest(
          'workout-edits',
          JSON.stringify(editContext(text, current, destination)),
          'application/json',
          controller.signal,
        );
        if (!controller.signal.aborted) setProposal(planEdits(current, result, text));
      }
    } catch (error) {
      if (!controller.signal.aborted)
        setPrompt(error instanceof Error ? error.message : 'Could not interpret this workout.');
    } finally {
      if (request.current === controller) {
        request.current = null;
        setInterpreting(false);
      }
    }
  }
  const needsTranslation = indicText.test(text);
  const transcript = parseTranscript(needsTranslation ? '' : text, allowRoutine);
  const { named, unnamed } = transcript;
  function dictate(value: string, target?: string, confirmed = false) {
    invalidateReview();
    setText(value);
    setFilled('');
    setPrompt('');
    const parsed = value === text ? transcript : parseTranscript(indicText.test(value) ? '' : value, allowRoutine);
    const lift = target ?? destination;
    const result =
      parsed.named ?? (parsed.unnamed && lift ? { [lift]: parsed.unnamed } : undefined);
    if (!result) return;
    const next: Record<string, SetRow[]> = {};
    for (const [move, sets] of Object.entries(result)) {
      const current = setRowsFor(move);
      const merged = mergeSets(current, sets);
      if (!merged) {
        setPrompt(`Log the ${move} set before adding a comment. Nothing changed.`);
        return;
      }
      const overwrite = sets.some(({ position, kg, reps }) => {
        if (!position) return false;
        const row = current[position - 1];
        return row && ((kg && row.kg && kg !== row.kg) || (reps && row.reps && reps !== row.reps));
      });
      if (!confirmed && overwrite) {
        setPrompt(
          `This changes logged ${move} values. Check the transcript and tap Fill sets to apply.`,
        );
        return;
      }
      next[move] = merged;
    }
    if (parsed.name && !name.trim()) setName(parsed.name);
    const names = Object.keys(result);
    applyFill(next, names.length === 1 ? names[0] : undefined,
      Object.entries(result)
        .map(([move, sets]) => {
          if (!sets.length) return `${t(move)} · ${t('Selected')}`;
          if (sets.length > 1) return `${t(move)} · ${sets.length} ${t('sets')}`;
          const position = sets[0].position;
          return `${t(move)} · ${position ? `${t('set')} ${position}` : `1 ${t('set')}`} · ${t('Updated')}`;
        })
        .join(' / '),
    );
  }
  function applyFill(next: Record<string, SetRow[]>, active: string | undefined, message: string) {
    invalidateReview();
    setPrevious({ moves, rows, activeMove, notes, name });
    const updatedNotes = { ...notes };
    const filledRows = { ...rows };
    for (const [move, sets] of Object.entries(next)) {
      filledRows[move] = sets.map((set, i) => {
        if (!set.note) return set;
        updatedNotes[move] = [updatedNotes[move], `Set ${i + 1}: ${set.note}`].filter(Boolean).join('\n');
        return { ...set, note: undefined };
      });
    }
    setNotes(updatedNotes);
    setActiveMove(active);
    setMoves([...new Set([...moves, ...Object.keys(next)])]);
    if (rest) keepRest(rest.move, filledRows[rest.move] ?? []);
    setRows(filledRows);
    setSelection(undefined);
    setPrompt('');
    setError('');
    setFilled(message);
  }
  const [date, setDate] = useState('');
  const running = help === 'run';
  const [km, setKm] = useState('');
  const [minutes, setMinutes] = useState('');
  const [error, setError] = useState('');
  const [name, setName] = useState(initial?.name ?? '');
  const [place, setPlace] = useState<string | null>();
  useEffect(() => {
    if (demoMode || !workout || !circleMobile) return;
    let stopped = false;
    void preciseCirclePermission(false).then(async (allowed) => {
      if (!allowed || stopped || AppState.currentState !== 'active') return;
      const fix = await circleFix(() => stopped);
      if (!stopped && fix.accuracy > 0 && fix.accuracy <= 30) {
        const match = nearbyVenues(fix)[0];
        if (match) setPlace(match.venue.name);
      }
    }).catch(() => {
      if (!stopped && AppState.currentState === 'active') console.warn('Could not detect a nearby workout venue.');
    });
    return () => { stopped = true; };
  }, [workout, demoMode]);
  const locate = !demoMode && Platform.OS !== 'web' && title === 'Log session';
  useEffect(() => {
    if (!locate) return;
    let cancelled = false;
    async function detectPlace() {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted || cancelled || AppState.currentState !== 'active') return null;
      const { coords } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
        mayShowUserSettingsDialog: false,
      });
      if (cancelled || AppState.currentState !== 'active') return null;
      const [address] = await Location.reverseGeocodeAsync(coords);
      return address?.district || address?.city || address?.subregion || null;
    }
    detectPlace().then(
      (result) => { if (!cancelled) setPlace(result); },
      () => { if (!cancelled) setPlace(null); },
    );
    return () => { cancelled = true; };
  }, [locate]);
  const [summarize, setSummarize] = useState(false);
  const [runRecap, setRunRecap] = useState(false);
  const finishing = useRef(false);
  const dirty =
    name !== (initial?.name ?? '') ||
    moves.length !== (template?.moves.length ?? 0) ||
    moves.some((move, index) => move !== template?.moves[index]) ||
    Boolean(text || date || km || minutes || Object.keys(rows).length || Object.values(notes).some(Boolean));
  useEffect(() => onDraftChange(dirty), [dirty, onDraftChange]);
  function enteredSets() {
    return moves.flatMap((lift) =>
      (rows[lift] ?? [])
        .map((set, i) => ({ lift, set, setNumber: i + 1 }))
        .filter(({ set }) => set.checked !== false && (set.kg.trim() || set.reps.trim())),
    );
  }
  async function createRoutine() {
    if (finishing.current || saving) return;
    const entries = enteredSets();
    if (!moves.length || moves.some((lift) => !entries.some((entry) => entry.lift === lift)) ||
        entries.some(({ set }) => !validSet(set))) {
      setError('Enter valid reps or weight for at least one set per exercise.');
      return;
    }
    const plan = workoutTemplate(entries.map(({ lift, set }) => ({
      lift, kg: set.kg ? Number(set.kg) : null, reps: set.reps ? Number(set.reps) : null,
    })));
    setError('');
    finishing.current = true;
    const routineName = name.trim() || moves.join(' + ');
    if (await saveRoutine(routineName, plan)) {
      onRoutineCreated?.(routineName);
      close();
      if (!onRoutineCreated) router.navigate('/routines');
    } else finishing.current = false;
  }
  async function log(updateTemplate?: boolean) {
    if (finishing.current || saving) return;
    const when = date.trim() ? new Date(`${date}T12:00:00`) : new Date(end ?? Date.now());
    if (
      !Number.isFinite(when.getTime()) ||
      (date &&
        (when.toLocaleDateString('sv-SE') !== date ||
          date > new Date().toLocaleDateString('sv-SE')))
    ) {
      setError('Use a valid date in YYYY-MM-DD format, today or earlier.');
      return;
    }
    if (date === new Date().toLocaleDateString('sv-SE')) when.setTime(Date.now());
    const sessionId = uuid.v4();
    const details = {
      name: name.trim() || initial?.name || undefined,
      place: when.toDateString() === new Date().toDateString() && place ? place : undefined,
      dateOnly: !!date && when.toDateString() !== new Date().toDateString(),
    };
    if (running) {
      if (
        ![km, minutes].every((v) => /^\d+(\.\d+)?$/.test(v) && Number(v) > 0) ||
        Number(minutes) > 1440 ||
        Number(km) > 500
      ) {
        setError('Enter positive distance and duration, up to 500 km and 1440 minutes.');
        return;
      }
      update(
        {
          runs: [
            ...(p.runs ?? []),
            {
              sessionId,
              details,
              date: when.toISOString(),
              minutes: Number(minutes),
              km: Number(km),
            },
          ],
        },
        { kind: 'run', id: sessionId, summarize: runRecap },
      );
      close();
      router.navigate('/train');
      return;
    }
    const entries = enteredSets();
    if (token && entries.some(({ set }) => !set.reps)) {
      setError('Enter reps for each set to sync your workout.');
      return;
    }
    if (!entries.length || entries.some(({ set }) => !validSet(set))) {
      setError(
        'Enter weight (up to 1500 kg), reps (1–999), or both for each logged set. Leave skipped sets blank.',
      );
      return;
    }
    setError('');
    if (workout && !lighterPlan && template && updateTemplate === undefined && changedRoutine(template, entries)) {
      setEnd(when.getTime());
      return;
    }
    const exerciseNotes = moves.flatMap((lift) => {
      const note = notes[lift]?.trim();
      return note && entries.some((entry) => entry.lift === lift) ? [{ lift, note }] : [];
    });
    finishing.current = true;
    const saved = await finishWorkout(
      entries.map(({ lift, set, setNumber }, index) => ({
        sessionId,
        details: index === 0 ? {
          ...details,
          durationSeconds: workout ? Math.max(1, Math.floor((when.getTime() - start) / 1000)) : undefined,
          exerciseNotes: exerciseNotes.length ? exerciseNotes : undefined,
        } : undefined,
        lift,
        setNumber,
        kg: set.kg ? Number(set.kg) : null,
        reps: set.reps ? Number(set.reps) : null,
        date: when.toISOString(),
      })),
      sessionId,
      summarize,
      !lighterPlan && updateTemplate ? initial?.name : undefined,
    );
    if (!saved) finishing.current = false;
  }
  const recapChoice = (
    <View style={s.row}>
      <Text style={[s.copy, s.fill]}>
        {t('AI recap · Send metrics and exercise notes to Sarvam after saving')}
      </Text>
      <Switch
        accessibilityLabel={t('AI RECAP')}
        value={running ? runRecap : summarize}
        onValueChange={running ? setRunRecap : setSummarize}
      />
    </View>
  );
  const content = (
    <>
      {workout && !demoMode && <LiveGym p={p} token={token} workoutNearby />}
      {title === 'Log session' && (
        <View style={s.row}>
          <Button
            title="Strength"
            selected={!running}
            onPress={() => {
              setHelp('');
              setError('');
            }}
          />
          <Button
            title="Run"
            selected={running}
            onPress={() => {
              setHelp('run');
              setError('');
            }}
          />
        </View>
      )}
      {help === 'dictate' && (
        <>
          <Field
            label="Workout transcript"
            value={text}
            onChangeText={(value) => {
              invalidateReview();
              setText(value);
              setFilled('');
              setPrompt('');
            }}
            multiline
            placeholder="Bench, first set, 10 reps, note: felt good"
          />
          {!proposal?.rows && !interpreting && <View style={s.wrap}>
            <Button title="Try example" onPress={() => dictate(example)} />
            <Button
              title="Fill sets"
              disabled={!!filled || (!named && !(unnamed && destination))}
              onPress={() => dictate(text, undefined, true)}
            />
            {previous && (
              <Button
                title="Undo fill"
                onPress={() => {
                  invalidateReview();
                  setMoves(previous.moves);
                  setName(previous.name);
                  if (rest) keepRest(rest.move, previous.rows[rest.move] ?? []);
                  setRows(previous.rows);
                  setNotes(previous.notes);
                  setActiveMove(previous.activeMove);
                  setPrompt('');
                  setPrevious(undefined);
                  setFilled('');
                }}
              />
            )}
          </View>}
          {needsTranslation && !interpreting && (
            <>
              <Text style={s.copy}>{t('Translation sends this text to Sarvam. Check the numbers before filling sets.')}</Text>
              <Button title="Translate for set entry" onPress={() => interpret(true)} />
            </>
          )}
          {interpreting ? (
            <Button title="Cancel AI review" onPress={() => request.current?.abort()} />
          ) : title === 'Workout' && !!text.trim() && !filled && moves.length > 0 && (
            <>
              <Text style={s.copy}>{t('AI review sends this transcript and logged set values to Sarvam.')}</Text>
              {proposal?.rows ? (
                <>
                  <Text style={s.label}>{t('AI PREVIEW · NOT APPLIED')}</Text>
                  {proposal.changes.map((change, i) => <Text key={i} style={s.copy}>{change}</Text>)}
                  <View style={s.wrap}>
                    <Button title="Apply edits" active onPress={() => {
                      if (proposal.rows) applyFill(proposal.rows, proposal.active, 'AI edits applied to draft');
                    }} />
                    <Button title="Dismiss" onPress={() => setProposal(undefined)} />
                  </View>
                </>
              ) : (
                <Button title="Review with AI" onPress={() => interpret()} />
              )}
            </>
          )}
          {proposal?.question ? (
            <Text accessibilityLiveRegion="polite" style={s.copy}>{t(proposal.question)}</Text>
          ) : proposal || interpreting ? null : !!prompt ? (
            <Text accessibilityRole="alert" style={s.error}>{t(prompt)}</Text>
          ) : !!filled ? (
            <Text style={[s.copy, { color: mint }]}>{filled}</Text>
          ) : unnamed && !destination ? (
            <>
              <Text style={s.copy}>{t('Which exercise are these sets for?')}</Text>
              <View style={s.wrap}>
                {(moves.length ? moves : exercises).map((move) => (
                  <Button key={move} title={move} onPress={() => dictate(text, move)} />
                ))}
              </View>
            </>
          ) : (
            !!text &&
            !needsTranslation &&
            !named &&
            !unnamed && (
              <Text style={s.error}>
                No changes made. Name the exercise, set number and reps, or give a weight for a
                group of sets.
              </Text>
            )
          )}
          {destination && moves.length > 1 && (
            <Text style={s.copy}>Without an exercise name, sets go to {destination}.</Text>
          )}
        </>
      )}
      {!workout && <Field
        label={title === 'Log session' ? 'Session name' : creating ? 'Routine name' : 'Workout name'}
        value={name}
        placeholder={running ? 'Morning run' : 'e.g. Friday full body'}
        onChangeText={(value) => {
          setName(value);
          setPrevious(undefined);
        }}
      />}
      {locate && (!date || date === new Date().toLocaleDateString('sv-SE')) && (
        <View style={s.row}>
          <Feather name="map-pin" size={16} color={muted} />
          <Text style={[s.copy, s.fill]}>
            {place === undefined ? 'Finding area…' : place === null ? 'Location unavailable' : place || 'Location omitted'}
          </Text>
          {!!place && <Button title="Remove" onPress={() => setPlace('')} />}
        </View>
      )}
      {title === 'Log session' && (
        <>
          <Field
            label="Date (blank for today)"
            placeholder="YYYY-MM-DD"
            value={date}
            onChangeText={setDate}
          />
        </>
      )}
      {running ? (
        <>
          <Field label="Distance (km)" keyboardType="decimal-pad" value={km} onChangeText={setKm} />
          <Field
            label="Duration (minutes)"
            keyboardType="decimal-pad"
            value={minutes}
            onChangeText={setMinutes}
          />
        </>
      ) : (
        <>
          {title !== 'Log session' && (
            <View style={s.wrap}>
              <Button
                title={help === 'coach' ? 'Hide coach' : 'Ask coach'}
                onPress={() => {
                  setHelp(help === 'coach' ? '' : 'coach');
                }}
              />
              <Button
                title={help === 'machine' ? 'Hide equipment' : 'Identify machine'}
                onPress={() => setHelp(help === 'machine' ? '' : 'machine')}
              />
            </View>
          )}
          {help === 'coach' && <Chat coach moves={moves} />}
          {help === 'machine' && <Equipment />}
          {moves.map((move) => (
            <Exercise
              name={move}
              key={move}
              sets={setRowsFor(move)}
              plan={lighterPlan ? undefined : template?.plan?.[move]}
              onRest={workout ? (set) => setRest({ move, set, startedAt: Date.now() }) : undefined}
              rest={rest?.move === move ? { ...rest, until: restUntil } : undefined}
              editRest={() => setRestEntry(String(restSeconds))}
              note={notes[move]}
              onNote={creating ? undefined : (note) => {
                setPrevious(undefined);
                setNotes((current) => ({ ...current, [move]: note }));
              }}
              setSets={(next) => {
                keepRest(move, next);
                invalidateReview();
                setActiveMove(move);
                setPrompt('');
                setPrevious(undefined);
                setFilled('');
                setRows((current) => ({ ...current, [move]: next }));
              }}
            />
          ))}
          <View style={{ gap: 4 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Add exercises')}
              aria-expanded={!!selection}
              onPress={() => selection ? finishPicking() : setSelection(moves)}
              style={[s.button, s.row]}
            >
              <Feather name="plus" size={18} color={mint} />
              <Text style={[s.buttonText, s.fill]}>{t('Add exercises')}</Text>
              {selection && <Text style={s.copy}>{selection.length} selected</Text>}
              <Feather name={selection ? 'chevron-up' : 'chevron-down'} size={18} color={ink} />
            </Pressable>
            {selection && (
              <View style={{ backgroundColor: inset, padding: 10, borderRadius: 12 }}>
                <ScrollView
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                  style={{ maxHeight: 240 }}
                >
                  {exercises.map((move) => {
                    const checked = selection.includes(move);
                    return (
                      <Pressable
                        key={move}
                        accessibilityRole="checkbox"
                        accessibilityLabel={move}
                        aria-checked={checked}
                        style={[s.row, { minHeight: 56 }]}
                        onPress={() => setSelection(toggle(selection, move))}
                      >
                        <ExerciseThumbnail name={move} />
                        <Text style={[s.copy, s.fill]}>{t(move)}</Text>
                        <Feather
                          name={checked ? 'check-square' : 'square'}
                          color={checked ? mint : muted}
                          size={19}
                        />
                      </Pressable>
                    );
                  })}
                </ScrollView>
                <Button title="Done selecting" active onPress={finishPicking} />
              </View>
            )}
          </View>
        </>
      )}
      {allowRoutine && !running && (
        <>
          <Text style={s.copy}>{t('Save exercises and sets as a reusable plan without logging a workout.')}</Text>
          {creating && !!(error || saveError) && (
            <Text accessibilityRole="alert" style={s.error}>{error || saveError}</Text>
          )}
          <Button
            title={creating ? 'Save routine' : 'Save as routine'}
            active={creating}
            disabled={saving || !!selection || help === 'dictate'}
            onPress={createRoutine}
          />
        </>
      )}
      {(title === 'Workout' || title === 'Log session') && (
        <>
          {!workout && recapChoice}
          {workout ? <Button title="Cancel workout" onPress={cancel} /> : <>
          {!!(error || saveError) && <Text accessibilityRole="alert" style={s.error}>{error || saveError}</Text>}
          <Button
            title={running ? 'Review on Train' : saving ? 'Saving…' : 'Finish workout'}
            disabled={saving || (!running && !!selection)}
            active
            onPress={() => log()}
          />
          </>}
        </>
      )}
    </>
  );
  return (
    <>
      {workout && (
        <View style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 4 }}>
          <View style={s.row}>
            {renaming ? (
              <TextInput
                autoFocus
                accessibilityLabel="Workout name"
                value={name}
                onChangeText={setName}
                onBlur={() => {
                  setName(name.trim() || initial?.name || 'Workout');
                  setRenaming(false);
                }}
                style={[s.input, s.fill]}
              />
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Rename workout: ${name}`}
                disabled={!!end}
                onPress={() => setRenaming(true)}
                style={[s.row, s.fill, { minHeight: 44 }]}
              >
                <Text accessibilityRole="header" numberOfLines={1} style={[s.title, { flexShrink: 1 }]}>
                  {name}
                </Text>
                {!end && <Feather name="edit-2" size={16} color={muted} />}
              </Pressable>
            )}
            {!end && <Button
              title={saving ? 'Saving…' : 'Finish'}
              accessibilityLabel="Finish workout"
              active
              disabled={saving || !!selection || interpreting || !!proposal || help === 'dictate'}
              onPress={() => log()}
            />}
          </View>
          {!end && recapChoice}
          {lighterPlan && <Text style={s.label}>{t('Lighter workout · Saved routine unchanged')}</Text>}
          <View style={[s.row, { flexWrap: 'wrap', justifyContent: 'space-between' }]}>
            <WorkoutClock start={start} end={end} />
            {!end && restEntry === undefined && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Rest duration: ${restSeconds} seconds`}
                onPress={() => setRestEntry(String(restSeconds))}
                style={[s.row, { minHeight: 44 }]}
              >
                <Text style={s.copy}>{t('Rest')} · {restSeconds}s</Text>
                <Feather name="edit-2" size={14} color={muted} />
              </Pressable>
            )}
          </View>
          {!!place && (
            <View style={s.row}>
              <Feather name="map-pin" size={16} color={muted} />
              <Text numberOfLines={1} style={[s.copy, s.fill]}>{place}</Text>
            </View>
          )}
          {!end && restEntry !== undefined && (
            <View style={{ gap: 8 }}>
              <Field
                label="Rest duration (3–600 seconds)"
                autoFocus
                selectTextOnFocus
                keyboardType="number-pad"
                maxLength={3}
                value={restEntry}
                onChangeText={setRestEntry}
              />
              <View style={[s.row, { flexWrap: 'wrap' }]}>
                <Button title="Apply to all sets" active disabled={!restValid} onPress={() => {
                  if (!restValid) return;
                  setRestSeconds(restDuration);
                  setRestEntry(undefined);
                }} />
                <Button title="Cancel" onPress={() => setRestEntry(undefined)} />
              </View>
            </View>
          )}
          {!!(error || saveError) && <Text accessibilityRole="alert" style={s.error}>{error || saveError}</Text>}
        </View>
      )}
      {end ? (
        <View style={{ padding: 16, gap: 12 }}>
          <Text style={s.name}>Update {initial?.name}?</Text>
          <Text style={s.copy}>Your exercises or set counts changed. Updating replaces the routine with just the sets you logged.</Text>
          <Button title="Save values only" active disabled={saving} onPress={() => log(false)} />
          <Button title="Update template" disabled={saving} onPress={() => log(true)} />
          <Button title="Keep editing" disabled={saving} onPress={() => setEnd(undefined)} />
        </View>
      ) : renderBody(content)}
      {help === 'dictate' && <VoiceDock onText={dictate} close={() => {
        invalidateReview();
        setHelp('');
      }} />}
    </>
  );
}

function Chat({ coach, moves = [], comeback = false }: { coach: boolean; moves?: string[]; comeback?: boolean }) {
  const { language, t } = useLanguage();
  const tonicRequest = useTonicRequest();
  const { s, mint, muted, ink, line, tint, inset, onMint } = useTheme();
  const { p } = usePreview();
  const [text, setText] = useState('');
  const [messages, setMessages] = useState<{ role: string; text: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [speak, setSpeak] = useState(false);
  const thread = useRef<ComponentRef<typeof ScrollView>>(null);
  const [spokenReply, setSpokenReply] = useState('');
  useSpokenReply(spokenReply, setError);
  async function send() {
    const conversation = [...messages, { role: 'user', text: text.trim() }];
    if (!coach) {
      setMessages(conversation);
      setText('');
      return;
    }
    setSpokenReply('');
    setBusy(true);
    setError('');
    try {
      const { reply } = await tonicRequest(
        'chat',
        JSON.stringify({
          conversation: comeback ? [{
            role: 'user',
            text: 'Help me ease back into gym training. Ask what got in the way if unclear. Suggest a manageable next step or a shorter version using familiar exercises without increasing intensity. Rest is valid. Never assume I missed training just because I did not log it.',
          }, ...conversation.slice(-6)] : conversation.slice(-7),
          goals: p.goals,
          split: p.split,
          exercises: moves,
        }),
      );
      if (typeof reply !== 'string' || !reply.trim()) throw new Error('Empty reply. Please retry.');
      setMessages([...conversation, { role: 'coach', text: reply }]);
      setText('');
      if (speak) setSpokenReply(reply);
    } catch (e) {
      setError(
        e instanceof TypeError
          ? 'Couldn’t connect. Please try again.'
          : e instanceof Error
            ? e.message
            : 'Chat failed.',
      );
    } finally {
      setBusy(false);
    }
  }
  if (coach)
    return (
      <View style={{ gap: 10 }}>
        {comeback && <Text style={s.copy}>{t('Tonic AI gets what you type or dictate, your training goals and split, and the exercise names if you picked a routine. Check suggestions before training.')}</Text>}
        <View style={s.row}>
          <Feather name="volume-2" size={17} color={mint} />
          <Text style={[s.copy, s.fill]}>{t('Spoken replies')} · {languages[language]}</Text>
          <Switch
            accessibilityLabel={t('Spoken replies')}
            disabled={busy}
            value={speak}
            trackColor={{ true: mint, false: line }}
            thumbColor="#fff"
            onValueChange={(enabled) => {
              if (!enabled) setSpokenReply('');
              setSpeak(enabled);
            }}
          />
        </View>
        {!messages.length && !busy ? (
          <View style={s.wrap}>
            {(comeback
              ? ['I only have 20 minutes.', 'Work keeps getting in the way.', 'How can I ease back in after a break?']
              : ['How’s my split?', 'What can I swap?', 'How long should I rest?']).map((question) => (
              <Pressable
                key={question}
                accessibilityRole="button"
                onPress={() => setText(t(question))}
                style={({ pressed }) => ({
                  borderWidth: 1,
                  borderColor: line,
                  borderRadius: 20,
                  paddingHorizontal: 12,
                  minHeight: 44,
                  justifyContent: 'center',
                  backgroundColor: pressed ? tint : undefined,
                })}
              >
                <Text style={{ color: mint, fontSize: 13 }}>{t(question)}</Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <ScrollView
            ref={thread}
            nestedScrollEnabled
            style={{ maxHeight: 190 }}
            contentContainerStyle={{ gap: 8 }}
            onContentSizeChange={() => thread.current?.scrollToEnd()}
          >
            {messages.map((msg, i) => (
              <View
                key={i}
                style={{
                  padding: 11,
                  borderRadius: 15,
                  maxWidth: '90%',
                  alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
                  backgroundColor: msg.role === 'user' ? tint : inset,
                }}
              >
                <Text style={s.copy}>{msg.text}</Text>
              </View>
            ))}
            {busy && <Text style={s.copy}>{t('Thinking…')}</Text>}
          </ScrollView>
        )}
        {!!error && <Text style={s.error}>{t(error)}</Text>}
        {busy ? (
          <Text style={s.copy}>{text}</Text>
        ) : (
          <Microphone
            label="Speak to Tonic"
            onText={setText}
            onQuestionStart={() => setSpokenReply('')}
          >
            <TextInput
              accessibilityLabel={t('Ask Tonic')}
              value={text}
              onChangeText={setText}
              placeholder={t('Ask Tonic…')}
              placeholderTextColor={muted}
              returnKeyType="send"
              onSubmitEditing={() => {
                if (text.trim()) void send();
              }}
              style={{ flex: 1, minWidth: 0, color: ink, fontSize: 16, padding: 12 }}
            />
            {!!text.trim() && (
              <Pressable
                accessibilityLabel={t('Send to coach')}
                accessibilityRole="button"
                onPress={send}
                style={{
                  width: 44, height: 44, borderRadius: 22, backgroundColor: mint,
                  alignItems: 'center', justifyContent: 'center',
                }}
              >
                <Feather name="arrow-up" size={19} color={onMint} />
              </Pressable>
            )}
          </Microphone>
        )}
        <Text style={{ fontSize: 12, lineHeight: 18, color: muted }}>
          {t('Sends chat, goals, split and exercises to Sarvam.')}
        </Text>
      </View>
    );
  return (
    <>
      <Text style={s.label}>ARJUN S. / WORKOUT INVITE</Text>
      <View style={[s.card, { alignSelf: 'flex-start', maxWidth: '90%' }]}>
        <Text style={s.copy}>Hey! Want to train together at Indiranagar at 7?</Text>
      </View>
      {messages.map((msg, i) => (
        <View key={i} style={[s.card, { alignSelf: 'flex-end', backgroundColor: tint }]}>
          <Text style={s.copy}>{msg.text}</Text>
        </View>
      ))}
      <View style={s.wrap}>
        {['Count me in', 'Another day'].map((reply) => (
          <Button key={reply} title={reply} onPress={() => setText(reply)} />
        ))}
      </View>
      <Field label="Reply" value={text} onChangeText={setText} placeholder="Type a message…" />
      <Button active title="Preview message" disabled={!text.trim()} onPress={send} />
    </>
  );
}

export function Sheet({
  title,
  routine,
  session,
  lighterPlan,
  startLighterWorkout,
  onRoutineCreated,
  close,
}: {
  title: Panel;
  routine: number;
  session?: Session;
  lighterPlan?: LighterPlan;
  startLighterWorkout: (routine: number, plan: LighterPlan) => void;
  onRoutineCreated?: (name: string) => void;
  close: () => void;
}) {
  const { t } = useLanguage();
  const { s, mint, ink, surface, onMint, scrim } = useTheme();
  const { open, saving, p, demoMode } = usePreview();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const closeControl = useRef<ComponentRef<typeof Pressable>>(null);
  const micControl = useRef<ComponentRef<typeof Pressable>>(null);
  const wasExpanded = useRef(false);
  const [help, setHelp] = useState('');
  const [draft, setDraft] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const discardDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const popup = discardDialog.current;
    if (!popup || !confirmClose) return;
    popup.showModal();
    return () => popup.close();
  }, [confirmClose]);
  const [end, setEnd] = useState<number>();
  const workout = title === 'Workout';
  const editor = ['Workout', 'Log session', 'Create routine', 'Edit routine'].includes(title);
  const canDictate = editor && (Platform.OS !== 'android' || title !== 'Edit routine');
  const expanded = help === 'dictate';
  useEffect(() => {
    if (Platform.OS === 'web' && !expanded && wasExpanded.current) micControl.current?.focus();
    wasExpanded.current = expanded;
  }, [expanded]);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    closeControl.current?.focus();
    return () => element.close();
  }, []);
  function closeSheet() {
    dialog.current?.close();
    close();
  }
  function keepWorkout() {
    const element = dialog.current;
    discardDialog.current?.close();
    if (element && !element.contains(element.ownerDocument.activeElement)) {
      micControl.current?.focus();
    }
    setConfirmClose(false);
  }
  function requestClose() {
    if (saving) return;
    if (workout && confirmClose) return keepWorkout();
    if (end) return setEnd(undefined);
    if (workout || draft) setConfirmClose(true);
    else closeSheet();
  }
  function renderBody(content: ReactNode) {
    return (
      <ScrollView
        ref={scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          s.body,
          session && { gap: 20, paddingBottom: 24 },
          canDictate && !expanded && { paddingBottom: 90 },
        ]}
      >
        {['Inbox', 'Edit routine', 'Edit records'].includes(title) && (
          <Text style={s.label}>{t('PREVIEW · NOT SAVED')}</Text>
        )}
        {content}
        {['Edit routine', 'Edit records'].includes(title) && (
          <Button title="Done" active onPress={closeSheet} />
        )}
      </ScrollView>
    );
  }
  const confirmation = workout && confirmClose && (
    <View style={{ backgroundColor: surface, borderRadius: 16, padding: 20, gap: 16, width: '100%', maxWidth: 340 }}>
      <Text accessibilityRole="alert" style={s.name}>{t('Discard workout?')}</Text>
      <View style={[s.row, { flexWrap: 'wrap', justifyContent: 'flex-end' }]}>
        <Button title="Go back" active onPress={keepWorkout} />
        <Button title="Discard" onPress={closeSheet} />
      </View>
    </View>
  );
  const sheet = (
    <View
      style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end', backgroundColor: scrim }]}
      pointerEvents={saving ? 'none' : 'auto'}
      accessibilityViewIsModal
    >
      {!workout && <Pressable
        accessible={false}
        tabIndex={-1}
        importantForAccessibility="no"
        style={StyleSheet.absoluteFill}
        onPress={requestClose}
      />}
      <View
        style={[
          {
            backgroundColor: surface,
            height: workout ? '100%' : undefined,
            maxHeight: workout ? '100%' : '92%',
            borderTopLeftRadius: workout ? 0 : 24,
            borderTopRightRadius: workout ? 0 : 24,
          },
          Platform.OS === 'web' && { alignSelf: 'center', width: '100%', maxWidth: workout ? 600 : 520 },
        ]}
      >
        {!workout && <View style={[s.row, { paddingHorizontal: session ? 20 : 16, paddingTop: session ? 8 : 16 }]}>
          <Text accessibilityRole="header" style={[session ? s.label : s.title, s.fill]}>
            {t(title)}
          </Text>
          <Pressable
            ref={closeControl}
            accessibilityLabel={t('Close')}
            accessibilityRole="button"
            onPress={requestClose}
            style={{ padding: session ? 12 : 10 }}
          >
            <Feather name="x" size={24} color={ink} />
          </Pressable>
        </View>}
        {!workout && confirmClose && (
          <View style={{ padding: 16, gap: 8 }}>
            <Text accessibilityRole="alert" style={s.copy}>
              {t('Close and discard what you entered?')}
            </Text>
            <View style={[s.row, { flexWrap: 'wrap' }]}>
              <Button title="Keep editing" active onPress={() => setConfirmClose(false)} />
              <Button title="Discard and close" onPress={closeSheet} />
            </View>
          </View>
        )}
        {editor ? (
          <Editor
            onRoutineCreated={onRoutineCreated}
            title={title}
            routine={routine}
            lighterPlan={lighterPlan}
            close={closeSheet}
            cancel={requestClose}
            end={end}
            setEnd={setEnd}
            help={help}
            setHelp={setHelp}
            onDraftChange={setDraft}
            renderBody={renderBody}
          />
        ) : renderBody(
          session ? (
            <SessionDetails session={session} />
          ) : title === 'Inbox' || title === 'Ask coach' ? (
            <Chat coach={title === 'Ask coach'} />
          ) : title === 'Edit records' ? (
            <RecordEditor />
          ) : title === 'Sleep check-in' ? (
            <RecoveryCheckIn close={closeSheet} start={startLighterWorkout} />
          ) : title === 'Get back into training' ? (
            <RecoveryCheckIn comeback close={closeSheet} start={startLighterWorkout}
              chat={(moves) => <Chat coach comeback moves={moves} />} reminder={<SoloWorkoutReminder />} />
          ) : title === 'Start workout' ? (
            <>
              {routinesFor(p).map((r, i) => (
                <Button key={r.name} title={r.name} translateTitle={!p.templates?.[r.name]} onPress={() => open('Workout', i)} />
              ))}
              <Button active title="+ Create routine" onPress={() => open('Create routine')} />
              {(demoMode || Platform.OS === 'android') && (
                <Button title="Start a run" icon="activity" outlined onPress={() => {
                  closeSheet();
                  router.push('/run-helper');
                }} />
              )}
            </>
          ) : title === 'Equipment' ? <Equipment /> : null,
        )}
        {canDictate && !expanded && !end && help !== 'run' && (
          <Pressable
            ref={micControl}
            accessibilityRole="button"
            accessibilityLabel={t('Record workout')}
            onPress={() => {
              setHelp('dictate');
              scroll.current?.scrollTo({ y: 0, animated: false });
            }}
            style={({ pressed }) => ({
              position: 'absolute',
              bottom: 18,
              right: 18,
              width: 56,
              height: 56,
              borderRadius: 28,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: mint,
              opacity: pressed ? 0.8 : 1,
              boxShadow: '0 4px 14px #0006',
            })}
          >
            <Feather name="mic" size={25} color={onMint} />
          </Pressable>
        )}
      </View>
    </View>
  );
  if (Platform.OS !== 'web' && (title === 'Sleep check-in' || title === 'Get back into training')) {
    return <Modal transparent onRequestClose={requestClose}>{sheet}</Modal>;
  }
  if (Platform.OS !== 'web') return (
    <>
      {sheet}
      {confirmation && (
        <Modal transparent onRequestClose={keepWorkout}>
          <View style={{ flex: 1, backgroundColor: scrim, alignItems: 'center', justifyContent: 'center', padding: 16 }}>
            {confirmation}
          </View>
        </Modal>
      )}
    </>
  );
  return (
    <dialog
      ref={dialog}
      aria-label={t(title)}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        requestClose();
      }}
      style={{
        width: '100%',
        height: '100%',
        maxWidth: 'none',
        maxHeight: 'none',
        margin: 'auto',
        padding: 0,
        border: 0,
        background: 'transparent',
      }}
    >
      {sheet}
      {confirmation && (
        <dialog
          ref={discardDialog}
          aria-label={t('Discard workout?')}
          style={{ width: 'min(340px, 90%)', padding: 0, border: 0, borderRadius: 16 }}
        >
          {confirmation}
        </dialog>
      )}
    </dialog>
  );
}
