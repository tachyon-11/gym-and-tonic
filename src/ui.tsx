import { createContext, useContext, useState, type ComponentProps } from 'react';
import { Feather } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { useLanguage } from './Language';

function makeTheme(dark: boolean) {
  const mint = dark ? '#9edbbc' : '#095c46';
  const ink = dark ? '#fffefa' : '#18251f';
  const muted = dark ? '#bacac0' : '#56635d';
  const onMint = dark ? '#10241b' : '#fffefa';
  const surface = dark ? '#12201a' : '#fffefa';
  const inset = dark ? '#213129' : '#f1f4ef';
  const tint = dark ? '#284838' : '#e5ede4';
  const line = dark ? '#46594e' : '#dae2dc';
  const scrim = dark ? '#06090cb3' : '#11282e80';
  const danger = dark ? '#ffacac' : '#b42337';
  const chart = dark
    ? [mint, '#ffb567', '#7bcaff', '#db9aff', '#ff859f', '#e7ea70']
    : [mint, '#ac4900', '#305c98', '#8542b7', '#b91e53', '#796300'];
  const s = StyleSheet.create({
    base: {
      flex: 1,
      backgroundColor: surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    frame: {
      flex: 1,
      width: '100%',
      maxWidth: 600,
      backgroundColor: surface,
      overflow: 'hidden',
    },
    body: { paddingHorizontal: 20, paddingVertical: 8, gap: 16 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    wrap: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
    fill: { flex: 1, minWidth: 0 },
    card: {
      paddingVertical: 16,
      gap: 12,
      borderTopColor: line,
      borderTopWidth: StyleSheet.hairlineWidth,
    },
    title: { fontSize: 24, lineHeight: 30, fontWeight: '600', color: ink },
    name: { fontSize: 18, lineHeight: 24, fontWeight: '600', color: ink },
    label: { fontSize: 12, lineHeight: 16, fontWeight: '600', letterSpacing: 0.6, color: muted },
    copy: { fontSize: 14, color: muted, lineHeight: 20 },
    avatar: {
      height: 70,
      width: 70,
      borderRadius: 35,
      backgroundColor: tint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    button: {
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 48,
    },
    buttonText: { color: ink, fontWeight: '600', fontSize: 14, lineHeight: 20 },
    fieldButton: { backgroundColor: inset, borderRadius: 12, justifyContent: 'space-between' },
    fieldValue: { fontSize: 16, lineHeight: 22, fontWeight: '400', textAlign: 'left' },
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
  iconOnly = false,
  iconAfter = false,
  onPress,
  active = false,
  outlined = false,
  selected,
  disabled = false,
  translateTitle = true,
  style,
  textStyle,
}: {
  title: string;
  accessibilityLabel?: string;
  icon?: ComponentProps<typeof Feather>['name'];
  iconOnly?: boolean;
  iconAfter?: boolean;
  onPress: () => void;
  active?: boolean;
  outlined?: boolean;
  selected?: boolean;
  disabled?: boolean;
  translateTitle?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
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
      aria-pressed={selected}
      disabled={disabled}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        s.button,
        style,
        icon && { flexDirection: iconAfter ? 'row-reverse' : 'row', gap: 8, minHeight: 48 },
        iconOnly && { minWidth: 48 },
        { borderWidth: 1, borderColor: (selected || outlined) && !disabled ? mint : 'transparent' },
        (selected || (hovered && !active)) && { backgroundColor: tint },
        active && { backgroundColor: mint },
        disabled && { backgroundColor: inset },
        pressed && !disabled && { opacity: 0.78 },
        focused && !disabled && { outlineColor: mint, outlineWidth: 2, outlineStyle: 'solid', outlineOffset: 2 },
      ]}
    >
      {icon && <Feather name={icon} size={18} color={foreground ?? mint} />}
      {!iconOnly && (
        <Text style={[s.buttonText, { flexShrink: 1, textAlign: 'center' }, textStyle, foreground && { color: foreground }]}>
          {translateTitle ? t(title) : title}
        </Text>
      )}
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
  compact = false,
}: {
  items: readonly string[];
  selected: string[];
  pick: (item: string) => void;
  compact?: boolean;
}) {
  const { s, inset } = useTheme();
  return (
    <View style={[s.wrap, compact && { gap: 4 }]}>
      {items.map((item) => (
        <Button
          key={item}
          title={item}
          selected={selected.includes(item)}
          style={compact ? { minWidth: 44, minHeight: 44, paddingHorizontal: 8, backgroundColor: inset } : undefined}
          onPress={() => pick(item)}
        />
      ))}
    </View>
  );
}
