import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Button } from '../components/Button';
import { Avatar, Chip, SectionHeader } from '../components/parts';
import { fonts, radius, space } from '../theme/tokens';
import { useTheme, useThemePreference, type ThemePreference } from '../theme/ThemeProvider';

const OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const UPI_RE = /^[A-Za-z0-9.\-_]{2,256}@[A-Za-z0-9]{2,64}$/;

interface Props {
  user: { name: string; email: string; upiId?: string | null } | null;
  saving?: boolean;
  error?: string;
  onSaveUpi?: (upi: string | null) => void;
  onSignOut?: () => void;
}

export function ProfileView({ user, saving, error, onSaveUpi, onSignOut }: Props) {
  const { colors } = useTheme();
  const { preference, setPreference } = useThemePreference();
  const [upi, setUpi] = useState(user?.upiId ?? '');
  const trimmed = upi.trim();
  const invalid = trimmed !== '' && !UPI_RE.test(trimmed);
  const dirty = trimmed !== (user?.upiId ?? '');
  return (
    <Screen tabbed>
      <Text variant="title">Profile</Text>
      {user ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Avatar name={user.name} size={56} />
          <View>
            <Text variant="heading">{user.name}</Text>
            <Text variant="caption" tone="inkMuted">{user.email}</Text>
          </View>
        </View>
      ) : null}

      <View style={{ gap: space.md }}>
        <SectionHeader title="Appearance" />
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          {OPTIONS.map((o) => (
            <Chip key={o.value} label={o.label} selected={preference === o.value} onPress={() => setPreference(o.value)} />
          ))}
        </View>
      </View>

      {user ? (
        <View style={{ gap: space.sm }}>
          <SectionHeader title="Get paid" />
          <Text variant="caption" tone="inkMuted">Your UPI ID lets roommates pay you from the settlement screen.</Text>
          <TextInput
            accessibilityLabel="UPI ID"
            value={upi}
            onChangeText={setUpi}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="name@bank"
            placeholderTextColor={colors.inkMuted}
            style={{
              minHeight: 52, borderWidth: 1.5, borderColor: invalid ? colors.negative : colors.line, borderRadius: radius.md,
              paddingHorizontal: space.lg, color: colors.ink, fontFamily: fonts.body, fontSize: 16, backgroundColor: colors.surface,
            }}
          />
          {invalid ? <Text variant="caption" tone="negative">Enter an ID like name@bank.</Text> : null}
          {error ? <Text variant="caption" tone="negative" accessibilityRole="alert">{error}</Text> : null}
          {dirty ? <Button label="Save UPI ID" loading={saving} disabled={invalid} onPress={() => onSaveUpi?.(trimmed === '' ? null : trimmed)} /> : null}
        </View>
      ) : null}

      {user ? <Button variant="secondary" label="Sign out" onPress={onSignOut} /> : null}
    </Screen>
  );
}
