import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import Icon from './Icon';
import { colors, radius, space, ui } from './theme';

export function Button({ title, onPress, icon, variant = 'primary', loading = false, disabled = false, style, accessibilityLabel }) {
  const secondary = variant !== 'primary';
  const color = variant === 'danger' ? colors.danger : secondary ? colors.primary : colors.white;
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel || title} accessibilityState={{ disabled: disabled || loading, busy: loading }} disabled={disabled || loading} onPress={onPress}
    style={({ pressed }) => [styles.button, secondary ? styles.secondary : styles.primary, variant === 'ghost' && styles.ghost, variant === 'danger' && styles.danger, (disabled || loading) && { opacity: 0.55 }, pressed && { opacity: 0.8 }, style]}>
    {loading ? <ActivityIndicator color={color} /> : icon ? <Icon name={icon} size={19} color={color} /> : null}
    <Text style={[styles.buttonText, { color }]}>{title}</Text>
  </Pressable>;
}
export function IconButton({ icon, label, onPress, disabled, style }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.iconButton, pressed && { backgroundColor: colors.soft }, disabled && { opacity: 0.4 }, style]}><Icon name={icon} /></Pressable>;
}
export function Field({ label, style, ...props }) {
  const [focused, setFocused] = useState(false);
  return <View style={ui.stack}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} placeholderTextColor={colors.muted} {...props}
    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} style={[styles.input, focused && { borderColor: colors.primary, backgroundColor: colors.white }, props.multiline && { minHeight: 110, textAlignVertical: 'top' }, style]} /></View>;
}
export function Brand({ small = false }) {
  return <View style={ui.row}><View style={[styles.brandIcon, small && { width: 36, height: 36, borderRadius: 12 }]}><Icon name="paw" color={colors.white} size={small ? 22 : 27} /></View><Text style={styles.brand}>pettot<Text style={{ color: colors.primary }}>.</Text></Text></View>;
}
export function Avatar({ name, pet = false, size = 52 }) {
  return <View style={[styles.avatar, { width: size, height: size, borderRadius: size * 0.32, backgroundColor: pet ? colors.peach : colors.soft }]}>{pet ? <Icon name="paw" size={size * 0.48} color="#915E3D" /> : <Text style={styles.initial}>{name?.trim()?.[0]?.toUpperCase() || 'P'}</Text>}</View>;
}
export function StatusBadge({ status }) {
  const data = {
    completed: ['Report ready', 'check', colors.primary, colors.soft],
    processing: ['Processing', 'refresh', colors.amber, colors.amberSoft],
    pending: ['Queued', 'clock', colors.amber, colors.amberSoft],
    failed: ['Analysis failed', 'info', colors.danger, colors.dangerSoft],
  }[status] || ['No checkups yet', 'clock', colors.muted, colors.background];
  return <View style={[styles.badge, { backgroundColor: data[3] }]}><Icon name={data[1]} size={14} color={data[2]} /><Text style={[styles.badgeText, { color: data[2] }]}>{data[0]}</Text></View>;
}
export function Notice({ children, error = false }) {
  return <View accessibilityRole={error ? 'alert' : undefined} style={[styles.notice, error && { backgroundColor: colors.dangerSoft }]}><Icon name="info" size={18} color={error ? colors.danger : colors.primary} /><Text style={[ui.small, ui.grow, error && { color: colors.danger }]}>{children}</Text></View>;
}
export function EmptyState({ title, message, icon = 'paw', children }) {
  return <View style={[ui.card, styles.empty]}><View style={styles.emptyIcon}><Icon name={icon} size={30} /></View><Text style={[ui.heading, { textAlign: 'center' }]}>{title}</Text><Text style={[ui.body, { textAlign: 'center' }]}>{message}</Text>{children}</View>;
}
export function SectionHeading({ title, detail, action }) {
  return <View style={[ui.wrap, { justifyContent: 'space-between' }]}><View style={{ flexGrow: 1 }}><Text style={ui.heading}>{title}</Text>{detail ? <Text style={ui.small}>{detail}</Text> : null}</View>{action}</View>;
}
const styles = StyleSheet.create({
  button: { minHeight: 48, paddingVertical: 13, paddingHorizontal: 18, borderRadius: radius.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, maxWidth: '100%' },
  primary: { backgroundColor: colors.primary }, secondary: { backgroundColor: colors.soft }, ghost: { backgroundColor: 'transparent' }, danger: { backgroundColor: colors.dangerSoft },
  buttonText: { fontSize: 14, fontWeight: '700', lineHeight: 21, flexShrink: 1, textAlign: 'center' },
  iconButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  label: { fontSize: 13, fontWeight: '600', color: colors.ink },
  input: { minHeight: 50, borderRadius: radius.sm, padding: 14, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border, fontSize: 16, color: colors.ink },
  brandIcon: { width: 46, height: 46, borderRadius: 16, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  brand: { color: colors.ink, fontSize: 26, fontWeight: '800', letterSpacing: -1 },
  avatar: { alignItems: 'center', justifyContent: 'center' }, initial: { color: colors.primary, fontWeight: '700', fontSize: 21 },
  badge: { alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 10, borderRadius: 30, flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' },
  badgeText: { fontSize: 11, fontWeight: '600', lineHeight: 16, flexShrink: 1 },
  notice: { backgroundColor: colors.soft, padding: 14, borderRadius: radius.sm, flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  empty: { alignItems: 'center', paddingVertical: 32 }, emptyIcon: { padding: 16, borderRadius: 22, backgroundColor: colors.soft },
});
