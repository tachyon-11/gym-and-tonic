import { type ComponentRef, useRef, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Miniature } from '../Brand';
import { recordingDemo } from '../demoProfile';
import Svg, { Circle, G, Line, Polygon, Polyline, Text as Label } from 'react-native-svg';
import { usePreview } from '../preview';
import { setLabel } from '../sets';
import { Progress } from '../Training';
import { Button, Choices, Field, useTheme, toggle } from '../ui';
import {
  muscles,
  presets,
  progressRange,
  weeklyStats,
  type Period,
} from '../stats';

import { useLanguage } from '../Language';

function DateField({
  label,
  value,
  onChange,
  max,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  max: string;
}) {
  const { s, ink, inset, dark } = useTheme();
  if (Platform.OS !== 'web')
    return (
      <Field
        label={label}
        value={value}
        placeholder="YYYY-MM-DD"
        maxLength={10}
        onChangeText={onChange}
      />
    );
  return (
    <View style={{ gap: 5 }}>
      <Text style={s.copy}>{label}</Text>
      <input
        aria-label={label}
        type="date"
        max={max}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{
          background: inset,
          color: ink,
          colorScheme: dark ? 'dark' : 'light',
          border: 0,
          borderRadius: 11,
          padding: 10,
          minHeight: 44,
          boxSizing: 'border-box',
          fontSize: 16,
        }}
      />
    </View>
  );
}

function Radar({ values }: { values: number[] }) {
  const { mint, line, muted } = useTheme();
  const peak = Math.max(...values, 1);
  function point(i: number, r: number) {
    const angle = (i * Math.PI) / 3;
    return { x: 160 + r * Math.sin(angle), y: 116 - r * Math.cos(angle) };
  }
  function polygon(scale: number, weighted = false) {
    return values
      .map((v, i) => {
        const { x, y } = point(i, scale * (weighted ? v / peak : 1));
        return `${x},${y}`;
      })
      .join(' ');
  }
  return (
    <Svg width="100%" height={230} viewBox="0 0 320 232">
      {[20, 40, 60, 80].map((r) => (
        <Polygon key={r} points={polygon(r)} stroke={line} fill="none" />
      ))}
      {muscles.map((name, i) => {
        const edge = point(i, 80);
        return <Line key={name} x1={160} y1={116} x2={edge.x} y2={edge.y} stroke={line} />;
      })}
      <Polygon
        points={polygon(80, true)}
        fill={mint}
        fillOpacity={0.2}
        stroke={mint}
        strokeWidth={2}
      />
      {muscles.map((name, i) => {
        const label = point(i, 107);
        return (
          <Label
            key={name}
            x={label.x}
            y={label.y + 4}
            textAnchor="middle"
            fontFamily="sans-serif"
            fontWeight="600"
            fontSize={12}
            fill={muted}
          >
            {name} {values[i]}
          </Label>
        );
      })}
    </Svg>
  );
}

type Series = { name: string; color: string; values: (number | null)[] };

