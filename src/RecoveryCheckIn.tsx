import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Text, View } from 'react-native';
import { useLanguage } from './Language';
import { lighterWorkouts, readLighterOption, type LighterPlan } from './lighterWorkout';
import { routinePlan, routinesFor, usePreview } from './preview';
import { useTonicRequest } from './Tonic';
import { Button, useTheme } from './ui';

export function RecoveryCheckIn({ close, start, comeback, chat, reminder }: {
  close: () => void;
  start: (routine: number, plan: LighterPlan) => void;
  comeback?: boolean;
  chat?: (moves: string[]) => ReactNode;
  reminder?: ReactNode;
}) {
  const { p, demoMode } = usePreview();
  const { t } = useLanguage();
  const { s, inset, mint } = useTheme();
  const request = useTonicRequest();
  const pending = useRef<AbortController | null>(null);
  const [tired, setTired] = useState(false);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [discuss, setDiscuss] = useState(false);
  const [preview, setPreview] = useState<{
    routine: number;
    original: ReturnType<typeof lighterWorkouts>['original'];
    plan?: LighterPlan;
    alternative?: LighterPlan;
    ai: boolean;
  }>();
  useEffect(() => () => {
    const controller = pending.current;
    pending.current = null;
    controller?.abort();
  }, []);

  async function pick(routine: number) {
    if (pending.current) return;
    const selected = routinesFor(p)[routine];
    if (!selected) return;
    const { moves, plan } = routinePlan(p, selected);
    const { original, options } = lighterWorkouts(moves, plan);
    let choice = comeback ? options.at(-1) : options[0];
    let ai = false;
    if (!comeback && options.length > 1 && demoMode && Platform.OS === 'web') {
      const controller = new AbortController();
      pending.current = controller;
      setBusy(true);
      const timeout = setTimeout(() => controller.abort(), 13000);
      try {
        const allowed = options.map(({ id }) => id);
        const reply = await request('demo-lighter-workout', JSON.stringify({ options: allowed }), 'application/json', controller.signal);
        const id = readLighterOption(reply, allowed);
        const match = options.find((option) => option.id === id);
        if (match) {
          choice = match;
          ai = true;
        }
      } catch {
        // The preview below explicitly labels the local fallback.
      } finally {
        clearTimeout(timeout);
        if (pending.current !== controller) return;
        pending.current = null;
        setBusy(false);
      }
    }
    setPreview({ routine, original, plan: choice?.plan, alternative: comeback && options.length > 1 ? options[0].plan : undefined, ai });
  }
  function cancelPreview() {
    const controller = pending.current;
    pending.current = null;
    controller?.abort();
    setBusy(false);
    setPreview(undefined);
  }

  if (comeback && discuss) return (
    <>
      {chat?.(preview?.original.map(({ move }) => move) ?? [])}
      <Button title="Back" onPress={() => setDiscuss(false)} />
    </>
  );
  if (busy) return (
    <>
      <Text accessibilityLiveRegion="polite" style={s.copy}>{t('Preparing a lighter preview…')}</Text>
      <Button title="Cancel preview" onPress={cancelPreview} />
    </>
  );
  if (preview) return (
    <>
      <View style={{ gap: 4 }}>
        <Text accessibilityRole="header" aria-level={2} style={s.name}>{t('Lighter workout preview')}</Text>
        {preview.plan && (
          <Text style={s.label}>{t(preview.ai ? 'Option selected by Sarvam AI' : 'Local preview · Sarvam not used')}</Text>
        )}
      </View>
      {preview.plan ? (
        <>
          <Text style={s.copy}>{t('Same exercises and muscle groups, fewer working sets. Keep the effort comfortable; resting is also an option.')}</Text>
          <View style={{ backgroundColor: inset, borderRadius: 12, padding: 12, gap: 8 }}>
            {preview.original.map(({ move, sets }) => (
              <View key={move} style={s.row}>
                <Text style={[s.buttonText, s.fill]}>{t(move)}</Text>
                <Text style={[s.buttonText, { color: mint, fontVariant: ['tabular-nums'] }]}>
                  {sets.length} {'\u2192'} {preview.plan?.[move].length} {t('sets')}
                </Text>
              </View>
            ))}
          </View>
          <View style={{ gap: 8 }}>
            <Text style={s.copy}>{t('Only this workout changes. Your saved routine stays the same.')}</Text>
            <Button title="Start lighter workout" active onPress={() => {
              if (preview.plan) start(preview.routine, preview.plan);
            }} />
            {!!preview.alternative && <Button title="Compare another lighter option" onPress={() => {
              setPreview({ ...preview, plan: preview.alternative, alternative: preview.plan });
            }} />}
          </View>
        </>
      ) : (
        <Text style={s.copy}>{t('There are no extra working sets to remove. Keep your original routine or rest today.')}</Text>
      )}
      {comeback && <Button title="Discuss with Tonic AI" onPress={() => setDiscuss(true)} />}
      <View>
        <View style={s.row}>
          {!comeback && <Button title="Keep original" style={s.fill} onPress={close} />}
          <Button title="Rest today" style={s.fill} onPress={close} />
        </View>
        <Button title="Choose another routine" onPress={cancelPreview} />
      </View>
    </>
  );
  if (picking) return (
    <>
      <Text accessibilityRole="header" aria-level={2} style={s.name}>{t('Choose a routine to preview')}</Text>
      <View style={{ gap: 8 }}>
        {routinesFor(p).map(({ name }, index) => (
          <Button
            key={name}
            title={name}
            translateTitle={!p.templates?.[name]}
            icon="chevron-right"
            iconAfter
            style={s.fieldButton}
            textStyle={[s.fill, { textAlign: 'left' }]}
            onPress={() => void pick(index)}
          />
        ))}
      </View>
      <Button title="Back" onPress={() => setPicking(false)} />
    </>
  );
  if (comeback) return (
    <>
      <Text style={s.name}>{t('It’s been a week since your last logged workout.')}</Text>
      <Text style={s.copy}>{t('Start with fewer sets, talk through what got in the way, or pick a time for your next workout.')}</Text>
      <Button title="Preview a lighter workout" active onPress={() => setPicking(true)} />
      <Button title="Discuss with Tonic AI" outlined onPress={() => setDiscuss(true)} />
      {reminder}
      <Button title="Not now" onPress={close} />
    </>
  );
  if (tired) return (
    <>
      <Text style={s.name}>{t('Take it easier today')}</Text>
      <Text style={s.copy}>{t('If you still want to train, preview a shorter version of your routine. It’s fine to rest instead.')}</Text>
      <Button title="Preview a lighter workout" active onPress={() => setPicking(true)} />
      <Button title="Rest today" onPress={close} />
    </>
  );
  return (
    <>
      <View style={{ gap: 4 }}>
        <Text style={s.label}>{t(demoMode ? 'Demo · Fitbit Air' : 'Health Connect · On this phone')}</Text>
        <Text accessibilityRole="header" aria-level={2} style={s.name}>
          {t(demoMode ? 'Sleep looked short last night. How do you feel today?'
            : 'Your overnight sleep session was shorter than usual. How do you feel today?')}
        </Text>
      </View>
      <Text style={s.copy}>{t('A sleep estimate isn’t a recovery score.')}</Text>
      <View style={{ gap: 4 }}>
        <Button title="I feel tired" active onPress={() => setTired(true)} />
        <View style={s.row}>
          <Button title="I feel fine" style={s.fill} onPress={close} />
          <Button title="Not now" style={s.fill} onPress={close} />
        </View>
      </View>
    </>
  );
}
