import { createContext, useContext, type ComponentProps } from 'react';
import { Feather } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

function makeTheme(dark: boolean) {
  const mint = dark ? '#00F19F' : '#006e54';
  const ink = dark ? '#ffffff' : '#11282e';
  const muted = dark ? '#a7bbc8' : '#50646e';
  const onMint = dark ? '#061713' : '#ffffff';
  const surface = dark ? '#192229' : '#ffffff';
  const inset = dark ? '#10181e' : '#eaf0f3';
  const tint = dark ? '#164239' : '#d4f4e9';
  const line = dark ? '#405462' : '#b6c9d0';
  const danger = dark ? '#ffacac' : '#b42337';
  const chart = dark
    ? [mint, '#ffb567', '#7bcaff', '#db9aff', '#ff859f', '#e7ea70']
    : [mint, '#ac4900', '#1466b0', '#8542b7', '#b91e53', '#796300'];
  const s = StyleSheet.create({
    base: {
      flex: 1,
      backgroundColor: dark ? '#06090c' : '#dbe5ea',
      alignItems: 'center',
      justifyContent: 'center',
    },
    frame: {
      flex: 1,
      width: '100%',
      maxWidth: 412,
      backgroundColor: dark ? '#0d1318' : '#f1f5f7',
      overflow: 'hidden',
    },
    body: { padding: 16, gap: 14 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    wrap: { flexDirection: 'row', gap: 7, flexWrap: 'wrap' },
    fill: { flex: 1 },
    card: { padding: 16, gap: 13, backgroundColor: surface, borderRadius: 19 },
    title: { fontSize: 25, fontWeight: '800', color: ink },
    name: { fontSize: 17, fontWeight: '700', color: ink },
    label: { fontSize: 11, fontWeight: '800', letterSpacing: 1.3, color: muted },
    copy: { fontSize: 14, color: dark ? '#c1cdd4' : '#394f5a', lineHeight: 20 },
    avatar: {
      height: 70,
      width: 70,
      borderRadius: 35,
      backgroundColor: tint,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      borderColor: mint,
    },
    button: {
      paddingVertical: 12,
      paddingHorizontal: 12,
      borderRadius: 13,
      backgroundColor: dark ? '#2a363f' : '#dfe9ee',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 44,
    },
    buttonText: { color: ink, fontWeight: '700', fontSize: 14 },
    input: {
      backgroundColor: inset,
      color: ink,
      padding: 13,
      fontSize: 16,
      borderRadius: 11,
    },
    error: { color: danger, lineHeight: 20 },
  });
  return { s, mint, dark, ink, muted, onMint, surface, inset, tint, line, danger, chart };
}

export const lightTheme = makeTheme(false);
export const darkTheme = makeTheme(true);
export const ThemeContext = createContext(lightTheme);
export const useTheme = () => useContext(ThemeContext);

export function Button({
  title,
  accessibilityLabel = title,
  icon,
  onPress,
  active = false,
  disabled = false,
}: {
  title: string;
  accessibilityLabel?: string;
  icon?: ComponentProps<typeof Feather>['name'];
  onPress: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  const { s, mint, onMint } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, selected: active }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        icon && { minWidth: 48, minHeight: 48 },
        active && { backgroundColor: mint },
        { opacity: pressed || disabled ? 0.6 : 1 },
      ]}
    >
      {icon ? (
        <Feather name={icon} size={21} color={active ? onMint : mint} />
      ) : (
        <Text style={[s.buttonText, active && { color: onMint }]}>{title}</Text>
      )}
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const { s, muted } = useTheme();
  return (
    <View style={{ gap: 5 }}>
      <Text style={s.copy}>{label}</Text>
      <TextInput
        style={s.input}
        accessibilityLabel={label}
        placeholderTextColor={muted}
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
  const { s } = useTheme();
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
