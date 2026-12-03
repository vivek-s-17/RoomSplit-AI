import { useState } from 'react';
import { Alert, Platform, Share, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Button } from '../components/Button';
import { Avatar, Chip, ListRow, Rule, SectionHeader } from '../components/parts';
import { useTheme } from '../theme/ThemeProvider';
import { useUserId } from '../auth/AuthProvider';
import { ApiError, useAliasMutations, useCreateInvite, useCurrentRoom, useLeaveRoom, useMembers, useMyAliases, useRemoveMember, useSetRole } from '../data/api';
import { fonts, radius, space } from '../theme/tokens';

function confirm(title: string, body: string, onYes: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n${body}`)) onYes();
    return;
  }
  Alert.alert(title, body, [{ text: 'Cancel', style: 'cancel' }, { text: 'Continue', style: 'destructive', onPress: onYes }]);
}

const grouped = (code: string) => code.match(/.{1,5}/g)?.join('-') ?? code;

export default function Members() {
  const me = useUserId();
  const { room } = useCurrentRoom();
  const roomId = room?.id ?? '';
  const members = useMembers(room?.id);
  const invite = useCreateInvite(roomId);
  const remove = useRemoveMember(roomId);
  const setRole = useSetRole(roomId);
  const leave = useLeaveRoom(roomId);
  const [code, setCode] = useState<string>();
  const { colors } = useTheme();
  const aliases = useMyAliases(room?.id);
  const aliasOps = useAliasMutations(roomId);
  const [nick, setNick] = useState('');

  if (!room) return <Screen><Text tone="inkMuted">No room selected.</Text></Screen>;
  const isAdmin = room.role === 'admin';
  const err = [invite, remove, setRole, leave, aliasOps.add, aliasOps.remove].map((m) => m.error).find(Boolean);

  return (
    <Screen>
      <View>
        <Text variant="overline" tone="primary">{room.name}</Text>
        <Text variant="title">Members</Text>
      </View>

      <View>
        <SectionHeader title={`${members.data?.length ?? 0} in this room`} />
        {(members.data ?? []).map((m, i) => (
          <View key={m.userId}>
            {i > 0 ? <Rule /> : null}
            <ListRow
              leading={<Avatar name={m.name} />}
              title={m.userId === me ? `${m.name} (you)` : m.name}
              subtitle={m.role === 'admin' ? 'Admin' : 'Member'}
              trailing={
                isAdmin && m.userId !== me ? (
                  <View style={{ flexDirection: 'row', gap: space.md }}>
                    <Text variant="caption" tone="primary" accessibilityRole="button" onPress={() => setRole.mutate({ userId: m.userId, role: m.role === 'admin' ? 'member' : 'admin' })}>
                      {m.role === 'admin' ? 'Make member' : 'Make admin'}
                    </Text>
                    <Text variant="caption" tone="negative" accessibilityRole="button" onPress={() => confirm(`Remove ${m.name}?`, 'They lose access to this room.', () => remove.mutate(m.userId))}>
                      Remove
                    </Text>
                  </View>
                ) : null
              }
            />
          </View>
        ))}
      </View>

      <View style={{ gap: space.md }}>
        <SectionHeader title="Your nicknames" />
        <Text variant="caption" tone="inkMuted">Roommates can say these when adding an expense by voice, in any language. Up to 5.</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {(aliases.data ?? []).map((a) => (
            <Chip key={a} label={`${a}  ×`} onPress={() => aliasOps.remove.mutate(a)} />
          ))}
        </View>
        <TextInput
          accessibilityLabel="New nickname"
          value={nick}
          onChangeText={setNick}
          maxLength={40}
          placeholder="Add a nickname"
          placeholderTextColor={colors.inkMuted}
          style={{ minHeight: 52, borderWidth: 1.5, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: space.lg, color: colors.ink, fontFamily: fonts.body, fontSize: 16, backgroundColor: colors.surface }}
        />
        <Button variant="secondary" label="Add nickname" loading={aliasOps.add.isPending} disabled={nick.trim().length < 2} onPress={() => aliasOps.add.mutate(nick.trim(), { onSuccess: () => setNick('') })} />
      </View>

      {isAdmin ? (
        <View style={{ gap: space.md }}>
          <SectionHeader title="Invite a roommate" />
          {code ? (
            <>
              <Text variant="title" selectable>{grouped(code)}</Text>
              <Text variant="caption" tone="inkMuted">Valid for 72 hours, up to 5 people. This is the only time the code is shown. Share it privately.</Text>
              <Button variant="secondary" label="Share code" onPress={() => Share.share({ message: `Join "${room.name}" on RoomSplit AI with this code: ${grouped(code)}` })} />
            </>
          ) : (
            <Button label="Create invite code" loading={invite.isPending} onPress={() => invite.mutate(undefined, { onSuccess: (c) => setCode(c ?? undefined) })} />
          )}
        </View>
      ) : null}

      {err ? <Text variant="caption" tone="negative" accessibilityRole="alert">{err instanceof ApiError ? err.userMessage : 'Something went wrong.'}</Text> : null}

      <Button
        variant="secondary"
        label="Leave room"
        onPress={() => confirm(`Leave ${room.name}?`, 'You will lose access. Your past expenses stay in the room.', () => leave.mutate(undefined, { onSuccess: () => router.replace('/') }))}
      />
    </Screen>
  );
}
