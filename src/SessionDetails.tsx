import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLanguage } from './Language';
import { Feather } from '@expo/vector-icons';
import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { metrics, personalRecords, recapKey, savedSessions, sessionTime, type Session } from './history';
import { usePreview } from './preview';
import { setLabel } from './sets';
import { Button, useTheme } from './ui';

export function SessionList({ recent = false }: { recent?: boolean }) {
  const { t } = useLanguage();
  const { s, mint } = useTheme();
  const { saved, showSession } = usePreview();
  const sessions = useMemo(() => savedSessions(saved), [saved]);
  const [limit, setLimit] = useState(recent ? 3 : 10);
  return (
    <View style={[s.card, { gap: 8 }]}>
      <Text accessibilityRole="header" aria-level={2} style={s.label}>
        {t(recent ? 'RECENT SESSIONS' : 'PAST SESSIONS')}
      </Text>
      {!sessions.length && <Text style={s.copy}>{t('Saved workouts and runs appear here.')}</Text>}
      {sessions.slice(0, limit).map((session) => (
        <Pressable
          key={session.id}
          accessibilityRole="button"
          style={[s.row, { minHeight: 52 }]}
          onPress={() => showSession(session)}
        >
          <Feather name={session.run ? 'wind' : 'activity'} color={mint} size={19} />
          <View style={s.fill}>
            <Text style={s.name}>{session.name}</Text>
            <Text style={s.copy}>
              {[sessionTime(session), session.place].filter(Boolean).join(' · ')}
            </Text>
            <Text style={s.copy}>{metrics(session)}</Text>
          </View>
          <Feather name="chevron-right" size={18} color={mint} />
        </Pressable>
      ))}
      {sessions.length > limit && (
        <Button title="Show more sessions" onPress={() => setLimit(limit + 10)} />
      )}
    </View>
  );
}

function Recap({ session, onRetry }: { session: Session; onRetry: () => void }) {
  const { t } = useLanguage();
  const { s } = useTheme();
  const { summaries, demoMode } = usePreview();
  const key = recapKey(session);
  const live = summaries[key];
  const [cached, setCached] = useState<string | null | undefined>(demoMode ? null : undefined);
  const [readError, setReadError] = useState(false);
  useEffect(() => {
    if (!demoMode && !live)
      AsyncStorage.getItem(key)
        .then(setCached)
        .catch(() => setReadError(true));
  }, [key, live, demoMode]);
  const recap = live?.text ?? cached;
  if (recap)
    return (
      <Text numberOfLines={3} selectable style={s.copy}>
        {recap}
      </Text>
    );
  if (live && !live.error) return <Text style={s.copy}>{t('Summarizing…')}</Text>;
  if (readError)
    return <Text style={s.error}>Could not read the saved recap. Reopen to retry.</Text>;
  if (!live && cached === undefined) return <Text style={s.copy}>{t('Loading…')}</Text>;
  return (
    <>
      {!!live?.error && (
        <Text accessibilityRole="alert" style={s.error}>
          {live.error}
        </Text>
      )}
      <Button title="Send metrics and comments to Sarvam" icon="message-circle" outlined onPress={onRetry} />
    </>
  );
}

export function SessionDetails({ session }: { session: Session }) {
  const { t } = useLanguage();
  const { s, ink, inset, line, mint } = useTheme();
  const { summarize, saved } = usePreview();
  const records = useMemo(() => personalRecords(session, saved.history), [session, saved.history]);
  const recapPanel = useRef<ComponentRef<typeof View>>(null);
  const effort = session.run?.effort ?? session.sets[0]?.effort;
  return (
    <>
      <View style={{ gap: 12 }}>
        <View style={{ gap: 4 }}>
          <Text accessibilityRole="header" aria-level={2} style={s.title}>{session.name}</Text>
          <Text style={s.copy}>{[sessionTime(session), session.place].filter(Boolean).join(' · ')}</Text>
        </View>
        <View style={{ backgroundColor: inset, borderRadius: 12, padding: 12, gap: 4 }}>
          <Text style={[s.buttonText, { fontVariant: ['tabular-nums'] }]}>{metrics(session)}</Text>
          {!!effort && <Text style={s.copy}>{t('Effort')} · {effort}/10</Text>}
        </View>
        {!!session.comment && <Text selectable style={s.copy}>{session.comment}</Text>}
      </View>
      {!!session.sets.length && (
        <View style={{ gap: 4 }}>
          {session.sets.map((set, index) => (
            <View key={index} style={{ gap: 4 }}>
              {session.sets[index - 1]?.lift !== set.lift && (
                <View style={{ gap: 4, paddingTop: index ? 12 : 0, paddingBottom: 4 }}>
                  <Text accessibilityRole="header" aria-level={2} style={s.name}>{t(set.lift)}</Text>
                  {session.exerciseNotes?.filter(({ lift }) => lift === set.lift).map(({ note }) => (
                    <Text key={set.lift} selectable style={s.copy}>{note}</Text>
                  ))}
                </View>
              )}
              <View style={{ paddingVertical: 4, gap: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: line }}>
                <View style={[s.row, { alignItems: 'flex-start', justifyContent: 'space-between' }]}>
                  <Text style={s.copy}>{t('Set')} {set.setNumber ?? index + 1}</Text>
                  <Text style={[s.copy, { color: ink, flexShrink: 1, textAlign: 'right', fontVariant: ['tabular-nums'] }]}>
                    {setLabel(set)}
                    {records.has(index) && <Text style={[s.label, { color: mint }]}> · {t('New PR')}</Text>}
                  </Text>
                </View>
                {records.has(index) && (
                  <Text style={[s.copy, { textAlign: 'right' }]}>
                    {t('Previous best')} · {Number(records.get(index)!.toFixed(2))} kg
                  </Text>
                )}
                {!!set.note && <Text selectable style={s.copy}>{set.note}</Text>}
              </View>
            </View>
          ))}
        </View>
      )}
      <View ref={recapPanel} tabIndex={-1} aria-live="polite" style={{ gap: 8 }}>
        <Text accessibilityRole="header" aria-level={2} style={s.label}>{t('AI RECAP')}</Text>
        <Recap
          session={session}
          onRetry={() => {
            if (Platform.OS === 'web') recapPanel.current?.focus();
            summarize(session);
          }}
        />
      </View>
    </>
  );
}
