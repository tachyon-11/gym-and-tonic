import { useEffect, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Feather } from '@expo/vector-icons';
import { tonicLoad, validPriorities } from './load';
import { exampleHistory, muscles } from './stats';
import { usePreview } from './preview';
import { tonicRequest } from './Tonic';
import { Button, Choices, useTheme, toggle } from './ui';
import type { Profile } from './session';

const circumference = 2 * Math.PI * 60;

function demo(now: Date) {
  const runs = Array.from({ length: 6 }, (_, i) => {
    const date = new Date(now);
    date.setDate(date.getDate() - 7 * i);
    return { date: date.toISOString(), effort: 6, km: 5, minutes: 30 + i };
  });
  return { history: exampleHistory(now), runs };
}

export function LoadCard() {
  const { s, mint, ink, line, dark, tint } = useTheme();
  const { p, update } = usePreview();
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
  const sample =
    p.history.length > 0 && p.history.every((e) => e.date === 'Demo') && !p.runs?.length;
  const now = new Date();
  const { current, week, goal, target, priorities, inputs, context, calibrating } = tonicLoad(
    sample ? { ...p, ...demo(now) } : p,
    now,
  );
  const { total, activeDays } = current;
  const arc = circumference * Math.min(1, total / target);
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
          ? 'Start npm run voice with your Sarvam key to get a suggestion.'
          : e instanceof Error
            ? e.message
            : 'Could not fetch a goal.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={[s.card, { backgroundColor: dark ? '#14282a' : tint }]}>
      <View style={s.row}>
        <Text style={[s.label, s.fill, { color: mint }]}>TONIC LOAD</Text>
        <Text style={[s.label, { fontSize: 10 }]}>
          {sample
            ? 'SAMPLE WEEK'
            : goal
              ? 'SARVAM GOAL'
              : calibrating
                ? 'CALIBRATING'
                : 'THIS WEEK'}
        </Text>
      </View>
      <View style={[s.row, { gap: 18 }]}>
        <View style={{ alignItems: 'center', gap: 6 }}>
          <View style={{ width: 140, height: 140, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={140} height={140} style={{ position: 'absolute' }}>
              <Circle cx={70} cy={70} r={60} fill="none" stroke={line} strokeWidth={11} />
              {arc > 0 && (
                <Circle
                  cx={70}
                  cy={70}
                  r={60}
                  fill="none"
                  stroke={mint}
                  strokeWidth={11}
                  strokeDasharray={[arc, circumference]}
                  transform="rotate(-90 70 70)"
                />
              )}
            </Svg>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{ maxWidth: 98, color: ink, fontWeight: '900', fontSize: 34 }}
            >
              {total}
            </Text>
            <Text style={[s.label, { fontSize: 10 }]}>POINTS</Text>
          </View>
          <Text style={s.buttonText}>
            {total} / {target} pts
          </Text>
          <Text style={s.label}>WEEKLY GOAL</Text>
        </View>
        <View style={[s.fill, { gap: 10 }]}>
          <Text style={[s.label, { color: mint }]}>YOUR GOAL</Text>
          <Text style={s.name} numberOfLines={4}>
            {p.goal.trim() || p.goals.join(' · ') || 'Stay consistent'}
          </Text>
          <Text style={s.copy}>
            {activeDays}
            {p.days.length ? ` / ${p.days.length}` : ''} training days
          </Text>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Load details"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
        style={[s.row, { paddingVertical: 6 }]}
      >
        <Text style={[s.copy, s.fill]}>
          {total >= target
            ? 'Goal met · no need to add more'
            : `${Math.round((total / target) * 100)}% of weekly goal`}
        </Text>
        <Text style={[s.buttonText, { color: mint }]}>Load details</Text>
        <Feather name={expanded ? 'chevron-up' : 'chevron-down'} color={mint} size={16} />
      </Pressable>
      {expanded && (
        <>
          <Text style={s.copy}>
            Points reflect reps, relative weight or running pace, and effort. The ring fills at your
            goal; points keep counting. This is an estimate, not a recovery or safety rating.
          </Text>
          <Text style={s.copy}>
            {sample
              ? 'Example training history. Log your first workout or run to switch to your own data.'
              : calibrating
                ? 'Provisional target. Log two active weeks to personalize it.'
                : 'Based on completed weeks only. The goal stays steady as you log this week.'}
          </Text>
          {priorities.length ? (
            <>
              <Text style={s.label}>PRIORITY ACTIVITIES</Text>
              <Text style={s.name}>{priorities.join(' · ')}</Text>
              <Text style={s.copy}>
                These earn extra credit, especially above your usual performance. Other activities
                still count.
              </Text>
            </>
          ) : (
            <>
              <Text style={s.label}>OPTIONAL FOCUS AREAS</Text>
              <Text style={s.copy}>
                Choose muscles to emphasize when you don’t have a specific target exercise.
              </Text>
              <Choices
                items={muscles}
                selected={focus}
                pick={(name) => update({ focus: toggle(focus, name) })}
              />
            </>
          )}
          <Text style={s.label}>
            WEEKLY TARGET / {inputs.lower}–{inputs.upper} PTS
          </Text>
          {goal && <Text style={s.copy}>{goal.reason}</Text>}
          {!calibrating && (
            <>
              <Text style={s.copy}>
                Share {sample ? 'sample' : 'four weeks of'} activity totals, written goal, tags,
                focus and planned days with Sarvam. No contacts or notes.
              </Text>
              <Button
                title={busy ? 'Thinking…' : 'Suggest weekly goal'}
                disabled={busy}
                onPress={suggest}
              />
              {!!error && <Text style={s.error}>{error}</Text>}
              {draft?.context === context && (
                <>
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
                </>
              )}
            </>
          )}
        </>
      )}
    </View>
  );
}
