import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { BottomSheet } from './Gym';
import { recordingDemo } from './demoProfile';
import { InviteClock } from './InviteClock';
import { useLanguage } from './Language';
import { deviceLocale } from './languages';
import { Button, useTheme } from './ui';
import { demoPlans, planWeek, slotLimit, validSlots, type WorkoutInvite } from './workoutInvite';

const timeZone = 'Asia/Kolkata';
const monday = Date.parse('2026-11-02T00:00:00+05:30');
const slotDate = (slot: number) => new Date(monday + slot * 60_000);

export function weeklyTime(date: Date, locale: string) {
  const day = date.toLocaleDateString(locale, { timeZone, weekday: 'long' });
  const time = date.toLocaleTimeString(locale, { timeZone, hour: 'numeric', minute: '2-digit', hour12: true });
  return `${day}, ${time}`;
}

export function AvailabilitySheet({ slots, save, close }: {
  slots: number[];
  save: (slots: number[]) => Promise<void>;
  close: () => void;
}) {
  const { t, language } = useLanguage();
  const locale = deviceLocale(language);
  const { s } = useTheme();
  const [draft, setDraft] = useState(slots);
  const [day, setDay] = useState(5);
  const [time, setTime] = useState('07:00');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hour, minute] = time.split(':').map(Number);
  const slot = day * 1440 + hour * 60 + minute;
  async function submit(next: number[]) {
    if (busy || !validSlots(next)) return;
    setBusy(true);
    try {
      await save(next);
      close();
    } catch {
      setError('Could not update availability. Try again.');
      setBusy(false);
    }
  }
  return (
    <BottomSheet title={t('Weekly availability')} close={busy ? () => {} : close}
      footer={<Button title="Share times" active disabled={busy || !draft.length} onPress={() => void submit(draft)} />}>
      <Text accessibilityRole="header" style={[s.name, { paddingEnd: 40 }]}>{t('Weekly availability')}</Text>
      <Text style={s.copy}>{t('Share up to 14 weekly start times with all your training partners. Times are in India (IST).')}</Text>
      <View style={s.wrap}>
        {draft.map((value) => {
          const label = weeklyTime(slotDate(value), locale);
          return <Button key={value} icon="x" title={label} translateTitle={false} outlined disabled={busy}
            accessibilityLabel={`${t('Remove')}: ${label}`} onPress={() => setDraft(draft.filter((v) => v !== value))} />;
        })}
      </View>
      {!!slots.length && <Button title="Stop sharing" disabled={busy} onPress={() => void submit([])} />}
      <View style={s.wrap}>
        {planWeek(monday).map((at, index) => (
          <Button key={at} selected={day === index} disabled={busy} translateTitle={false}
            title={new Date(at).toLocaleDateString(locale, { timeZone, weekday: 'short' })}
            accessibilityLabel={new Date(at).toLocaleDateString(locale, { timeZone, weekday: 'long' })}
            onPress={() => setDay(index)} />
        ))}
      </View>
      <InviteClock value={time} onChange={setTime} />
      {minute % 30 !== 0 && <Text accessibilityRole="alert" style={s.error}>{t('Choose a time on the hour or half hour.')}</Text>}
      <Button title="Add time" icon="plus" outlined disabled={busy || draft.length >= slotLimit || draft.includes(slot) || minute % 30 !== 0}
        onPress={() => setDraft([...draft, slot].sort((a, b) => a - b))} />
      {!!error && <Text accessibilityRole="alert" style={s.error}>{t(error)}</Text>}
    </BottomSheet>
  );
}

export function WorkoutCalendar({ name, plans, close }: {
  name: string;
  plans: WorkoutInvite[];
  close: () => void;
}) {
  const { t, language } = useLanguage();
  const locale = deviceLocale(language);
  const { s, mint, onMint, tint } = useTheme();
  const [id, select] = useState(plans.at(recordingDemo ? 0 : -1)?.id);
  const selected = plans.find((plan) => plan.id === id) ?? plans.at(-1);
  if (!selected) return null;
  const beforeMove = recordingDemo && plans.indexOf(selected) < 5;
  const month = new Intl.DateTimeFormat(locale, { timeZone, month: 'short' });
  const day = new Intl.DateTimeFormat(locale, { timeZone, day: 'numeric' });
  const date = new Intl.DateTimeFormat(locale, { timeZone, dateStyle: 'full', timeStyle: 'short' });
  function title(plan: WorkoutInvite) {
    const index = demoPlans.indexOf(plan);
    return `${index < 0 ? '' : `${t('Week')} ${index + 1} · `}${t(plan.routine)}`;
  }
  const cell = { flex: 1, textAlign: 'center' } as const;
  return (
    <BottomSheet title={t('Shared plans')} close={close}>
      <View style={{ paddingEnd: 40 }}>
        <Text accessibilityRole="header" style={s.name}>{t('Shared plans')} · {name}</Text>
        <Text style={s.copy}>{t('Plans only, not attendance.')} · IST</Text>
      </View>
      <View>
        <View aria-hidden style={{ flexDirection: 'row', paddingStart: 52 }}>
          {planWeek(monday).map((at) => <Text key={at} style={[s.copy, cell]}>
            {new Date(at).toLocaleDateString(locale, { timeZone, weekday: 'narrow' })}
          </Text>)}
        </View>
        {plans.map((plan) => {
          const displayedAt = beforeMove && plan === demoPlans[5] ? plan.at - 86400_000 : plan.at;
          return (
          <Pressable key={plan.id} accessibilityRole="button" accessibilityState={{ selected: plan === selected }}
            accessibilityLabel={`${title(plan)}, ${date.format(displayedAt)} IST`} onPress={() => select(plan.id)}
            style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, borderRadius: 10,
              backgroundColor: plan === selected ? tint : undefined }}>
            <Text style={[s.copy, { width: 52 }]}>{month.format(plan.at)}</Text>
            {planWeek(plan.at).map((at, index) => {
              const planned = displayedAt >= at && displayedAt < at + 86400_000;
              const moved = !beforeMove && plan === demoPlans[5] && index === 5;
              return <Text key={at} style={[s.copy, cell, { paddingVertical: 5, borderRadius: 8 },
                moved && { textDecorationLine: 'line-through' }, planned && { backgroundColor: mint, color: onMint, fontWeight: 'bold' }]}>
                {day.format(at)}
              </Text>;
            })}
          </Pressable>
          );
        })}
      </View>
      <View accessibilityLiveRegion="polite">
        <Text style={s.name}>{title(selected)}</Text>
        <Text style={s.copy}>{date.format(selected.at)} IST</Text>
        {selected === demoPlans[5] && <Text style={s.copy}>{t('Moved from')} {date.format(selected.at - 86400_000)} IST</Text>}
        {!!selected.comment && <Text style={s.copy}>{selected.comment}</Text>}
      </View>
    </BottomSheet>
  );
}