function Trend({ series, first, last }: { series: Series[]; first: string; last: string }) {
  const { ink, line, muted } = useTheme();
  const nums = series.flatMap(({ values }) => values.filter((v) => v !== null));
  const max = Math.max(...nums),
    min = Math.min(...nums);
  const weeks = series[0].values.length;
  const compare = series.length > 1;
  const left = compare ? 54 : 12;
  return (
    <Svg width="100%" height={152} viewBox="0 0 320 152">
      {[24, 72, 120].map((y) => (
        <G key={y}>
          <Line x1={left} x2={312} y1={y} y2={y} stroke={line} strokeDasharray="4 4" />
          {compare && (max !== min || y === 72) && (
            <Label x={46} y={y + 4} textAnchor="end" fontSize={12} fill={muted}>
              {Number((max - ((y - 24) * (max - min)) / 96).toFixed(1))}
            </Label>
          )}
        </G>
      ))}
      {series.map(({ name, color, values }) => {
        const points = values.flatMap((v, i) =>
          v === null
            ? []
            : [
                {
                  x: weeks === 1 ? (left + 308) / 2 : left + (i * (308 - left)) / (weeks - 1),
                  y: max === min ? 72 : 120 - ((v - min) * 96) / (max - min),
                  v,
                },
              ],
        );
        return (
          <G key={name}>
            {points.length > 1 && (
              <Polyline
                points={points.map(({ x, y }) => `${x},${y}`).join(' ')}
                fill="none"
                stroke={color}
                strokeWidth={3}
              />
            )}
            {points.map(({ x, y }) => (
              <Circle key={x} cx={x} cy={y} r={4} fill={color} />
            ))}
            {!compare &&
              points
                .filter((_, i) => weeks <= 5 || i === 0 || i === points.length - 1 || i === nums.indexOf(max))
                .map(({ x, y, v }) => (
                  <Label
                    key={x}
                    x={Math.max(24, Math.min(296, x))}
                    y={y - 10}
                    textAnchor="middle"
                    fontSize={12}
                    fill={ink}
                  >
                    {Number(v.toFixed(1))}
                  </Label>
                ))}
          </G>
        );
      })}
      <Label x={left} y={148} fontSize={12} fill={muted}>
        {first}
      </Label>
      <Label x={315} y={148} textAnchor="end" fontSize={12} fill={muted}>
        {last}
      </Label>
    </Svg>
  );
}

