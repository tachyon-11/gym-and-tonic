import { useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  choices,
  validateBatch,
  weighted,
  type Draft,
  type VoiceRow,
  type VoiceSet,
} from './VoiceLogData';
import { Button, Choices, Field, useTheme } from './ui';

type Props = { draft: Draft; onClose: () => void; onSave: (sets: VoiceSet[]) => Promise<boolean> };

function summary(r: VoiceRow) {
  if (r.basis === 'Cardio' || r.basis === 'Hold')
    return (
      [r.meters && `${r.meters} m`, r.seconds && `${r.seconds} s`].filter(Boolean).join(' · ') ||
      'Add duration'
    );
  const weight = weighted(r.basis)
    ? `${r.load || '—'} ${r.unit} ${r.basis === 'PerHand' ? 'each ' : r.basis === 'Assisted' ? 'assist ' : r.basis === 'Added' ? 'added ' : ''}× `
    : '';
  return `${weight}${r.reps || '—'} ${r.reps === '1' ? 'rep' : 'reps'}`;
}

export function VoiceReview({ draft, onClose, onSave }: Props) {
  const { s, surface, ink, danger } = useTheme();
  const [rows, setRows] = useState(draft.rows);
  const [editing, edit] = useState(-1);
  const [checked, check] = useState(false);
  const [advanced, expand] = useState(false);
  const saving = useRef(false);
  const [saveStatus, setSaveStatus] = useState<'ready' | 'saving' | 'failed'>('ready');
  const insets = useSafeAreaInsets();
  const sets = validateBatch(rows);
  const selected = rows[editing];
  const invalid = rows.findIndex((r) => !validateBatch([r]));
  function change(patch: Partial<VoiceRow>) {
    check(false);
    setRows((old) => old.map((row, i) => (i === editing ? { ...row, ...patch } : row)));
  }
  function open(i: number) {
    edit(i);
    expand(!rows[i].basis || !rows[i].equipment || !rows[i].name);
  }
  const timed = selected?.basis === 'Hold' || selected?.basis === 'Cardio';
  function close() {
    if (saving.current) return;
    if (selected) return edit(-1);
    if (Platform.OS === 'web') {
      if (window.confirm('Discard sets? Nothing has been saved.')) onClose();
      return;
    }
    Alert.alert('Discard sets?', 'Nothing has been saved.', [
      { text: 'Keep reviewing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: onClose },
    ]);
  }
  async function save() {
    if (!sets || saving.current) return;
    saving.current = true;
    setSaveStatus('saving');
    try {
      if (!(await onSave(sets))) setSaveStatus('failed');
    } finally {
      saving.current = false;
    }
  }
  return (
    <Modal transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView
        behavior="height"
        style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0006' }}
      >
        <View
          style={{
            maxHeight: '90%',
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            backgroundColor: surface,
            paddingHorizontal: 20,
            paddingBottom: Math.max(18, insets.bottom),
            paddingTop: 12,
            gap: 12,
          }}
        >
          <View style={s.row}>
            <Text accessibilityRole="header" style={[s.title, s.fill, { fontSize: 24 }]}>
              {selected ? 'Edit set' : 'Review sets'}
            </Text>
            <Pressable
              onPress={close}
              disabled={saveStatus === 'saving'}
              accessibilityRole="button"
              accessibilityLabel={selected ? 'Back to review' : 'Discard preview'}
              style={{ height: 48, width: 48, alignItems: 'flex-end', justifyContent: 'center' }}
            >
              <Feather name="x" color={ink} size={24} />
            </Pressable>
          </View>
          <ScrollView
            key={editing}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 12, paddingBottom: 8 }}
            pointerEvents={saveStatus === 'saving' ? 'none' : 'auto'}
            importantForAccessibility={saveStatus === 'saving' ? 'no-hide-descendants' : 'auto'}
          >
            {selected ? (
              <>
                <View style={s.row}>
                  <View style={s.fill}>
                    <Field
                      label="Sets"
                      value={selected.count}
                      onChangeText={(count) => change({ count })}
                      keyboardType="number-pad"
                    />
                  </View>
                  {!timed && (
                    <View style={s.fill}>
                      <Field
                        label="Reps"
                        value={selected.reps}
                        onChangeText={(reps) => change({ reps })}
                        keyboardType="number-pad"
                      />
                    </View>
                  )}
                  {weighted(selected.basis) && (
                    <View style={s.fill}>
                      <Field
                        label="Weight"
                        value={selected.load}
                        onChangeText={(load) => change({ load })}
                        keyboardType="decimal-pad"
                      />
                    </View>
                  )}
                </View>
                {weighted(selected.basis) && (
                  <Choices
                    items={['kg', 'lb']}
                    selected={[selected.unit]}
                    pick={(unit) => change({ unit: unit === 'lb' ? 'lb' : 'kg' })}
                  />
                )}
                {timed && (
                  <Field
                    label="Seconds"
                    value={selected.seconds}
                    onChangeText={(seconds) => change({ seconds })}
                    keyboardType="number-pad"
                  />
                )}
                {selected.basis === 'Cardio' && (
                  <Field
                    label="Meters"
                    value={selected.meters}
                    onChangeText={(meters) => change({ meters })}
                    keyboardType="decimal-pad"
                  />
                )}
                <Button
                  title={advanced ? 'Hide details' : 'Exercise details'}
                  onPress={() => expand(!advanced)}
                />
                {advanced && (
                  <>
                    <Field
                      label="Exercise"
                      maxLength={64}
                      value={selected.name}
                      onChangeText={(name) => change({ name })}
                    />
                    <Field
                      label="Equipment"
                      maxLength={64}
                      value={selected.equipment}
                      onChangeText={(equipment) => change({ equipment })}
                    />
                    <Choices
                      items={['Barbell', 'Dumbbell', 'Machine', 'Cable', 'None']}
                      selected={[selected.equipment]}
                      pick={(equipment) => {
                        check(false);
                        setRows((old) =>
                          old.map((r, i) =>
                            i === editing ||
                            (!r.equipment && r.name === selected.name && r.basis === selected.basis)
                              ? { ...r, equipment }
                              : r,
                          ),
                        );
                      }}
                    />
                    <Choices
                      items={choices}
                      selected={[selected.basis]}
                      pick={(value) => {
                        const basis = choices.find((x) => x === value);
                        if (!basis) return;
                        change({
                          basis,
                          load: weighted(basis) ? selected.load : '',
                          reps: ['Cardio', 'Hold'].includes(basis) ? '' : selected.reps,
                          seconds: ['Cardio', 'Hold'].includes(basis) ? selected.seconds : '',
                          meters: basis === 'Cardio' ? selected.meters : '',
                        });
                      }}
                    />
                  </>
                )}
                {rows.length > 1 && (
                  <Button
                    title="Remove"
                    onPress={() => {
                      check(false);
                      setRows(rows.filter((_, i) => i !== editing));
                      edit(-1);
                    }}
                  />
                )}
              </>
            ) : (
              <>
                {rows.map((r, i) => (
                  <View key={i}>
                    {rows[i - 1]?.name !== r.name && (
                      <Text style={s.name}>{r.name || 'Exercise'}</Text>
                    )}
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => open(i)}
                      style={[s.row, { minHeight: 48 }]}
                    >
                      <Text style={s.copy}>{r.count}×</Text>
                      <View style={s.fill}>
                        <Text style={s.buttonText}>{summary(r)}</Text>
                        {!!r.equipment && rows[i - 1]?.equipment !== r.equipment && (
                          <Text style={s.copy}>{r.equipment}</Text>
                        )}
                        {!validateBatch([r]) && (
                          <Text style={{ color: danger }}>
                            {!r.equipment ? 'Choose equipment' : 'Check details'}
                          </Text>
                        )}
                      </View>
                      <Feather name="edit-2" color={ink} size={16} />
                    </Pressable>
                  </View>
                ))}
                {!!draft.questions.length && (
                  <>
                    <Text style={s.copy}>{draft.questions.join('\n')}</Text>
                    <Button
                      title="Details checked"
                      selected={checked}
                      onPress={() => check(!checked)}
                    />
                  </>
                )}
              </>
            )}
          </ScrollView>
          {saveStatus === 'failed' && (
            <Text accessibilityRole="alert" style={s.error}>
              Could not save your sets. Your edits are still here. Try again.
            </Text>
          )}
          {selected ? (
            <Button
              active
              title="Done"
              disabled={!validateBatch([selected])}
              onPress={() => edit(-1)}
            />
          ) : invalid >= 0 ? (
            <Button active title="Fill missing details" onPress={() => open(invalid)} />
          ) : (
            <Button
              active
              title={
                saveStatus === 'saving'
                  ? 'Saving sets…'
                  : sets
                  ? `Save ${sets.length} ${sets.length === 1 ? 'set' : 'sets'}`
                  : 'Reduce to 60 sets'
              }
              disabled={saveStatus === 'saving' || !sets || (!!draft.questions.length && !checked)}
              onPress={save}
            />
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
