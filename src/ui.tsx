import { createContext, useContext, type ComponentProps } from 'react';
import { Feather } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

function makeTheme(dark: boolean) {
  const mint = dark ? '#C0FA42' : '#20251C';
  const ink = dark ? '#F7F6EB' : '#151914';
  const muted = dark ? '#B9BDB4' : '#555B51';
  const onMint = dark ? '#151914' : '#ffffff';
  const surface = dark ? '#151914' : '#ffffff';
  const inset = dark ? '#242922' : '#F3F4F1';
  const tint = dark ? '#303C20' : '#ECF8D5';
  const line = dark ? '#383F35' : '#DFE3DB';
  const danger = dark ? '#ffacac' : '#b42337';
  const chart = dark
    ? [mint, '#ffb567', '#7bcaff', '#db9aff', '#ff859f', '#e7ea70']
    : [mint, '#ac4900', '#1466b0', '#8542b7', '#b91e53', '#796300'];
  const s = StyleSheet.create({
    base: {
      flex: 1,
      backgroundColor: dark ? '#0F110E' : '#F7F6EB',
      alignItems: 'center',
      justifyContent: 'center',
    },
    frame: {
      flex: 1,
      width: '100%',
      maxWidth: 520,
      backgroundColor: surface,
      overflow: 'hidden',
    },
    body: { paddingHorizontal: 20, paddingVertical: 12, gap: 16 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    wrap: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
    fill: { flex: 1, minWidth: 0 },
    card: {
      paddingTop: 16,
      gap: 12,
      backgroundColor: surface,
      borderTopColor: line,
      borderTopWidth: StyleSheet.hairlineWidth,
    },
    title: { fontFamily: 'Outfit', fontSize: 32, fontWeight: '700', color: ink, letterSpacing: -1 },
    name: { fontFamily: 'Outfit', fontSize: 18, fontWeight: '600', color: ink },
    label: {
      fontFamily: 'Outfit',
      fontSize: 12,
      fontWeight: '600',
      letterSpacing: 1,
      color: muted,
    },
    copy: { fontFamily: 'Outfit', fontSize: 15, color: muted, lineHeight: 21 },
    avatar: {
      height: 70,
      width: 70,
      borderRadius: 35,
      backgroundColor: tint,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    button: {
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: 13,
      backgroundColor: inset,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 48,
    },
    buttonText: { fontFamily: 'Outfit', color: ink, fontWeight: '600', fontSize: 14 },
    input: {
      backgroundColor: inset,
      color: ink,
      padding: 13,
      fontSize: 16,
      borderRadius: 11,
    },
    error: { color: danger, lineHeight: 20, fontFamily: 'Outfit' },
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
        <Text
          style={[
            s.buttonText,
            { textAlign: 'center', flexShrink: 1 },
            active && { color: onMint },
          ]}
        >
          {title}
        </Text>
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
