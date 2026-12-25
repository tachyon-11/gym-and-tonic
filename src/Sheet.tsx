import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Microphone, tonicRequest, useSpokenReply } from './Tonic';
import { Equipment } from './Equipment';
import { uuid } from 'expo';
import { SessionDetails } from './SessionDetails';
import type { Session } from './history';
import { exercises, mergeSets, parseSets, parseWorkout, validSet, type SetRow } from './sets';
import {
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
import { type Panel, routinePlan, routines, usePreview } from './preview';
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
const setStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  number: { width: 30, textAlign: 'center' },
  cell: { width: 0, minWidth: 0, flex: 1, paddingHorizontal: 6, textAlign: 'center' },
  action: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center' },
});

function Exercise({
  name,
  sets,
  plan,
  setSets,
}: {
  name: string;
  sets: SetRow[];
  plan?: { kg: number | null; reps: number | null }[];
  setSets: (sets: SetRow[]) => void;
}) {
  const { s, mint, muted, danger } = useTheme();
  function edit(index: number, patch: Partial<SetRow>) {
    setSets(sets.map((set, i) => (i === index ? { ...set, ...patch } : set)));
  }
  return (
    <View style={s.card}>
      <Text style={s.name}>{name}</Text>
      <View style={setStyles.row}>
        <Text style={[s.label, setStyles.number]}>SET</Text>
        <Text style={[s.label, setStyles.cell]}>KG</Text>
        <Text style={[s.label, setStyles.cell]}>REPS</Text>
        <View style={{ width: 96 }} />
      </View>
      {sets.map((set, i) => (
        <View key={i} style={{ gap: 6 }}>
          <View style={setStyles.row}>
            <Text style={[s.copy, setStyles.number]}>{i + 1}</Text>
            <TextInput
              accessibilityLabel={`${name} set ${i + 1} kg`}
              value={set.kg}
              onChangeText={(kg) => edit(i, { kg })}
              keyboardType="decimal-pad"
              placeholder={plan?.[i]?.kg?.toString() ?? '—'}
              placeholderTextColor={muted}
              style={[s.input, setStyles.cell]}
            />
            <TextInput
              accessibilityLabel={`${name} set ${i + 1} reps`}
              keyboardType="number-pad"
              value={set.reps}
              placeholder={plan?.[i]?.reps?.toString() ?? '—'}
              placeholderTextColor={muted}
              onChangeText={(reps) => edit(i, { reps })}
              style={[s.input, setStyles.cell]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Comment on ${name} set ${i + 1}`}
              style={setStyles.action}
              onPress={() => edit(i, { note: set.note === '' ? undefined : (set.note ?? '') })}
            >
              <Feather
                name="message-square"
                color={set.note !== undefined ? mint : muted}
                size={18}
              />
            </Pressable>
            <Pressable
              style={setStyles.action}
              accessibilityRole="button"
              accessibilityLabel={`Delete ${name} set ${i + 1}`}
              onPress={() => setSets(sets.filter((_, index) => index !== i))}
            >
              <Feather name="trash-2" color={danger} size={18} />
            </Pressable>
          </View>
          {set.note !== undefined && (
            <TextInput
              accessibilityLabel={`${name} set ${i + 1} comment`}
              value={set.note}
              onChangeText={(note) => edit(i, { note })}
              multiline
              placeholder="How did this set feel? e.g. Rep 8 was slow"
              placeholderTextColor={muted}
              style={s.input}
            />
          )}
        </View>
      ))}
      <Button
        title="+ Add set"
        onPress={() =>
          setSets([...sets, { kg: sets.at(-1)?.kg ?? '', reps: sets.at(-1)?.reps ?? '' }])
        }
      />
    </View>
  );
}

type EditorProps = {
  title: Panel;
  routine: number;
  close: () => void;
  help: string;
  setHelp: (value: string) => void;
  onDraftChange: (dirty: boolean) => void;
};

function parseTranscript(text: string) {
  const named = text ? parseWorkout(text, exercises) : undefined;
  return { named, unnamed: text && !named ? parseSets(text) : undefined };
}

function Editor({ title, routine, close, help, setHelp, onDraftChange }: EditorProps) {
  const { s, mint } = useTheme();
  const { p, update } = usePreview();
  const initial = title === 'Edit routine' || title === 'Workout' ? routines[routine] : undefined;
  const template = initial && routinePlan(p, initial);
  const [moves, setMoves] = useState(template?.moves ?? []);
  function setRowsFor(move: string) {
    return rows[move] ?? template?.plan?.[move]?.map(() => emptySet) ?? defaults;
  }
  const [picking, setPicking] = useState(!initial);
  const [rows, setRows] = useState<Record<string, SetRow[]>>({});
  const [text, setText] = useState('');
  const [previous, setPrevious] = useState<{ moves: string[]; rows: Record<string, SetRow[]> }>();
  const [filled, setFilled] = useState('');
  const transcript = parseTranscript(text);
  const { named, unnamed } = transcript;
  function dictate(value: string, target?: string) {
    setText(value);
    setFilled('');
    const parsed = value === text ? transcript : parseTranscript(value);
    const name = target ?? (moves.length === 1 ? moves[0] : undefined);
    const result =
      parsed.named ?? (parsed.unnamed && name ? { [name]: parsed.unnamed } : undefined);
    if (!result) return;
    setPrevious({ moves, rows });
    setMoves([...new Set([...moves, ...Object.keys(result)])]);
    const next = { ...rows };
    for (const [move, sets] of Object.entries(result)) {
      next[move] = mergeSets(moves.includes(move) ? setRowsFor(move) : [], sets);
    }
    setRows(next);
    setPicking(false);
    setError('');
    setFilled(
      Object.entries(result)
        .map(([move, sets]) => `${move} · ${sets.length} sets`)
        .join(' / '),
    );
  }
  const [date, setDate] = useState('');
  const running = help === 'run';
  const [km, setKm] = useState('');
  const [minutes, setMinutes] = useState('');
  const [effort, setEffort] = useState('');
  const [error, setError] = useState('');
  const [name, setName] = useState(initial?.name ?? '');
  const [place, setPlace] = useState('');
  const [comment, setComment] = useState('');
  const [summarize, setSummarize] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const dirty =
    name !== (initial?.name ?? '') ||
    !!place ||
    !!comment ||
    moves.length !== (template?.moves.length ?? 0) ||
    moves.some((move, index) => move !== template?.moves[index]) ||
    Boolean(text || date || km || minutes || effort || Object.keys(rows).length);
  useEffect(() => onDraftChange(dirty), [dirty, onDraftChange]);
  function log() {
    const when = date.trim() ? new Date(`${date}T12:00:00`) : new Date();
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
      name: name.trim() || undefined,
      place: place.trim() || undefined,
      comment: comment.trim() || undefined,
      dateOnly: !!date && when.toDateString() !== new Date().toDateString(),
    };
    if ((running || effort) && !/^(?:[1-9]|10)$/.test(effort)) {
      setError('Rate your session effort from 1 to 10.');
      return;
    }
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
              effort: Number(effort),
            },
          ],
        },
        { kind: 'run', id: sessionId, summarize },
      );
      close();
      router.navigate('/');
      return;
    }
    const entries = moves.flatMap((lift) =>
      (rows[lift] ?? [])
        .map((set, i) => ({ lift, set, setNumber: i + 1 }))
        .filter(({ set }) => set.kg.trim() || set.reps.trim() || set.note?.trim()),
    );
    if (!entries.length || entries.some(({ set }) => !validSet(set) || !set.reps)) {
      setError('Enter 1–999 reps. Leave weight blank for bodyweight.');
      return;
    }
    update(
      {
        history: [
          ...p.history,
          ...entries.map(({ lift, set, setNumber }, index) => ({
            sessionId,
            details: index === 0 ? details : undefined,
            lift,
            setNumber,
            effort: effort ? Number(effort) : undefined,
            note: set.note?.trim() || undefined,
            kg: set.kg ? Number(set.kg) : null,
            reps: set.reps ? Number(set.reps) : null,
            date: when.toISOString(),
          })),
        ],
      },
      { kind: 'workout', sets: entries.length, id: sessionId, summarize, routine: initial?.name },
    );
    close();
    router.navigate('/progress');
  }
  return (
    <>
      {title === 'Log session' && (
        <View style={s.row}>
          <Button
            title="Strength"
            active={!running}
            onPress={() => {
              setHelp('');
              setError('');
            }}
          />
          <Button
            title="Run"
            active={running}
            onPress={() => {
              setHelp('run');
              setError('');
            }}
          />
        </View>
      )}
      {help === 'dictate' && (
        <>
          <Microphone label="Record workout" onText={dictate} />
          <Field
            label="Workout transcript"
            value={text}
            onChangeText={(value) => {
              setText(value);
              setFilled('');
            }}
            multiline
            placeholder="Bench, first set, 10 reps, note: felt good"
          />
          <View style={s.wrap}>
            <Button title="Try example" onPress={() => dictate(example)} />
            <Button
              title="Fill sets"
              disabled={!!filled || (!named && !(unnamed && moves.length === 1))}
              onPress={() => dictate(text)}
            />
            {previous && (
              <Button
                title="Undo fill"
                onPress={() => {
                  setMoves(previous.moves);
                  setRows(previous.rows);
                  setPrevious(undefined);
                  setFilled('');
                }}
              />
            )}
          </View>
          {!!filled ? (
            <Text style={[s.copy, { color: mint }]}>{filled}</Text>
          ) : unnamed && moves.length !== 1 ? (
            <>
              <Text style={s.copy}>Which exercise are these sets for?</Text>
              <View style={s.wrap}>
                {(moves.length ? moves : exercises).map((move) => (
                  <Button key={move} title={move} onPress={() => dictate(text, move)} />
                ))}
              </View>
            </>
          ) : (
            !!text &&
            !named &&
            !unnamed && (
              <Text style={s.error}>
                No changes made. Name the exercise, set number and reps, or give a weight for a
                group of sets.
              </Text>
            )
          )}
        </>
      )}
      <Pressable
        accessibilityRole="button"
        aria-expanded={detailsOpen}
        style={[s.row, { minHeight: 48 }]}
        onPress={() => setDetailsOpen(!detailsOpen)}
      >
        <Text style={[s.name, s.fill]}>{name || 'Session details'}</Text>
        <Feather name={detailsOpen ? 'chevron-up' : 'chevron-down'} size={20} color={mint} />
      </Pressable>
      {detailsOpen && (
        <>
          <Field
            label={title === 'Log session' ? 'Session name' : 'Workout name'}
            value={name}
            placeholder={running ? 'Morning run' : 'e.g. Friday full body'}
            onChangeText={setName}
          />
          {(title === 'Log session' || title === 'Workout') && (
            <Field label="Place" placeholder="Gym or park" value={place} onChangeText={setPlace} />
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
          {title !== 'Log session' && detailsOpen && (
            <View style={s.wrap}>
              <Button
                title={help === 'coach' ? 'Hide coach' : 'Ask coach'}
                onPress={() => {
                  setHelp(help === 'coach' ? '' : 'coach');
                }}
              />
              <Button
                title="Identify machine"
                onPress={() => setHelp(help === 'machine' ? '' : 'machine')}
              />
            </View>
          )}
          {help === 'coach' && <Chat coach moves={moves} />}
          {help === 'machine' && <Equipment />}
          <Button
            title={picking ? `Done · ${moves.length} selected` : '+ Add exercises'}
            onPress={() => setPicking(!picking)}
          />
          {picking && (
            <Choices
              items={exercises}
              selected={moves}
              pick={(move) => {
                setPrevious(undefined);
                setFilled('');
                setMoves(toggle(moves, move));
              }}
            />
          )}
          {moves.map((move) => (
            <Exercise
              name={move}
              key={move}
              sets={setRowsFor(move)}
              plan={template?.plan?.[move]}
              setSets={(next) => {
                setPrevious(undefined);
                setFilled('');
                setRows((current) => ({ ...current, [move]: next }));
              }}
            />
          ))}
        </>
      )}
      {(title === 'Workout' || title === 'Log session') && (
        <>
          {(running || detailsOpen) && (
            <Field
              label="Effort · 1–10"
              keyboardType="number-pad"
              value={effort}
              onChangeText={setEffort}
              placeholder={running ? 'Required' : 'Optional · defaults to 6'}
            />
          )}
          {detailsOpen && (
            <>
              <Field
                label="Session comment"
                multiline
                value={comment}
                onChangeText={setComment}
                placeholder="How did it feel?"
              />
              <View style={s.row}>
                <Text style={[s.copy, s.fill]}>
                  AI recap · Send metrics and comments to Sarvam after saving
                </Text>
                <Switch
                  accessibilityLabel="AI recap"
                  value={summarize}
                  onValueChange={setSummarize}
                />
              </View>
            </>
          )}
          {!!error && <Text style={s.error}>{error}</Text>}
          <Button title="Review workout" active onPress={log} />
        </>
      )}
    </>
  );
}

function Chat({ coach, moves = [] }: { coach: boolean; moves?: string[] }) {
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
          conversation: conversation.slice(-7),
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
        <View style={s.row}>
          <Feather name="volume-2" size={17} color={mint} />
          <Text style={[s.copy, s.fill]}>Spoken replies</Text>
          <Switch
            accessibilityLabel="Spoken replies"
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
            {['How’s my split?', 'What can I swap?', 'How long should I rest?'].map((question) => (
              <Pressable
                key={question}
                accessibilityRole="button"
                onPress={() => setText(question)}
                style={{
                  borderWidth: 1,
                  borderColor: line,
                  borderRadius: 20,
                  paddingHorizontal: 12,
                  paddingVertical: 9,
                }}
              >
                <Text style={{ color: mint, fontSize: 13 }}>{question}</Text>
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
            {busy && <Text style={s.copy}>Thinking…</Text>}
          </ScrollView>
        )}
        {!!error && <Text style={s.error}>{error}</Text>}
        {busy ? (
          <Text style={s.copy}>{text}</Text>
        ) : (
          <Microphone
            label="Speak to Tonic"
            onText={setText}
            onQuestionStart={() => setSpokenReply('')}
          >
            <TextInput
              accessibilityLabel="Ask Tonic"
              value={text}
              onChangeText={setText}
              placeholder="Ask Tonic…"
              placeholderTextColor={muted}
              returnKeyType="send"
              onSubmitEditing={() => {
                if (text.trim()) void send();
              }}
              style={{ flex: 1, minWidth: 0, color: ink, fontSize: 16, padding: 12 }}
            />
            {!!text.trim() && (
              <Pressable
                accessibilityLabel="Send to coach"
                accessibilityRole="button"
                onPress={send}
                style={{ padding: 9, borderRadius: 22, backgroundColor: mint }}
              >
                <Feather name="arrow-up" size={19} color={onMint} />
              </Pressable>
            )}
          </Microphone>
        )}
        <Text style={{ fontSize: 11, color: muted }}>
          Sends chat, goals, split and exercises to Sarvam.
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
  voice = false,
  title,
  routine,
  session,
  close,
}: {
  voice?: boolean;
  title: Panel;
  routine: number;
  session?: Session;
  close: () => void;
}) {
  const { s, mint, ink, surface, onMint } = useTheme();
  const { open } = usePreview();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const closeControl = useRef<ComponentRef<typeof Pressable>>(null);
  const [help, setHelp] = useState(voice ? 'dictate' : '');
  const [draft, setDraft] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const editor = ['Workout', 'Log session', 'Create routine', 'Edit routine'].includes(title);
  const expanded = help === 'dictate';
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
  function requestClose() {
    if (draft) setConfirmClose(true);
    else closeSheet();
  }
  const sheet = (
    <View
      style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end', backgroundColor: '#000a' }]}
      accessibilityViewIsModal
    >
      <Pressable
        accessible={false}
        tabIndex={-1}
        importantForAccessibility="no"
        style={StyleSheet.absoluteFill}
        onPress={requestClose}
      />
      <View
        style={{
          backgroundColor: surface,
          maxHeight: '92%',
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
        }}
      >
        <View style={[s.row, { paddingHorizontal: 20, paddingTop: 14 }]}>
          <Text accessibilityRole="header" style={[s.title, s.fill, { fontSize: 24 }]}>
            {title}
          </Text>
          <Pressable
            ref={closeControl}
            accessibilityLabel="Close"
            accessibilityRole="button"
            onPress={requestClose}
            style={{ padding: 10 }}
          >
            <Feather name="x" size={24} color={ink} />
          </Pressable>
        </View>
        {confirmClose && (
          <View style={{ padding: 16, gap: 8 }}>
            <Text accessibilityRole="alert" style={s.copy}>
              Close and discard what you entered?
            </Text>
            <View style={[s.row, { flexWrap: 'wrap' }]}>
              <Button title="Keep editing" active onPress={() => setConfirmClose(false)} />
              <Button title="Discard and close" onPress={closeSheet} />
            </View>
          </View>
        )}
        <ScrollView
          ref={scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            s.body,
            { paddingBottom: editor && Platform.OS !== 'android' ? 90 : 28 },
          ]}
        >
          {['Inbox', 'Create routine', 'Edit routine', 'Edit records'].includes(title) && (
            <Text style={s.label}>PREVIEW · NOT SAVED</Text>
          )}
          {session ? (
            <SessionDetails session={session} />
          ) : title === 'Inbox' || title === 'Ask coach' ? (
            <Chat coach={title === 'Ask coach'} />
          ) : title === 'Edit records' ? (
            <RecordEditor />
          ) : title === 'Start workout' ? (
            <>
              {routines.map((r, i) => (
                <Button key={r.name} title={r.name} onPress={() => open('Workout', i)} />
              ))}
              <Button active title="+ Create routine" onPress={() => open('Create routine')} />
            </>
          ) : title === 'Equipment' ? (
            <Equipment />
          ) : (
            <Editor
              title={title}
              routine={routine}
              close={closeSheet}
              help={help}
              setHelp={setHelp}
              onDraftChange={setDraft}
            />
          )}
          {['Create routine', 'Edit routine', 'Edit records'].includes(title) && (
            <Button title="Done" active onPress={closeSheet} />
          )}
        </ScrollView>
        {Platform.OS !== 'android' && editor && help !== 'run' && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={expanded ? 'Close dictation' : 'Dictate workout'}
            accessibilityState={{ expanded }}
            onPress={() => {
              setHelp(expanded ? '' : 'dictate');
              if (!expanded) scroll.current?.scrollTo({ y: 0, animated: true });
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
            <Feather name={expanded ? 'x' : 'mic'} size={25} color={onMint} />
          </Pressable>
        )}
      </View>
    </View>
  );
  if (Platform.OS !== 'web') return sheet;
  return (
    <dialog
      ref={dialog}
      aria-label={title}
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
        width: 'min(100%, 412px)',
        height: 'min(100%, 875px)',
        maxWidth: 'none',
        maxHeight: 'none',
        margin: 'auto',
        padding: 0,
        border: 0,
        borderRadius: 24,
        background: 'transparent',
      }}
    >
      {sheet}
    </dialog>
  );
}
