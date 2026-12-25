import { type ComponentRef, useRef, useState } from 'react';
import { Microphone, tonicRequest, useSpokenReply } from './Tonic';
import { exercises, mergeSets, parseSets, parseWorkout, validSet, type SetRow } from './sets';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { best, lifts } from './session';
import { type Panel, routines, usePreview } from './preview';
import { Button, Choices, Field, useTheme, toggle } from './ui';

function RecordEditor() {
  const { s } = useTheme();
  const { p } = usePreview();
  const [selected, setSelected] = useState(lifts);
  return (
    <>
      <Text style={s.copy}>Choose which personal bests to feature.</Text>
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  number: { width: 30 },
  cell: { width: 0, minWidth: 0, flex: 1, paddingHorizontal: 6 },
  action: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
});

function Exercise({
  name,
  sets,
  setSets,
}: {
  name: string;
  sets: SetRow[];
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
        <View style={{ width: 86 }} />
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
              placeholder="—"
              placeholderTextColor={muted}
              style={[s.input, setStyles.cell]}
            />
            <TextInput
              accessibilityLabel={`${name} set ${i + 1} reps`}
              keyboardType="number-pad"
              value={set.reps}
              placeholder="—"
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
      <Button title="+ Add set" onPress={() => setSets([...sets, emptySet])} />
    </View>
  );
}

type EditorProps = {
  title: Panel;
  routine: number;
  close: () => void;
  help: string;
  setHelp: (value: string) => void;
};

function parseTranscript(text: string) {
  const named = text ? parseWorkout(text, exercises) : undefined;
  return { named, unnamed: text && !named ? parseSets(text) : undefined };
}

