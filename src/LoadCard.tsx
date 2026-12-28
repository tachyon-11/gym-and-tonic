import { useEffect, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { tonicLoad, validPriorities } from './load';
import { muscles } from './stats';
import { usePreview } from './preview';
import { useTonicRequest } from './Tonic';
import { useLanguage } from './Language';
import { Button, Choices, useTheme, toggle } from './ui';
import { useWeeklySteps } from './useWeeklySteps';
import type { Profile } from './session';

const focusAreas = [...muscles, 'Cardio'];

export function LoadCard() {
  const tonicRequest = useTonicRequest();
  const { t } = useLanguage();
  const { s, mint, tint } = useTheme();
  const { demoMode, p, previousWorkoutProfile, stepCreditKey, update } = usePreview();
  const steps = useWeeklySteps(demoMode, stepCreditKey);
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<Profile['loadGoal']>();
  const [, setTick] = useState(0);
  useEffect(() => {
    const refresh = () => setTick((value) => value + 1);
    const timer = setInterval(refresh, 60000);
    const subscription = AppState.addEventListener('change', refresh);
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []);
  const now = new Date();
  const { current, week, goal, target, priorities, inputs, context, calibrating } = tonicLoad(
    p,
    now,
    steps,
  );
  const { total, activeDays } = current;
  const before = previousWorkoutProfile && tonicLoad(previousWorkoutProfile, now, steps).current;
  const planned = p.days.length;
  const dayCount = before && before.activeDays !== activeDays
    ? planned ? `${before.activeDays}/${planned} → ${activeDays}/${planned}` : `${before.activeDays} → ${activeDays}`
    : planned ? `${activeDays} / ${planned}` : activeDays;
  const focus = p.focus ?? [];
  async function suggest() {
    setBusy(true);
    setError('');
    setDraft(undefined);
    try {
      const result = await tonicRequest('target', context);
      if (
        !Number.isInteger(result?.target) ||
        result.target < inputs.lower ||
        result.target > inputs.upper ||
        !validPriorities(result.priorities) ||
        typeof result.reason !== 'string' ||
        !result.reason.trim() ||
        result.reason.length > 300
      ) {
        throw new Error('Suggestion outside your target range. Keeping your current goal.');
      }
      setDraft({
        week,
        context,
        target: result.target,
        reason: result.reason,
        priorities: result.priorities,
      });
    } catch (e) {
      setError(
        e instanceof TypeError
          ? 'Couldn’t connect. Please try again.'
          : e instanceof Error
            ? e.message
            : 'Could not fetch a goal.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={{ gap: 12 }}>
      <View style={s.row}>
        <Text style={[s.label, s.fill, { color: mint }]}>{t('TONIC LOAD')}</Text>
        <Text style={s.label}>
          {t(goal ? 'SARVAM GOAL' : calibrating ? 'CALIBRATING' : 'THIS WEEK')}
        </Text>
      </View>
      <View style={[s.row, { flexWrap: 'wrap', justifyContent: 'space-between' }]}>
        <Text style={s.buttonText}>
          {before && before.total !== total ? `${before.total} → ` : ''}{total} / {target} {t('pts')}
        </Text>
        <Text style={s.copy}>
          {dayCount} {t('training days')}
        </Text>
      </View>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel="Weekly load"
        accessibilityValue={{ min: 0, now: Math.min(total, target), max: target }}
        style={{ backgroundColor: tint, borderRadius: 4, height: 8 }}
      >
        <View
          style={{
            backgroundColor: mint,
            borderRadius: 4,
            height: 8,
            width: `${Math.min(100, (total / target) * 100)}%`,
          }}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('Load details')}
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
        style={[s.row, { minHeight: 44 }]}
      >
        <Text style={[s.copy, s.fill]}>
          {total >= target
            ? t('Goal met · no need to add more')
            : `${Math.round((total / target) * 100)}% ${t('of weekly goal')}`}
        </Text>
        <Text style={[s.buttonText, { color: mint }]}>{t('Load details')}</Text>
        <Feather name={expanded ? 'chevron-up' : 'chevron-down'} color={mint} size={16} />
      </Pressable>
      {expanded && (
        <View style={{ gap: 16 }}>
          <View style={{ gap: 4 }}>
            <Text style={s.name}>
              {p.goal.trim() || p.goals.map(t).join(' · ') || t('Stay consistent')}
            </Text>
            <Text style={s.copy}>
              Points reflect reps, relative weight or pace, and effort. They don’t measure recovery or
              safety.
            </Text>
            <Text style={s.copy}>{t('Steps can add a small bonus on days without a logged run.')}</Text>
          </View>
          <View style={{ gap: priorities.length ? 8 : 4 }}>
            {priorities.length ? (
              <>
                <Text style={s.label}>{t('PRIORITY ACTIVITIES')}</Text>
                <Text style={s.name}>{priorities.map(t).join(' · ')}</Text>
                <Text style={s.copy}>
                  Extra credit for progress here. Other activities still count.
                </Text>
              </>
            ) : (
              <>
                <Text style={s.label}>{t('OPTIONAL FOCUS AREAS')}</Text>
                <Choices
                  compact
                  items={focusAreas}
                  selected={focus}
                  pick={(name) => update({ focus: toggle(focus, name) })}
                />
              </>
            )}
          </View>
          <View style={{ gap: 8 }}>
            <View style={{ gap: 4 }}>
              <Text style={s.label}>WEEKLY TARGET / {inputs.lower}–{inputs.upper} PTS</Text>
              <Text style={s.copy}>
                {calibrating
                  ? 'Provisional target. Log two active weeks to personalize it.'
                  : 'Your target uses completed weeks only.'}
              </Text>
              {goal && <Text style={s.copy}>{goal.reason}</Text>}
            </View>
            {!calibrating && (
              <>
                <Text style={s.copy}>
                  Share four weeks of activity totals, written goal, tags, focus and planned days
                  with Sarvam. No contacts or notes.
                </Text>
                <Button
                  title={busy ? 'Thinking…' : 'Suggest weekly goal'}
                  disabled={busy}
                  onPress={suggest}
                />
                {!!error && <Text style={s.error}>{error}</Text>}
                {draft?.context === context && (
                  <View style={{ gap: 4 }}>
                    <Text style={s.name}>{draft.target} points</Text>
                    <Text style={s.copy}>
                      {draft.priorities.join(' · ') || 'General goal weighting'}
                    </Text>
                    <Text style={s.copy}>{draft.reason}</Text>
                    <Button
                      active
                      title="Use this goal"
                      onPress={() => {
                        update({ loadGoal: draft });
                        setDraft(undefined);
                      }}
                    />
                  </View>
                )}
              </>
            )}
          </View>
        </View>
      )}
    </View>
  );
}
