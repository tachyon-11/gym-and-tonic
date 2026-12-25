import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

export const mint = '#00F19F';
export const s = StyleSheet.create({
  base: { flex: 1, backgroundColor: '#06090c', alignItems: 'center', justifyContent: 'center' },
  frame: {
    flex: 1,
    width: '100%',
    maxWidth: 412,
    backgroundColor: '#0d1318',
    overflow: 'hidden',
  },
  body: { padding: 16, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  wrap: { flexDirection: 'row', gap: 7, flexWrap: 'wrap' },
  fill: { flex: 1 },
  card: { padding: 16, gap: 13, backgroundColor: '#192229', borderRadius: 19 },
  title: { fontSize: 25, fontWeight: '800', color: 'white' },
  name: { fontSize: 17, fontWeight: '700', color: 'white' },
  label: { fontSize: 11, fontWeight: '800', letterSpacing: 1.3, color: '#a7bbc8' },
  copy: { fontSize: 14, color: '#c1cdd4', lineHeight: 20 },
  avatar: {
    height: 70,
    width: 70,
    borderRadius: 35,
    backgroundColor: '#21453e',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: mint,
  },
  button: {
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 13,
    backgroundColor: '#2a363f',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  buttonText: { color: '#e6edf1', fontWeight: '700', fontSize: 14 },
  input: {
    backgroundColor: '#10181e',
    color: 'white',
    padding: 13,
    fontSize: 16,
    borderRadius: 11,
  },
  error: { color: '#ffacac', lineHeight: 20 },
});

export function Button({
  title,
  onPress,
  active = false,
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        active && { backgroundColor: mint },
        { opacity: pressed || disabled ? 0.6 : 1 },
      ]}
    >
      <Text style={[s.buttonText, active && { color: '#061713' }]}>{title}</Text>
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 5 }}>
      <Text style={s.copy}>{label}</Text>
      <TextInput
        style={s.input}
        accessibilityLabel={label}
        placeholderTextColor="#93a6b1"
        {...props}
      />
    </View>
  );
}

export function toggle(items: string[], item: string) {
  return items.includes(item) ? items.filter((value) => value !== item) : [...items, item];
}

export function Choices({
  items,
  selected,
  pick,
}: {
  items: readonly string[];
  selected: string[];
  pick: (item: string) => void;
}) {
  return (
    <View style={s.wrap}>
      {items.map((item) => (
        <Button
          key={item}
          title={item}
          active={selected.includes(item)}
          onPress={() => pick(item)}
        />
      ))}
    </View>
  );
}
