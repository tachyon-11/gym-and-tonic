import { createContext, useContext, useState, type ComponentProps } from 'react';
import { Feather } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useLanguage } from './Language';

function makeTheme(dark: boolean) {
  const mint = dark ? '#00F19F' : '#006e54';
  const ink = dark ? '#edf3f5' : '#11282e';
  const muted = dark ? '#a7bbc8' : '#50646e';
  const onMint = dark ? '#061713' : '#ffffff';
  const surface = dark ? '#192229' : '#fafcfd';
  const inset = dark ? '#10181e' : '#eaf0f3';
  const tint = dark ? '#164239' : '#d4f4e9';
  const line = dark ? '#405462' : '#b6c9d0';
  const scrim = dark ? '#06090cb3' : '#11282e80';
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
      maxWidth: 600,
      backgroundColor: dark ? '#0d1318' : '#f1f5f7',
      overflow: 'hidden',
    },
    body: { padding: 16, gap: 16 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    wrap: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
    fill: { flex: 1 },
    card: { padding: 16, gap: 12, backgroundColor: surface, borderRadius: 16 },
    title: { fontFamily: 'Outfit', fontSize: 26, lineHeight: 32, fontWeight: '700', color: ink },
    name: { fontFamily: 'Outfit', fontSize: 18, lineHeight: 24, fontWeight: '600', color: ink },
    label: { fontSize: 12, lineHeight: 16, fontWeight: '700', letterSpacing: 0.8, color: muted },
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
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 12,
      backgroundColor: dark ? '#2a363f' : '#dfe9ee',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 44,
    },
    buttonText: { color: ink, fontWeight: '600', fontSize: 14, lineHeight: 20 },
    input: {
      backgroundColor: inset,
      color: ink,
      padding: 12,
      minHeight: 44,
      fontSize: 16,
      borderRadius: 12,
    },
    error: { color: danger, lineHeight: 20 },
  });
  return { s, mint, dark, ink, muted, onMint, surface, inset, tint, line, scrim, danger, chart };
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
  selected,
  disabled = false,
  translateTitle = true,
}: {
  title: string;
  accessibilityLabel?: string;
  icon?: ComponentProps<typeof Feather>['name'];
  onPress: () => void;
  active?: boolean;
  selected?: boolean;
  disabled?: boolean;
  translateTitle?: boolean;
}) {
  const { s, mint, onMint, tint, inset, muted } = useTheme();
  const { t } = useLanguage();
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const foreground = disabled ? muted : active ? onMint : selected ? mint : undefined;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={translateTitle ? t(accessibilityLabel) : accessibilityLabel}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        s.button,
        icon && { flexDirection: 'row', gap: 8, minHeight: 48 },
        { borderWidth: 1, borderColor: selected && !disabled ? mint : 'transparent' },
        (selected || (hovered && !active)) && { backgroundColor: tint },
        active && { backgroundColor: mint },
        disabled && { backgroundColor: inset },
        pressed && !disabled && { opacity: 0.78 },
        focused && !disabled && { outlineColor: mint, outlineWidth: 2, outlineStyle: 'solid', outlineOffset: 2 },
      ]}
    >
      {icon && <Feather name={icon} size={18} color={foreground ?? mint} />}
      <Text style={[s.buttonText, { flexShrink: 1, textAlign: 'center' }, foreground && { color: foreground }]}>
        {translateTitle ? t(title) : title}
      </Text>
    </Pressable>
  );
}

export function Field({ label, placeholder, ...props }: TextInputProps & { label: string }) {
  const { s, muted } = useTheme();
  const { t } = useLanguage();
  return (
    <View style={{ gap: 4 }}>
      <Text style={s.copy}>{t(label)}</Text>
      <TextInput
        style={s.input}
        accessibilityLabel={t(label)}
        placeholder={placeholder && t(placeholder)}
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
          selected={selected.includes(item)}
          onPress={() => pick(item)}
        />
      ))}
    </View>
  );
}
