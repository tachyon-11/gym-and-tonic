import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLanguage } from './Language';
import { Feather } from '@expo/vector-icons';
import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { metrics, recapKey, savedSessions, sessionTime, type Session } from './history';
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
      <Button title="Send metrics and comments to Sarvam" onPress={onRetry} />
    </>
  );
}

export function SessionDetails({ session }: { session: Session }) {
  const { t } = useLanguage();
  const { s, mint } = useTheme();
  const { summarize } = usePreview();
  const recapPanel = useRef<ComponentRef<typeof View>>(null);
  const effort = session.run?.effort ?? session.sets[0]?.effort;
  return (
    <>
      <Text style={s.name}>{session.name}</Text>
      <Text style={s.copy}>
        {[sessionTime(session), session.place].filter(Boolean).join(' · ')}
      </Text>
      <Text style={[s.buttonText, { color: mint }]}>{metrics(session)}</Text>
      {!!effort && <Text style={s.copy}>Effort · {effort}/10</Text>}
      {!!session.comment && (
        <Text selectable style={s.copy}>
          {session.comment}
        </Text>
      )}
      <View ref={recapPanel} tabIndex={-1} aria-live="polite" style={s.card}>
        <Text style={s.label}>{t('AI RECAP')}</Text>
        <Recap
          session={session}
          onRetry={() => {
            if (Platform.OS === 'web') recapPanel.current?.focus();
            summarize(session);
          }}
        />
      </View>
      {session.sets.map((set, index) => (
        <View key={index} style={{ gap: 4 }}>
          {session.sets[index - 1]?.lift !== set.lift && (
            <>
              <Text style={s.name}>{set.lift}</Text>
              {session.exerciseNotes?.filter(({ lift }) => lift === set.lift).map(({ note }) => (
                <Text key={set.lift} selectable style={s.copy}>{note}</Text>
              ))}
            </>
          )}
          <Text style={s.copy}>
            Set {set.setNumber ?? index + 1} · {setLabel(set)}
          </Text>
          {!!set.note && (
            <Text selectable style={[s.copy, { color: mint }]}>
              {set.note}
            </Text>
          )}
        </View>
      ))}
    </>
  );
}
