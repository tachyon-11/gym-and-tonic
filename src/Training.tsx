import { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { best, lifts, tags, type Profile } from './session';
import { setLabel, validSet } from './sets';
import { useTonicRequest } from './Tonic';
import { Button, Choices, Field, useTheme, toggle } from './ui';

type Props = { p: Profile; update: (patch: Partial<Profile>) => void };

export function Training({ p, update }: Props) {
  const tonicRequest = useTonicRequest();
  const { s } = useTheme();
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<Pick<Profile, 'goals' | 'plan'>>();
  async function suggest() {
    setBusy(true);
    setError('');
    setDraft(undefined);
    const { goal, goals, experience, equipment, split, days, plan } = p;
    try {
      const data = await tonicRequest(
        'coach',
        JSON.stringify({
          goal,
          goals,
          experience,
          equipment,
          split,
          days,
          plan,
          feedback,
          allowedTags: tags,
          bestKg: Object.fromEntries(lifts.map((l) => [l, best(p.history, l)])),
        }),
      );
      if (
        !Array.isArray(data.goals) ||
        !data.goals.every((tag: unknown) => typeof tag === 'string' && tags.includes(tag)) ||
        typeof data.plan !== 'string' ||
        !data.plan.trim()
      )
        throw new Error('Invalid suggestion. Please retry.');
      setDraft({ goals: tags.filter((tag) => data.goals.includes(tag)), plan: data.plan });
    } catch (e) {
      setError(
        e instanceof TypeError
          ? 'Couldn’t connect. Please try again.'
          : e instanceof Error
            ? e.message
            : 'Suggestion failed.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Choices
        items={['Push / Pull / Legs', 'Upper / Lower', 'Full body']}
        selected={[p.split]}
        pick={(split) => update({ split })}
      />
      <Field label="Your split" value={p.split} onChangeText={(split) => update({ split })} />
      <Text style={s.label}>USUAL TRAINING DAYS</Text>
      <Choices
        items={['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']}
        selected={p.days}
        pick={(day) => update({ days: toggle(p.days, day) })}
      />
      <Choices
        items={['Morning', 'Afternoon', 'Evening']}
        selected={[p.time]}
        pick={(time) => update({ time })}
      />
      <Field
        label="Available equipment"
        multiline
        value={p.equipment}
        onChangeText={(equipment) => update({ equipment })}
      />
      <Field
        label="Exercise plan"
        multiline
        placeholder="Add exercises, sets, reps and effort"
        value={p.plan}
        onChangeText={(plan) => update({ plan })}
      />
      {Platform.OS !== 'ios' && (
        <>
          <Field
            label="Feedback for Tonic"
            multiline
            value={feedback}
            onChangeText={setFeedback}
            placeholder="Swap lunges, prefer lower intensity…"
          />
          <Text style={s.copy}>
            Sends goals, routine, equipment, experience, best lifts and feedback to Sarvam. Leave
            out personal details. For pain or injury, stop and consult a clinician.
          </Text>
          <Button
            title={busy ? 'Thinking…' : 'Suggest tags & plan'}
            disabled={busy}
            onPress={suggest}
          />
          {!!error && <Text style={s.error}>{error}</Text>}
          {draft && (
            <>
              <Text style={s.name}>Suggested tags: {draft.goals.join(', ') || 'None'}</Text>
              <Text style={s.copy}>{draft.plan}</Text>
              <Button
                title="Use tags & plan"
                onPress={() => {
                  update(draft);
                  setDraft(undefined);
                  setFeedback('');
                }}
              />
              <Button title="Dismiss" onPress={() => setDraft(undefined)} />
            </>
          )}
        </>
      )}
    </>
  );
}

export function Progress({ p, update }: Props) {
  const { s, mint } = useTheme();
  const [lift, setLift] = useState('Bench');
  const [kg, setKg] = useState('');
  const [reps, setReps] = useState('1');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const peak = best(p.history, lift);
  const entries = p.history.filter((entry) => entry.lift === lift).slice(-6);
  function log() {
    if (!validSet({ kg, reps })) {
      setError('Enter 1–999 reps, a positive weight up to 1500 kg, or both.');
      return;
    }
    update({
      history: [
        ...p.history,
        {
          lift,
          kg: kg ? Number(kg) : null,
          reps: reps ? Number(reps) : null,
          note: note.trim() || undefined,
          date: new Date().toISOString(),
        },
      ],
    });
    setKg('');
    setNote('');
    setError('');
  }
  return (
    <>
      <Choices
        items={Array.from(new Set([...lifts, ...p.history.map((e) => e.lift)]))}
        selected={[lift]}
        pick={setLift}
      />
      <Field label="Exercise" value={lift} onChangeText={setLift} />
      <Text style={s.name}>Best load: {peak || '—'} kg</Text>
      {entries.map((entry, i) => (
        <View key={i} style={{ gap: 5 }}>
          <Text style={s.copy}>
            {entry.date.includes('T') ? new Date(entry.date).toLocaleDateString() : entry.date} /{' '}
            {setLabel(entry)}
          </Text>
          {!!entry.note && <Text style={s.copy}>{entry.note}</Text>}
          {entry.kg !== null && (
            <View
              style={{
                height: 6,
                borderRadius: 4,
                width: `${(entry.kg / peak) * 100}%`,
                backgroundColor: mint,
              }}
            />
          )}
        </View>
      ))}
      <Field label="Weight (kg)" keyboardType="decimal-pad" value={kg} onChangeText={setKg} />
      <Field label="Reps" keyboardType="number-pad" value={reps} onChangeText={setReps} />
      <Field label="Set comment (optional)" value={note} onChangeText={setNote} multiline />
      {!!error && <Text style={s.error}>{error}</Text>}
      <Button title="Add set" disabled={!lift.trim()} onPress={log} />
      {!!entries.length && !entries.at(-1)?.restored && (
        <Button
          title="Remove latest set"
          onPress={() => update({ history: p.history.filter((e) => e !== entries.at(-1)) })}
        />
      )}
      {p.history.some((e) => e.date === 'Demo') && (
        <Button
          title="Clear sample lifts"
          onPress={() => update({ history: p.history.filter((e) => e.date !== 'Demo') })}
        />
      )}
    </>
  );
}