function Editor({ title, routine, close, help, setHelp }: EditorProps) {
  const { s, mint } = useTheme();
  const { p, update } = usePreview();
  const initial = title === 'Edit routine' || title === 'Workout' ? routines[routine] : undefined;
  const [moves, setMoves] = useState(initial?.moves ?? []);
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
      next[move] = mergeSets(rows[move] ?? (moves.includes(move) ? defaults : []), sets);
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
      update({
        runs: [
          ...(p.runs ?? []),
          {
            date: when.toISOString(),
            minutes: Number(minutes),
            km: Number(km),
            effort: Number(effort),
          },
        ],
      });
      close();
      router.navigate('/');
      return;
    }
    const entries = moves.flatMap((lift) =>
      (rows[lift] ?? [])
        .map((set, i) => ({ lift, set, setNumber: i + 1 }))
        .filter(({ set }) => set.kg.trim() || set.reps.trim() || set.note?.trim()),
    );
    if (!entries.length || entries.some(({ set }) => !validSet(set))) {
      setError('Enter 1–999 reps for each used set. Weight is optional, up to 1500 kg.');
      return;
    }
    update({
      history: [
        ...p.history,
        ...entries.map(({ lift, set, setNumber }) => ({
          lift,
          setNumber,
          effort: effort ? Number(effort) : undefined,
          note: set.note?.trim() || undefined,
          kg: set.kg ? Number(set.kg) : null,
          reps: Number(set.reps),
          date: when.toISOString(),
        })),
      ],
    });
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
          <Text style={s.copy}>
            Name each exercise before its sets. Only named exercises are added or replaced.
          </Text>
          <Text style={s.copy}>“{example}”</Text>
          <Text style={s.copy}>
            For a single set: “Incline bench, first set, 10 reps, feeling good.” Say “note” before a
            custom comment.
          </Text>
          <Microphone label="Record workout" onText={dictate} />
          <Field
            label="Workout transcript"
            value={text}
            onChangeText={(value) => {
              setText(value);
              setFilled('');
            }}
            multiline
            placeholder="Type or dictate your workout"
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
      {!running && (
        <Field
          label={title === 'Log session' ? 'Session name' : 'Workout name'}
          defaultValue={initial?.name}
          placeholder="e.g. Friday full body"
        />
      )}
      {title === 'Log session' && (
        <>
          {!running && <Field label="Place" placeholder="Gym or park" />}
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
                title="Identify machine"
                onPress={() => setHelp(help === 'machine' ? '' : 'machine')}
              />
            </View>
          )}
          {help === 'coach' && <Chat coach moves={moves} />}
          {help === 'machine' && (
            <Text style={s.copy}>
              Equipment preview: Cable station · Cable row, face pull, triceps extension. Photo
              upload coming later.
            </Text>
          )}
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
              sets={rows[move] ?? defaults}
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
          <Field
            label="Session effort · 1 easy to 10 maximal"
            keyboardType="number-pad"
            value={effort}
            onChangeText={setEffort}
            placeholder={running ? 'Required' : 'Optional · defaults to 6'}
          />
          {!running && (
            <Text style={s.copy}>
              Leave unused rows blank. Reps and notes count even without weight. Confirm with Save
              changes.
            </Text>
          )}
          {!!error && <Text style={s.error}>{error}</Text>}
          <Button title={running ? 'Review on Home' : 'Review in Progress'} active onPress={log} />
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
  const [speak, setSpeak] = useState(true);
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
          ? 'Check the local voice server and your Sarvam key.'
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
  title,
  routine,
  close,
}: {
  title: Panel;
  routine: number;
  close: () => void;
}) {
  const { s, mint, ink, surface, line, onMint } = useTheme();
  const { open } = usePreview();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [help, setHelp] = useState('');
  const editor = ['Workout', 'Log session', 'Create routine', 'Edit routine'].includes(title);
  const expanded = help === 'dictate';
  return (
    <View
      style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end', backgroundColor: '#000a' }]}
      accessibilityViewIsModal
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Dismiss preview"
        style={StyleSheet.absoluteFill}
        onPress={close}
      />
      <View
        style={{
          backgroundColor: surface,
          maxHeight: '92%',
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
        }}
      >
        <View style={[s.row, { paddingHorizontal: 18, paddingTop: 14 }]}>
          <Text style={[s.title, s.fill]}>{title}</Text>
          <Pressable
            accessibilityLabel="Close"
            accessibilityRole="button"
            onPress={close}
            style={{ padding: 10 }}
          >
            <Feather name="x" size={24} color={ink} />
          </Pressable>
        </View>
        <ScrollView
          ref={scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[s.body, editor && { paddingBottom: 90 }]}
        >
          {title !== 'Ask coach' && (
            <Text style={s.label}>
              {title === 'Workout' || title === 'Log session'
                ? 'WORKOUT LOG'
                : 'LOCAL PREVIEW / UNSAVED'}
            </Text>
          )}
          {title === 'Inbox' || title === 'Ask coach' ? (
            <Chat coach={title === 'Ask coach'} />
          ) : title === 'Edit records' ? (
            <RecordEditor />
          ) : title === 'Start workout' ? (
            <>
              <Text style={s.copy}>Start from a saved routine</Text>
              {routines.map((r, i) => (
                <Button key={r.name} title={r.name} onPress={() => open('Workout', i)} />
              ))}
              <Button active title="+ Create routine" onPress={() => open('Create routine')} />
            </>
          ) : title === 'Equipment' ? (
            <>
              <View
                style={[
                  s.card,
                  {
                    borderStyle: 'dashed',
                    borderColor: line,
                    borderWidth: 1,
                    alignItems: 'center',
                    padding: 30,
                  },
                ]}
              >
                <Feather name="camera" size={34} color={mint} />
                <Text style={s.name}>Add a machine photo</Text>
                <Text style={s.copy}>Camera and upload coming later</Text>
              </View>
              <Text style={s.label}>EXAMPLE RESULT</Text>
              <Text style={s.name}>Cable station</Text>
              <Text style={s.copy}>Cable row · Face pull · Triceps extension</Text>
            </>
          ) : (
            <Editor title={title} routine={routine} close={close} help={help} setHelp={setHelp} />
          )}
          {['Create routine', 'Edit routine', 'Edit records'].includes(title) && (
            <Button title="Done with preview" active onPress={close} />
          )}
        </ScrollView>
        {editor && help !== 'run' && (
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
}