export default function ProgressScreen() {
  const { t } = useLanguage();
  const { s, mint, ink, muted, inset, surface, chart: colors } = useTheme();
  const { p, update, token } = usePreview();
  const [period, setPeriod] = useState<Period>(() => {
    if (!recordingDemo) return 'Last 4 weeks';
    const start = new Date();
    const to = start.toLocaleDateString('sv-SE');
    start.setDate(start.getDate() - (start.getDay() + 6) % 7 - 21);
    return { from: start.toLocaleDateString('sv-SE'), to };
  });
  const [custom, setCustom] = useState<{ from: string; to: string }>();
  const trigger = useRef<ComponentRef<typeof Pressable>>(null);
  const [anchor, setAnchor] = useState<{ top: number; right: number }>();
  const { width, height } = useWindowDimensions();
  const closeRange = () => setAnchor(undefined);
  const [mode, setMode] = useState('Body part');
  const [exercises, setExercises] = useState(['Bench']);
  const [expanded, setExpanded] = useState(false);
  const [metric, setMetric] = useState('Top weight');
  const [chartData, setChartData] = useState(false);
  const [logging, setLogging] = useState(false);
  const today = new Date();
  const range = progressRange(period, today)!;
  const iso = (date: Date) => date.toLocaleDateString('sv-SE');
  const label = (date: Date) =>
    date.toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric',
    });
  const first = label(range.start);
  const last = label(range.end);
  const title = typeof period === 'string' ? t(period) : first === last ? first : `${first} – ${last}`;
  const valid = custom && progressRange(custom, today);
  const { buckets, volume, sets, distribution, unassigned } = weeklyStats(
    p.history,
    range.start,
    range.end,
    p.runs,
  );
  const weeks = buckets.length;
  const weekLabel = (index: number) => {
    const monday = new Date(buckets[index].end);
    monday.setDate(monday.getDate() - 7);
    return today < buckets[index].end ? 'This week' : `Week of ${label(monday)}`;
  };
  const moves = Array.from(new Set(sets.map((e) => e.lift)));
  const available = exercises.filter((name) => moves.includes(name));
  const chosen = available.length ? available : moves.slice(0, 1);
  const series = chosen.map((name, index) => ({
    name,
    color: colors[index] ?? `hsl(${(index * 137) % 360}, 80%, 43%)`,
    values: buckets.map((bucket) => {
      const entries = bucket.sets.filter(
        (e) => e.lift === name && (metric === 'Top weight' || e.reps !== null),
      );
      if (!entries.length) return null;
      if (metric === 'Most reps') return Math.max(...entries.map((e) => e.reps ?? 0));
      const weighted = entries.filter((e) => e.kg !== null);
      if (!weighted.length) return null;
      if (metric === 'Volume')
        return weighted.reduce((sum, e) => sum + (e.kg ?? 0) * (e.reps ?? 0), 0);
      return Math.max(...weighted.map((e) => e.kg ?? 0));
    }),
  }));
  const unit = metric === 'Most reps' ? 'reps' : metric === 'Volume' ? 'kg × reps' : 'kg';
  const activeDays = buckets.reduce((sum, b) => sum + b.days.size, 0);
  return (
    <>
      <View style={s.row}>
        <Text accessibilityRole="header" aria-level={2} style={[s.name, s.fill]}>{t('CONSISTENCY')}</Text>
        <Pressable
          ref={trigger}
          accessibilityRole="button"
          accessibilityLabel={`Range: ${title}`}
          aria-expanded={!!anchor}
          onPress={() => {
            setCustom(typeof period === 'string' ? undefined : period);
            trigger.current?.measureInWindow((x, y, w, h) => {
              setAnchor({ top: y + h + 4, right: width - x - w });
            });
          }}
          style={[s.row, { minHeight: 44, maxWidth: '60%' }]}
        >
          <Text style={[s.buttonText, { color: mint, flexShrink: 1, textAlign: 'right' }]}>
            {title}
          </Text>
          <Feather name={anchor ? 'chevron-up' : 'chevron-down'} size={16} color={mint} />
        </Pressable>
      </View>
      {anchor && (
        <Modal transparent onRequestClose={closeRange}>
          <View
            style={[
              s.fill,
              {
                alignItems: 'flex-end',
                paddingTop: Math.max(12, Math.min(anchor.top, height - 360)),
                paddingRight: Math.max(12, Math.min(anchor.right, width - 272)),
                paddingBottom: 16,
              },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close date range"
              onPress={closeRange}
              style={[StyleSheet.absoluteFill, { backgroundColor: '#0003' }]}
            />
            <ScrollView
              keyboardShouldPersistTaps="handled"
              style={{ flexGrow: 0, width: Math.min(260, width - 24), borderRadius: 16 }}
              contentContainerStyle={{backgroundColor: surface, padding: 16, gap: 12}}
            >
              {custom ? (
                <>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setCustom(undefined)}
                    style={[s.row, { minHeight: 44 }]}
                  >
                    <Feather name="chevron-left" size={18} color={mint} />
                    <Text style={s.buttonText}>{t('Custom dates')}</Text>
                  </Pressable>
                  <DateField
                    label="From"
                    value={custom.from}
                    max={iso(today)}
                    onChange={(from) => setCustom({ ...custom, from })}
                  />
                  <DateField
                    label="To"
                    value={custom.to}
                    max={iso(today)}
                    onChange={(to) => setCustom({ ...custom, to })}
                  />
                  {!valid && (
                    <Text accessibilityRole="alert" style={s.error}>
                      Use valid dates in order, ending today or earlier.
                    </Text>
                  )}
                  <Button
                    title="Apply range"
                    active
                    disabled={!valid}
                    onPress={() => {
                      setPeriod(custom);
                      closeRange();
                    }}
                  />
                </>
              ) : (
                <View>
                  {[...presets, 'Custom dates' as const].map((item) => (
                    <Pressable
                      key={item}
                      accessibilityRole="button"
                      accessibilityLabel={item}
                      accessibilityState={{ selected: period === item }}
                      style={[s.row, { minHeight: 44 }]}
                      onPress={() => {
                        if (item === 'Custom dates') {
                          setCustom({ from: iso(range.start), to: iso(range.end) });
                        } else {
                          setPeriod(item);
                          closeRange();
                        }
                      }}
                    >
                      <Text style={[s.buttonText, s.fill, period === item && { color: mint }]}>
                        {item}
                      </Text>
                      {period === item && <Feather name="check" size={18} color={mint} />}
                      {item === 'Custom dates' && (
                        <Feather name="chevron-right" size={18} color={muted} />
                      )}
                    </Pressable>
                  ))}
                </View>
              )}
            </ScrollView>
          </View>
        </Modal>
      )}
      <View style={s.card}>
        <View style={[s.row, { flexWrap: 'wrap', alignItems: 'flex-start', gap: 12 }]}>
          {[
            [activeDays, 'Days'],
            [sets.length, 'Sets'],
            [Number(volume.toFixed(1)).toLocaleString(), 'Volume · kg × reps'],
          ].map(([n, title]) => (
            <View key={title} style={{ flexGrow: 1 }}>
              <Text style={[s.name, { fontVariant: ['tabular-nums'] }]}>{n}</Text>
              <Text style={s.copy}>{t(String(title))}</Text>
            </View>
          ))}
        </View>
        <ScrollView
          horizontal
          contentContainerStyle={{ flexDirection: 'column', flexGrow: 1, gap: 8 }}
        >
          <View style={[s.row, { alignItems: 'flex-end', gap: 4 }]}>
            {buckets.map(({ days }, i) => (
              <View
                key={i}
                accessible
                accessibilityLabel={`${weekLabel(i)}, ${days.size} days`}
                style={[s.fill, { minWidth: 16, alignItems: 'center', gap: 4 }]}
              >
                <Text style={s.copy}>{days.size}</Text>
                <View
                  style={{
                    width: '75%',
                    height: Math.max(3, days.size * 15),
                    borderRadius: 4,
                    backgroundColor: mint,
                    opacity: i === weeks - 1 ? 1 : 0.6,
                  }}
                />
              </View>
            ))}
          </View>
          <View style={s.row}>
            <Text style={[s.copy, s.fill]}>{first}</Text>
            {first !== last && <Text style={s.copy}>{last}</Text>}
          </View>
        </ScrollView>
        <Text style={s.label}>
          {weekLabel(weeks - 1).toUpperCase()} · {buckets[weeks - 1].days.size}
          {p.days.length ? ` / ${p.days.length}` : ''} DAYS
        </Text>
        <View style={s.row}>
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label, i) => {
            const week = buckets[weeks - 1];
            const date = new Date(week.end);
            date.setDate(date.getDate() - 7 + i);
            const outside = date < range.start || date > range.end;
            const trained = week.days.has(date.toDateString());
            return (
              <View
                key={i}
                accessible
                accessibilityLabel={`${date.toDateString()}, ${trained ? 'trained' : outside ? 'outside range' : 'no log'}`}
                style={[s.fill, { alignItems: 'center', gap: 6 }]}
              >
                <Text style={s.label}>{label}</Text>
                <Feather
                  name={trained ? 'check-circle' : outside ? 'minus' : 'circle'}
                  size={19}
                  color={trained ? mint : muted}
                />
              </View>
            );
          })}
        </View>
      </View>
      <Choices items={['Body part', 'Exercise']} selected={[mode]} pick={setMode} />
      <View style={s.card}>
        {!!sets.length && (
          <Button
            icon="list"
            title={chartData ? 'Hide chart data' : 'View chart data'}
            onPress={() => setChartData(!chartData)}
          />
        )}
        {!sets.length ? (
          <Text style={s.copy}>
            No dated sets in this range. Try a longer period or log a workout.
          </Text>
        ) : mode === 'Body part' ? (
          <>
            <Text style={s.label}>{t('SETS BY PRIMARY MUSCLE')}</Text>
            <Radar values={distribution} />
            {chartData &&
              muscles.map((name, index) => (
                <Text key={name} style={s.copy}>
                  {name}: {distribution[index]} {distribution[index] === 1 ? 'set' : 'sets'}
                </Text>
              ))}
            {!!unassigned && <Text style={s.copy}>{unassigned} sets unclassified.</Text>}
          </>
        ) : (
          <>
            <Text style={s.label}>{t('EXERCISE TREND / WEEKLY')}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Choose exercises"
              aria-expanded={expanded}
              onPress={() => setExpanded(!expanded)}
              style={[s.button, s.row]}
            >
              <Feather name="layers" size={18} color={mint} />
              <Text style={[s.buttonText, s.fill]}>
                {chosen.length === 1 ? chosen[0] : `${chosen.length} exercises selected`}
              </Text>
              <Feather name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={ink} />
            </Pressable>
            {expanded && (
              <View style={{ backgroundColor: inset, padding: 10, borderRadius: 12 }}>
                {moves.map((name) => {
                  const checked = chosen.includes(name);
                  const disabled = checked && chosen.length === 1;
                  return (
                    <Pressable
                      key={name}
                      accessibilityRole="checkbox"
                      accessibilityLabel={name}
                      aria-checked={checked}
                      aria-disabled={disabled}
                      disabled={disabled}
                      style={[s.row, { minHeight: 44 }]}
                      onPress={() => setExercises(toggle(chosen, name))}
                    >
                      <Feather
                        name={checked ? 'check-square' : 'square'}
                        color={checked ? mint : muted}
                        size={19}
                      />
                      <Text style={s.copy}>{name}</Text>
                    </Pressable>
                  );
                })}
                <Button title="Done" active onPress={() => setExpanded(false)} />
              </View>
            )}
            <Choices
              items={['Top weight', 'Volume', 'Most reps']}
              selected={[metric]}
              pick={setMetric}
            />
            {series.map(({ name, color, values }) => {
              const index = values.findLastIndex((value) => value !== null);
              const latest = values[index];
              return (
                <View key={name} style={s.row}>
                  <View
                    style={{ backgroundColor: color, width: 12, height: 12, borderRadius: 6 }}
                  />
                  <View style={s.fill}>
                    <Text style={s.buttonText}>{name}</Text>
                    <Text style={s.copy}>
                      {latest == null
                        ? 'No weight'
                        : `${Number(latest.toFixed(1))} ${unit} · ${weekLabel(index)}`}
                    </Text>
                  </View>
                </View>
              );
            })}
            {series.some((line) => line.values.some((v) => v !== null)) ? (
              <Trend series={series} first={first} last={first === last ? '' : last} />
            ) : (
              <Text style={s.copy}>{t('No weights logged. Select Most reps to view your trend.')}</Text>
            )}
            {chartData && (
              <>
                <Text accessibilityRole="header" aria-level={2} style={s.name}>
                  Weekly {metric.toLowerCase()}
                </Text>
                <Text style={s.copy}>{t('Weeks without a value are omitted.')}</Text>
                {series.map(({ name, values }) => (
                  <View key={name} style={{ gap: 4 }}>
                    <Text style={s.buttonText}>{name}</Text>
                    {values.every((value) => value === null) && (
                      <Text style={s.copy}>{t('No values in this range.')}</Text>
                    )}
                    {values.map((value, index) =>
                      value === null ? null : (
                        <Text key={index} style={s.copy}>
                          {weekLabel(index)}: {Number(value.toFixed(1))} {unit}
                        </Text>
                      ),
                    )}
                  </View>
                ))}
              </>
            )}
            <Text style={s.label}>{t('LATEST SETS')}</Text>
            {sets
              .filter((e) => chosen.includes(e.lift))
              .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
              .slice(0, 4)
              .map((entry, i) => (
                <View key={i} style={{ gap: 4 }}>
                  <View style={s.row}>
                    <Text style={[s.copy, s.fill]}>
                      {chosen.length > 1 ? `${entry.lift} · ` : ''}
                      {new Date(entry.date).toLocaleDateString()}
                      {entry.setNumber ? ` · Set ${entry.setNumber}` : ''}
                    </Text>
                    <Text style={s.buttonText}>{setLabel(entry)}</Text>
                  </View>
                  {!!entry.note && <Text style={[s.copy, { color: mint }]}>{entry.note}</Text>}
                </View>
              ))}
          </>
        )}
      </View>
      {!token && (
        <Button
          title={logging ? 'Hide exercise log' : 'Manage logged sets'}
          onPress={() => setLogging(!logging)}
        />
      )}
      {logging && <Progress p={p} update={update} />}
      <Miniature scene="Progress" />
    </>
  );
}
