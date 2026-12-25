import { Feather } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';
import { routines, routinePlan, usePreview } from '../preview';
import { weeklyBuckets } from '../stats';
import { Button, useTheme } from '../ui';

export default function Workout() {
  const { p, open } = usePreview();
  const { s, ink, muted, surface, line } = useTheme();
  const today = new Date();
  const week = weeklyBuckets(p.history, 1, today, p.runs)[0];
  return (
    <>
      <View style={s.row}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label, i) => {
          const day = new Date(week.end);
          day.setDate(day.getDate() - 7 + i);
          const done = week.days.has(day.toDateString());
          const current = day.toDateString() === today.toDateString();
          return (
            <View
              key={i}
              style={[s.fill, { alignItems: 'center', gap: 6 }]}
              accessible
              accessibilityLabel={`${day.toDateString()}${done ? ', trained' : ''}`}
            >
              <Text style={s.label}>{label}</Text>
              <View
                style={{
                  width: 30,
                  height: 30,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 15,
                  borderWidth: current ? 1 : 0,
                  borderColor: ink,
                  backgroundColor: done ? ink : surface,
                }}
              >
                {done ? (
                  <Feather name="check" size={16} color={surface} />
                ) : (
                  <Text style={s.buttonText}>{day.getDate()}</Text>
                )}
              </View>
            </View>
          );
        })}
      </View>
      <Button active title="Start workout" onPress={() => open('Log session')} />
      <Text style={[s.name, { marginTop: 8 }]}>Your routines</Text>
      {routines.map((routine, i) => {
        const { moves, count } = routinePlan(p, routine);
        return (
          <Pressable
            key={routine.name}
            accessibilityRole="button"
            onPress={() => open('Workout', i)}
            style={[s.row, { minHeight: 68, borderTopColor: line, borderTopWidth: 1 }]}
          >
            <View style={s.fill}>
              <Text style={s.name}>{routine.name}</Text>
              <Text style={s.copy}>
                {moves.length} exercises · {count} sets
              </Text>
            </View>
            <Feather name="arrow-right" size={20} color={muted} />
          </Pressable>
        );
      })}
      <View style={s.wrap}>
        <Button title="Ask coach" onPress={() => open('Ask coach')} />
        <Button title="Identify equipment" onPress={() => open('Equipment')} />
      </View>
    </>
  );
}
