import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ColorValue,
} from 'react-native';
import type { ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

// Metro requires a static asset require to include the image in native bundles.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const emblem = require('../../assets/clinicka-emblem.png');

export const colors = {
  background: '#F2F6F3',
  surface: '#FFFFFF',
  ink: '#173D35',
  text: '#152B25',
  muted: '#5E746D',
  primary: '#00664D',
  mint: '#DDEFE5',
  border: '#DCE7E0',
  danger: '#A63A32',
  amber: '#8B611C',
};

const paths = {
  home: 'M3 10 12 3l9 7v11h-6v-7H9v7H3z',
  work: 'M8 4V2h8v2 M7 4H4v17h16V4h-3 M8 9h8 M8 13h8 M8 17h5',
  inbox: 'M4 4h16v14H9l-5 4z M8 9h8 M8 13h5',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21v-2a8 8 0 0 1 16 0v2',
  arrow: 'M5 12h14 M13 6l6 6-6 6',
  shield: 'M12 2 3 6v6c0 5 4 8 9 10 5-2 9-5 9-10V6z M8 12l3 3 5-5',
  calendar: 'M3 5h18v16H3z M7 2v6 M17 2v6 M3 10h18 M8 14h2 M14 14h2 M8 18h2',
  check: 'M4 12l5 5L20 6',
  heart: 'M12 21 4 13a5 5 0 0 1 8-6 5 5 0 0 1 8 6z',
};
export type IconName = keyof typeof paths;
export function Icon({
  name,
  color = colors.primary,
  size = 23,
}: {
  name: IconName;
  color?: ColorValue;
  size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d={paths[name]}
        stroke={color ?? colors.primary}
        fill="none"
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function Logo({ small = false }: { small?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
      <Image
        source={emblem}
        resizeMode="contain"
        style={{ width: small ? 34 : 54, height: small ? 34 : 54 }}
      />
      <View>
        <Text
          style={{
            color: colors.ink,
            fontSize: small ? 18 : 27,
            letterSpacing: 1.3,
            fontWeight: '800',
          }}
        >
          CLINICKA
        </Text>
        <Text style={{ color: colors.muted, fontSize: 10, letterSpacing: 1 }}>
          BROKENSHIRE COLLEGE
        </Text>
      </View>
    </View>
  );
}

export function Screen({
  children,
  refreshing = false,
  onRefresh,
}: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary}
            />
          ) : undefined
        }
      >
        <View style={styles.frame}>{children}</View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function Heading({
  title,
  description,
  eyebrow,
}: {
  title: string;
  description?: string;
  eyebrow?: string;
}) {
  return (
    <View style={{ gap: 6 }}>
      {eyebrow && <Text style={styles.eyebrow}>{eyebrow}</Text>}
      <Text style={styles.heading}>{title}</Text>
      {description && <Text style={styles.body}>{description}</Text>}
    </View>
  );
}

export function Card({
  children,
  title,
  description,
}: {
  children: ReactNode;
  title?: string;
  description?: string;
}) {
  return (
    <View style={styles.card}>
      {title && <Text style={styles.sectionTitle}>{title}</Text>}
      {description && <Text style={styles.body}>{description}</Text>}
      {children}
    </View>
  );
}

export function Button({
  label,
  onPress,
  busy = false,
  disabled = false,
  secondary = false,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  secondary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondary,
        (disabled || busy) && { opacity: 0.55 },
        pressed && { opacity: 0.8 },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={secondary ? colors.primary : '#fff'} />
      ) : (
        <Text style={[styles.buttonText, secondary && { color: colors.primary }]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function State({
  loading,
  error,
  empty,
  retry,
}: {
  loading?: boolean;
  error?: string | null;
  empty?: string;
  retry?: () => void;
}) {
  if (loading)
    return (
      <View style={styles.state}>
        <ActivityIndicator color={colors.primary} />
        <Text style={styles.body}>Loading clinic information…</Text>
      </View>
    );
  if (error)
    return (
      <View style={[styles.state, { backgroundColor: '#FDF0EE' }]}>
        <Text accessibilityRole="alert" style={{ color: colors.danger, lineHeight: 21 }}>
          {error}
        </Text>
        {retry && <Button label="Try again" secondary onPress={retry} />}
      </View>
    );
  return empty ? (
    <View style={styles.state}>
      <Text style={styles.body}>{empty}</Text>
    </View>
  ) : null;
}

export function Status({ value }: { value: string }) {
  const good = [
    'ACTIVE',
    'VERIFIED',
    'CLEARED',
    'COMPLETED',
    'APPROVED',
    'CONFIRMED',
    'READ',
  ].includes(value);
  const bad = [
    'REJECTED',
    'EXPIRED',
    'CANCELLED',
    'NO_SHOW',
    'REVOKED',
    'INACTIVE',
    'OUT_OF_STOCK',
  ].includes(value);
  return (
    <View
      style={[styles.status, { backgroundColor: good ? colors.mint : bad ? '#FBE6E2' : '#FFF0D8' }]}
    >
      <Text
        style={{
          fontSize: 11,
          fontWeight: '700',
          color: good ? colors.primary : bad ? colors.danger : colors.amber,
        }}
      >
        {value.replaceAll('_', ' ')}
      </Text>
    </View>
  );
}

export function Row({
  title,
  detail,
  status,
  children,
}: {
  title: string;
  detail?: string;
  status?: string;
  children?: ReactNode;
}) {
  return (
    <View style={styles.row}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.rowTitle}>{title}</Text>
          {detail && <Text style={styles.body}>{detail}</Text>}
        </View>
        {status && <Status value={status} />}
      </View>
      {children}
    </View>
  );
}

export function Metric({
  label,
  value,
  icon,
}: {
  label: string;
  value: string | number;
  icon: IconName;
}) {
  return (
    <View style={[styles.card, { flex: 1, minWidth: 130 }]}>
      <View style={styles.iconTile}>
        <Icon name={icon} />
      </View>
      <Text style={styles.metric}>{value}</Text>
      <Text style={styles.body}>{label}</Text>
    </View>
  );
}

export function dateLabel(value?: string | null) {
  if (!value) return 'No date recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleDateString('en-PH', {
        timeZone: 'Asia/Manila',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
}

export function timeLabel(value: string) {
  return new Date(value).toLocaleTimeString('en-PH', {
    timeZone: 'Asia/Manila',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, padding: 20, paddingBottom: 28 },
  frame: { width: '100%', maxWidth: 680, alignSelf: 'center', gap: 18 },
  heading: { color: colors.ink, fontSize: 30, fontWeight: '800', letterSpacing: -0.9 },
  eyebrow: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.8,
    textTransform: 'uppercase',
  },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  rowTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  body: { color: colors.muted, fontSize: 13, lineHeight: 20 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 19,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 12,
  },
  button: {
    minHeight: 47,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  secondary: { backgroundColor: colors.mint, borderWidth: 1, borderColor: colors.border },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  row: {
    gap: 8,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  status: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 10, maxWidth: '48%' },
  state: { borderRadius: 12, backgroundColor: colors.background, padding: 14, gap: 10 },
  iconTile: {
    width: 41,
    height: 41,
    borderRadius: 13,
    backgroundColor: colors.mint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metric: { color: colors.ink, fontSize: 29, fontWeight: '800', letterSpacing: -0.7 },
  input: {
    minHeight: 52,
    padding: 14,
    fontSize: 16,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#fff',
    borderRadius: 12,
  },
  label: { color: colors.text, fontSize: 13, fontWeight: '700', marginBottom: 6 },
});
