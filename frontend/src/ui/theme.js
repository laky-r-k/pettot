import { StyleSheet } from 'react-native';

export const colors = {
  background: '#F7F6F2', surface: '#FFFFFF', ink: '#163A35', muted: '#61746E',
  primary: '#176B58', primaryDark: '#104C40', soft: '#E8F1EC', border: '#DEE7E1',
  peach: '#F5E5D7', amber: '#865916', amberSoft: '#FBF0DA',
  danger: '#A13E38', dangerSoft: '#FCEDEA', white: '#FFFFFF',
};
export const space = { xs: 4, sm: 8, md: 12, lg: 20, xl: 28, xxl: 40 };
export const radius = { sm: 12, md: 20, lg: 28 };
export const ui = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  page: { padding: space.lg, paddingBottom: space.xxl, width: '100%', maxWidth: 720, alignSelf: 'center', gap: space.lg },
  title: { color: colors.ink, fontSize: 30, lineHeight: 37, fontWeight: '700', letterSpacing: -0.8 },
  heading: { color: colors.ink, fontSize: 21, lineHeight: 28, fontWeight: '700', letterSpacing: -0.4 },
  body: { color: colors.muted, fontSize: 15, lineHeight: 23 },
  small: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  eyebrow: { color: colors.primary, fontSize: 11, lineHeight: 16, letterSpacing: 1.6, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  wrap: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.md },
  grow: { flex: 1, minWidth: 0 },
  stack: { gap: space.md },
  card: { backgroundColor: colors.surface, borderRadius: radius.md, padding: space.lg, borderWidth: 1, borderColor: colors.border, gap: space.md },
  divider: { height: 1, backgroundColor: colors.border },
  modalCard: { width: '100%', maxWidth: 460, maxHeight: '100%', flexGrow: 0, backgroundColor: colors.surface, borderRadius: radius.lg },
  modalBody: { padding: space.lg, gap: space.lg },
});
