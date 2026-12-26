import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { routinePlan, routinesFor, usePreview } from '../preview';
import { setLabel } from '../sets';
import { Training } from '../Training';
import { SessionList } from '../SessionDetails';
import { lastSet } from '../stats';
import { Button, useTheme } from '../ui';

import { useLanguage } from '../Language';

function MuscleMap({ targets }: { targets: string[] }) {
  const { t } = useLanguage();
  const { s, mint, line, inset } = useTheme();
  const shade = (group: string) => (targets.includes(group) ? mint : line);
  return (
    <View
      style={[
        s.row,
        {
          justifyContent: 'space-evenly',
          backgroundColor: inset,
          borderRadius: 14,
          padding: 8,
        },
      ]}
    >
      {[false, true].map((back) => (
        <View key={String(back)} style={[s.fill, { alignItems: 'center' }]}>
          <Svg width="100%" height={140} viewBox="0 0 110 200" aria-hidden>
            <Circle cx={55} cy={15} r={12} fill={line} />
            {[false, true].map((flip) => (
              <G
                key={String(flip)}
                transform={flip ? 'translate(110 0) scale(-1 1)' : 'translate(0 0)'}
                stroke={inset}
                strokeWidth={1.5}
              >
                <Path fill={line} d="M55 25H48L43 32L26 37L34 66L41 86L35 101L55 110Z" />
                <Path fill={shade('Shoulders')} d="M35 34Q17 34 19 55L31 51Z" />
                <Path fill={shade(back ? 'Triceps' : 'Biceps')} d="M19 54L31 50L27 76L16 75Z" />
                <Path fill={line} d="M16 73L27 76L12 109L5 107Z" />
                <Path
                  fill={shade(back ? 'Back' : 'Chest')}
                  d={back ? 'M54 30L31 39L37 68L54 81Z' : 'M54 38L34 39L30 54Q39 64 54 58Z'}
                />
                <Path fill={shade(back ? '' : 'Core')} d="M54 61L40 63L43 89L54 96Z" />
                <Path fill={shade(back ? 'Glutes' : '')} d="M54 93L38 89L32 112L54 116Z" />
                <Path
                  fill={shade(back ? 'Hamstrings' : 'Quads')}
                  d="M33 110L54 114L49 151L36 151Z"
                />
                <Path fill={line} d="M36 151L49 151L45 189L48 197H29L37 186L33 164Z" />
              </G>
            ))}
          </Svg>
          <Text style={s.label}>{t(back ? 'BACK' : 'FRONT')}</Text>
        </View>
      ))}
    </View>
  );
}

export default function Routines() {
  const { t } = useLanguage();
  const { s, mint, muted, line, tint } = useTheme();
  const { p, update, open } = usePreview();
  const [selected, setSelected] = useState(-1);
  const [settings, setSettings] = useState(false);
  return (
    <View style={{ gap: 20 }}>
      <View style={{ gap: 4 }}>
        <View style={[s.row, { flexWrap: 'wrap', justifyContent: 'space-between' }]}>
          <Text accessibilityRole="header" style={s.title}>
            {t('Routines')}
          </Text>
          <Button title="Create routine" onPress={() => open('Create routine')} />
        </View>
        <Text style={s.copy}>{t('Start a workout or check the plan first.')}</Text>
      </View>
      <View style={{ gap: 12 }}>
        <Text accessibilityRole="header" aria-level={2} style={s.label}>
          {t('ROUTINE TEMPLATES')}
        </Text>
        {routinesFor(p).map((routine, i) => {
          const { name } = routine;
          const { moves, targets, count, plan } = routinePlan(p, routine);
          const description = `${moves.length} ${t(moves.length === 1 ? 'exercise' : 'exercises')} · ${count} ${t(count === 1 ? 'set' : 'sets')}`;
          const expanded = selected === i;
          const planLabel = t(expanded ? 'Hide plan' : 'View plan');
          return (
            <View
              key={name}
              style={[s.card, { gap: 8, padding: 12, borderWidth: 1, borderColor: line }]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${planLabel}: ${name}, ${description.replace(' · ', ', ')}`}
                accessibilityHint="Shows or hides the exercise plan and target muscles"
                aria-expanded={expanded}
                style={({ pressed }) => [s.row, { minHeight: 48, opacity: pressed ? 0.6 : 1 }]}
                onPress={() => setSelected(expanded ? -1 : i)}
              >
                <View style={s.fill}>
                  <Text style={s.name}>{plan ? name : t(name)}</Text>
                  <Text style={[s.copy, { color: muted }]}>{description}</Text>
                </View>
                <View
                  style={[
                    s.row,
                    { backgroundColor: tint, gap: 4, padding: 8, borderRadius: 8, maxWidth: '45%' },
                  ]}
                >
                  <Text style={[s.buttonText, { color: mint, flexShrink: 1 }]}>{planLabel}</Text>
                  <Feather name={expanded ? 'chevron-up' : 'chevron-down'} color={mint} size={16} />
                </View>
              </Pressable>
              <Text numberOfLines={1} style={s.copy}>
                {moves.map(t).join(' · ')}
              </Text>
              <View style={s.row}>
                <Button
                  title="Edit"
                  accessibilityLabel={`Edit routine: ${name}`}
                  onPress={() => open('Edit routine', i)}
                />
                <View style={s.fill}>
                  <Button
                    active
                    title="Start workout"
                    accessibilityLabel={`Start workout: ${name}`}
                    onPress={() => open('Workout', i)}
                  />
                </View>
              </View>
              {expanded && (
                <View style={{ gap: 8, paddingTop: 8 }}>
                  <View style={s.row}>
                    <Text style={[s.label, s.fill]}>{t('EXERCISE')}</Text>
                    <Text style={s.label}>{t('PLAN')}</Text>
                  </View>
                  {moves.map((move) => {
                    const last = lastSet(p.history, move);
                    return (
                      <View
                        key={move}
                        style={[s.row, { borderTopWidth: 1, borderColor: line, paddingTop: 8 }]}
                      >
                        <View style={s.fill}>
                          <Text style={s.buttonText}>{t(move)}</Text>
                          <Text style={s.copy}>
                            {last ? `${t('Last set')}: ${setLabel(last)}` : t('No previous set')}
                          </Text>
                        </View>
                        <Text style={[s.buttonText, { maxWidth: '50%', textAlign: 'right' }]}>
                          {plan?.[move]?.map(setLabel).join('\n') ?? '3 × 8'}
                        </Text>
                      </View>
                    );
                  })}
                  <Text style={s.label}>{t('TARGET MUSCLES')}</Text>
                  <Text style={s.copy}>{targets.map(t).join(' · ')}</Text>
                  <MuscleMap targets={targets} />
                </View>
              )}
            </View>
          );
        })}
      </View>
      <View style={{ gap: 8 }}>
        <Text accessibilityRole="header" aria-level={2} style={s.label}>
          {t('TRAINING TOOLS')}
        </Text>
        <Button title="Identify equipment" onPress={() => open('Equipment')} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Split & training preferences')}
          aria-expanded={settings}
          onPress={() => setSettings(!settings)}
          style={({ pressed }) => [s.button, s.row, { opacity: pressed ? 0.6 : 1 }]}
        >
          <Text style={[s.buttonText, { flexShrink: 1 }]}>{t('Split & training preferences')}</Text>
          <Feather name={settings ? 'chevron-up' : 'chevron-down'} size={16} color={mint} />
        </Pressable>
        {settings && <Training p={p} update={update} />}
      </View>
      <View style={{ gap: 8 }}>
        <SessionList />
      </View>
    </View>
  );
}
