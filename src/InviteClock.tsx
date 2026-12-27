import { useState } from 'react';
import { Text, View } from 'react-native';
import { BottomSheet } from './Gym';
import { useLanguage } from './Language';
import { Button, useTheme } from './ui';

const ticks = Array.from({ length: 12 }, (_, index) => index);
const pad = (number: number) => String(number).padStart(2, '0');
const readout = { fontSize: 24, lineHeight: 28, fontVariant: ['tabular-nums'] } as const;

export function InviteClock({ value, onChange }: { value: string; onChange: (time: string) => void }) {
  const { t } = useLanguage();
  const { s, inset, mint } = useTheme();
  const [draft, setDraft] = useState<{ hour: number; minute: number }>();
  const [part, setPart] = useState<'hour' | 'minute'>('hour');

  function open() {
    const now = new Date();
    const [hour, minute] = value ? value.split(':').map(Number) : [now.getHours(), now.getMinutes()];
    setPart('hour');
    setDraft({ hour, minute });
  }

  return (
    <View style={[s.fill, { flexBasis: 132, gap: 4 }]}>
      <Text style={s.copy}>{t('Time')}</Text>
      <Button title={value || t('Choose time')} accessibilityLabel={`${t('Time')}: ${value || t('Choose time')}`}
        translateTitle={false} icon="clock"
        style={{ backgroundColor: inset, borderRadius: 12, justifyContent: 'flex-start' }} onPress={open} />
      {draft && (
        <BottomSheet title={t('Choose time')} centered close={() => setDraft(undefined)}
          footer={
            <View style={[s.wrap, { justifyContent: 'flex-end' }]}>
              <Button title="Cancel" onPress={() => setDraft(undefined)} />
              <Button title="Set time" active onPress={() => {
                onChange(`${pad(draft.hour)}:${pad(draft.minute)}`);
                setDraft(undefined);
              }} />
            </View>
          }>
          <Text accessibilityRole="header" style={[s.name, { paddingEnd: 40 }]}>{t('Choose time')}</Text>
          <View style={{ alignItems: 'center', gap: 12 }}>
            <View style={[s.wrap, { alignItems: 'center', justifyContent: 'center', columnGap: 12 }]}>
              <View style={[s.row, { gap: 4 }]}>
                <Button title={pad(draft.hour % 12 || 12)} accessibilityLabel={`${t('Hour')}: ${draft.hour % 12 || 12}`}
                  translateTitle={false} selected={part === 'hour'} textStyle={readout}
                  style={{ minWidth: 48, borderRadius: 12, backgroundColor: inset }} onPress={() => setPart('hour')} />
                <Text accessible={false} aria-hidden style={[s.name, readout]}>:</Text>
                <Button title={pad(draft.minute)} accessibilityLabel={`${t('Minute')}: ${pad(draft.minute)}`}
                  translateTitle={false} selected={part === 'minute'} textStyle={readout}
                  style={{ minWidth: 48, borderRadius: 12, backgroundColor: inset }} onPress={() => setPart('minute')} />
              </View>
              <View style={[s.row, { gap: 4 }]}>
                <Button title="AM" selected={draft.hour < 12} onPress={() => setDraft({ ...draft, hour: draft.hour % 12 })} />
                <Button title="PM" selected={draft.hour >= 12} onPress={() => setDraft({ ...draft, hour: draft.hour % 12 + 12 })} />
              </View>
            </View>
            <View style={{ width: 232, height: 232, borderRadius: 116, backgroundColor: inset }}>
              <View pointerEvents="none" style={{ position: 'absolute', inset: 0, alignItems: 'center',
                transform: [{ rotate: `${part === 'hour' ? draft.hour * 30 : draft.minute * 6}deg` }] }}>
                <View style={{ top: 48, width: 2, height: 68, backgroundColor: mint }} />
              </View>
              {ticks.map((index) => {
                const minute = part === 'minute';
                const number = minute ? index * 5 : index || 12;
                const label = minute ? pad(number) : String(number);
                const angle = index * Math.PI / 6;
                return (
                  <Button key={index} title={label} accessibilityLabel={`${t(minute ? 'Set minute' : 'Set hour')}: ${label}`}
                    translateTitle={false}
                    selected={minute ? draft.minute === number : draft.hour % 12 === index}
                    style={{ position: 'absolute', top: 94 - 94 * Math.cos(angle),
                      left: 94 + 94 * Math.sin(angle), width: 44, minHeight: 44,
                      paddingHorizontal: 0, paddingVertical: 0 }}
                    onPress={() => {
                      if (minute) setDraft({ ...draft, minute: number });
                      else {
                        setDraft({ ...draft, hour: index + (draft.hour >= 12 ? 12 : 0) });
                        setPart('minute');
                      }
                    }} />
                );
              })}
              <View pointerEvents="none" style={{ position: 'absolute', width: 8, height: 8, top: 112,
                left: 112, borderRadius: 4, backgroundColor: mint }} />
            </View>
            {part === 'minute' && (
              <View style={s.row}>
                <Button title="Subtract one minute" icon="minus" iconOnly disabled={draft.minute === 0}
                  onPress={() => setDraft({ ...draft, minute: draft.minute - 1 })} />
                <Text style={s.copy}>{t('Minute')}</Text>
                <Button title="Add one minute" icon="plus" iconOnly disabled={draft.minute === 59}
                  onPress={() => setDraft({ ...draft, minute: draft.minute + 1 })} />
              </View>
            )}
          </View>
        </BottomSheet>
      )}
    </View>
  );
}
