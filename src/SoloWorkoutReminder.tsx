import { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { InviteClock } from './InviteClock';
import { useLanguage } from './Language';
import { deviceLocale } from './languages';
import { usePreview } from './preview';
import { Button, Field, useTheme } from './ui';
import { inviteTime } from './workoutInvite';
import { cancelSoloWorkoutReminder, scheduleSoloWorkoutReminder, soloWorkoutReminder } from './workoutReminders';

export function SoloWorkoutReminder({ manageOnly = false }: { manageOnly?: boolean }) {
  const { accountId, demoMode } = usePreview();
  const { t } = useLanguage();
  const { s } = useTheme();
  return Platform.OS === 'android' && accountId && !demoMode
    ? <ReminderForm owner={accountId} manageOnly={manageOnly} />
    : manageOnly ? null : <Text style={s.copy}>{t('Workout reminders are available on Android when signed in outside Demo mode.')}</Text>;
}

function ReminderForm({ owner, manageOnly }: { owner: string; manageOnly: boolean }) {
  const { language, t } = useLanguage();
  const { s } = useTheme();
  const [at, setAt] = useState<number>();
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void soloWorkoutReminder(owner).then(
      (next) => { if (active) setAt(next); },
      (cause: unknown) => {
        console.warn('Could not read solo workout reminder.', cause);
        if (active) setError('Could not read your workout reminder. Close and reopen to retry.');
      },
    ).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [owner]);

  async function change(cancel: boolean) {
    const next = inviteTime(date, time);
    if (!cancel && !(next > Date.now())) {
      setError('Choose a valid date and time in the future.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      if (cancel) {
        await cancelSoloWorkoutReminder(owner);
        setAt(undefined);
      } else {
        const enabled = await scheduleSoloWorkoutReminder(owner, next, t('Workout reminder'), t('It’s time for the workout you planned.'));
        if (!enabled) {
          setError('Allow workout notifications in Android settings and try again.');
          return;
        }
        setAt(next);
      }
      setEditing(false);
    } catch (cause) {
      console.warn('Could not change solo workout reminder.', cause);
      setError('Could not change your workout reminder. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (manageOnly && !at && !error) return null;
  return (
    <View style={manageOnly ? s.card : { gap: 8 }}>
      {!!at && <Text accessibilityLiveRegion="polite" style={s.copy}>
        {t('Workout reminder')} · {new Date(at).toLocaleString(deviceLocale(language), { dateStyle: 'medium', timeStyle: 'short' })}
      </Text>}
      {editing ? (
        <>
          <Text style={s.copy}>{t('One notification at the workout time you choose, on this phone only.')}</Text>
          <Field label="Date" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" maxLength={10} editable={!busy} />
          <InviteClock value={time} onChange={setTime} />
          <Button title="Set workout reminder" active disabled={busy} onPress={() => void change(false)} />
          <Button title="Back" disabled={busy} onPress={() => { setEditing(false); setError(''); }} />
        </>
      ) : (
        <Button title={at ? 'Cancel workout reminder' : 'Plan a workout reminder'} outlined disabled={busy}
          onPress={() => at ? void change(true) : setEditing(true)} />
      )}
      {!!error && <Text accessibilityRole="alert" style={s.error}>{t(error)}</Text>}
    </View>
  );
}
