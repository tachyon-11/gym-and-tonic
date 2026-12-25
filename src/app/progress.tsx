import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Svg, { Circle, G, Line, Polygon, Polyline, Text as Label } from 'react-native-svg';
import { usePreview } from '../preview';
import { setLabel } from '../sets';
import { Progress } from '../Training';
import { Button, Choices, useTheme, toggle } from '../ui';
import { exampleHistory, muscles, weeklyStats } from '../stats';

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

function Trend({ series }: { series: Series[] }) {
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
            <Label x={46} y={y + 4} textAnchor="end" fontSize={11} fill={muted}>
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
                  x: left + (i * (308 - left)) / (weeks - 1),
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
                .filter((_, i) => i === 0 || i === points.length - 1 || i === nums.indexOf(max))
                .map(({ x, y, v }) => (
                  <Label
                    key={x}
                    x={Math.max(24, Math.min(296, x))}
                    y={y - 10}
                    textAnchor="middle"
                    fontSize={11}
                    fill={ink}
                  >
                    {Number(v.toFixed(1))}
                  </Label>
                ))}
          </G>
        );
      })}
      <Label x={left} y={148} fontSize={11} fill={muted}>
        {weeks - 1}w ago
      </Label>
      <Label x={315} y={148} textAnchor="end" fontSize={11} fill={muted}>
        This week
      </Label>
    </Svg>
  );
}

export default function ProgressScreen() {
  const { s, mint, ink, muted, inset, chart: colors } = useTheme();
  const { p, update, token } = usePreview();
  const [weeks, setWeeks] = useState(4);
  const [rangeOpen, setRangeOpen] = useState(false);
  const [mode, setMode] = useState('Body part');
  const [exercises, setExercises] = useState(['Bench']);
  const [expanded, setExpanded] = useState(false);
  const [metric, setMetric] = useState('Top weight');
  const [logging, setLogging] = useState(false);
  const [examples] = useState(exampleHistory);
  const sample =
    p.history.some((e) => e.date === 'Demo') &&
    !p.runs?.length &&
    !p.history.some((e) => e.date !== 'Demo');
  const today = new Date();
  const { buckets, volume, sets, distribution, unassigned } = weeklyStats(
    sample ? examples : p.history,
    weeks,
    today,
    p.runs,
  );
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
        <Text style={[s.title, s.fill]}>Progress</Text>
        <Text style={[s.label, { color: mint }]}>{sample ? 'SAMPLE DATA' : 'YOUR LOG'}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Range: Last ${weeks} weeks`}
        aria-expanded={rangeOpen}
        onPress={() => setRangeOpen(!rangeOpen)}
        style={[s.button, s.row]}
      >
        <Text style={[s.buttonText, s.fill]}>Range</Text>
        <Text style={s.copy}>Last {weeks} weeks</Text>
        <Feather name={rangeOpen ? 'chevron-up' : 'chevron-down'} size={18} color={ink} />
      </Pressable>
      {rangeOpen && (
        <Choices
          items={['4 weeks', '8 weeks', '12 weeks']}
          selected={[`${weeks} weeks`]}
          pick={(value) => {
            setWeeks(parseInt(value, 10));
            setRangeOpen(false);
          }}
        />
      )}
      <View style={s.card}>
        <Text style={s.label}>CONSISTENCY</Text>
        <View style={s.row}>
          {[
            [activeDays, 'Days'],
            [sets.length, 'Sets'],
            [Number(volume.toFixed(1)).toLocaleString(), 'Volume · kg × reps'],
          ].map(([n, title]) => (
            <View key={title} style={{ flexGrow: 1 }}>
              <Text style={s.name}>{n}</Text>
              <Text style={s.copy}>{title}</Text>
            </View>
          ))}
        </View>
        <View style={[s.row, { alignItems: 'flex-end', gap: 5 }]}>
          {buckets.map(({ days }, i) => (
            <View key={i} style={[s.fill, { alignItems: 'center', gap: 5 }]}>
              <Text style={s.copy}>{days.size}</Text>
              <View
                style={{
                  width: '75%',
                  height: Math.max(3, days.size * 15),
                  borderRadius: 5,
                  backgroundColor: i === weeks - 1 ? mint : colors[2],
                }}
              />
            </View>
          ))}
        </View>
        <View style={s.row}>
          <Text style={[s.copy, s.fill]}>{weeks - 1}w ago</Text>
          <Text style={s.copy}>This week</Text>
        </View>
        <Text style={s.label}>
          THIS WEEK · {buckets[weeks - 1].days.size}
          {p.days.length ? ` / ${p.days.length}` : ''} DAYS
        </Text>
        <View style={s.row}>
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label, i) => {
            const week = buckets[weeks - 1];
            const date = new Date(week.end);
            date.setDate(date.getDate() - 7 + i);
            const trained = week.days.has(date.toDateString());
            return (
              <View
                key={i}
                accessible
                accessibilityLabel={`${date.toDateString()}, ${trained ? 'trained' : date > today ? 'upcoming' : 'no log'}`}
                style={[s.fill, { alignItems: 'center', gap: 6 }]}
              >
                <Text style={s.label}>{label}</Text>
                <Feather
                  name={trained ? 'check-circle' : 'circle'}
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
        {!sets.length ? (
          <Text style={s.copy}>
            No dated sets in this range. Try a longer period or log a workout.
          </Text>
        ) : mode === 'Body part' ? (
          <>
            <Text style={s.label}>SETS BY PRIMARY MUSCLE</Text>
            <Radar values={distribution} />
            {!!unassigned && <Text style={s.copy}>{unassigned} sets unclassified.</Text>}
          </>
        ) : (
          <>
            <Text style={s.label}>EXERCISE TREND / WEEKLY</Text>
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
              const weeksAgo = values.length - 1 - index;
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
                        : `${Number(latest.toFixed(1))} ${unit} · ${weeksAgo ? `${weeksAgo} ${weeksAgo === 1 ? 'week' : 'weeks'} ago` : 'This week'}`}
                    </Text>
                  </View>
                </View>
              );
            })}
            {series.some((line) => line.values.some((v) => v !== null)) ? (
              <Trend series={series} />
            ) : (
              <Text style={s.copy}>No weights logged. Select Most reps to view your trend.</Text>
            )}
            <Text style={s.label}>LATEST SETS</Text>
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
    </>
  );
}
