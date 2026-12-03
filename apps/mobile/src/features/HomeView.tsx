import { Pressable, View } from 'react-native';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Amount } from '../components/Amount';
import { Button } from '../components/Button';
import { ListRow, SectionHeader, EmptyState, Meter, Rule } from '../components/parts';
import { space } from '../theme/tokens';
import { formatPaise } from '@roomsplit/expense-core';
import type { HomeData } from './types';

interface Props {
  data: HomeData | null;
  loading?: boolean;
  error?: string;
  onCreateRoom?: () => void;
  onJoinRoom?: () => void;
  onSwitchRoom?: () => void;
  onOpenMembers?: () => void;
  onOpenAnalytics?: () => void;
  onOpenAlerts?: () => void;
  unread?: number;
}

export function HomeView({ data, loading, error, onCreateRoom, onJoinRoom, onSwitchRoom, onOpenMembers, onOpenAnalytics, onOpenAlerts, unread }: Props) {
  if (loading) {
    return (
      <Screen tabbed>
        <Text tone="inkMuted">Loading…</Text>
      </Screen>
    );
  }
  if (error) {
    return (
      <Screen tabbed>
        <EmptyState title="Could not load" body={error} />
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen tabbed>
        <Text variant="overline" tone="inkMuted">RoomSplit</Text>
        <EmptyState
          title="No room yet"
          body="Create a room, or join one with an invite code from a roommate."
          actionLabel="Create a room"
          onAction={onCreateRoom}
        />
        <Button variant="secondary" label="Join with a code" onPress={onJoinRoom} />
      </Screen>
    );
  }
  const top = Math.max(1, ...data.categories.map((c) => c.paise));
  const owed = data.netPaise < 0;
  return (
    <Screen tabbed>
      <View style={{ gap: space.xs }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Switch room" onPress={onSwitchRoom}>
            <Text variant="overline" tone="primary">{data.roomName} ▾</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={unread ? `Alerts, ${unread} new` : 'Alerts'} onPress={onOpenAlerts}>
            <Text variant="overline" tone={unread ? 'negative' : 'inkMuted'}>{unread ? `Alerts ${unread}` : 'Alerts'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onOpenAnalytics}>
            <Text variant="overline" tone="primary">Insights</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={onOpenMembers}>
            <Text variant="overline" tone="inkMuted">Members</Text>
          </Pressable>
        </View>
        <Text variant="caption" tone="inkMuted">Room spend in {data.monthLabel}</Text>
        <Amount paise={data.totalPaise} size="hero" />
      </View>

      <View style={{ flexDirection: 'row', gap: space.xl }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="caption" tone="inkMuted">You paid</Text>
          <Amount paise={data.myPaidPaise} size="large" />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="caption" tone="inkMuted">Your share</Text>
          <Amount paise={data.mySharePaise} size="large" />
        </View>
      </View>

      <View style={{ gap: 2 }}>
        <Rule />
        <View style={{ paddingVertical: space.md, gap: 2 }}>
          <Text variant="caption" tone="inkMuted">{owed ? 'You owe so far' : 'You are owed so far'}</Text>
          <Amount paise={Math.abs(data.netPaise)} size="large" tone={owed ? 'negative' : 'positive'} />
        </View>
        <Rule />
      </View>

      {data.categories.length > 0 ? (
        <View style={{ gap: space.md }}>
          <SectionHeader title="By category" />
          {data.categories.map((c) => (
            <View key={c.category} style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text variant="body">{c.category}</Text>
                <Text variant="body" style={{ fontVariant: ['tabular-nums'] }}>{formatPaise(c.paise)}</Text>
              </View>
              <Meter ratio={c.paise / top} />
            </View>
          ))}
        </View>
      ) : null}

      <View>
        <SectionHeader title={`Recent · ${data.transactionCount} this month`} />
        {data.recent.length === 0 ? <Text tone="inkMuted" style={{ marginTop: space.sm }}>No expenses yet this month.</Text> : null}
        {data.recent.map((e) => (
          <ListRow key={e.id} title={e.name} subtitle={`${e.paidBy} · ${e.dateLabel}`} trailing={<Amount paise={e.paise} size="row" />} />
        ))}
      </View>
    </Screen>
  );
}
