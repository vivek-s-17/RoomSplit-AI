import { View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Amount } from '../components/Amount';
import { Button } from '../components/Button';
import { Card, CategoryBadge, EmptyState, ListRow, Meter, SectionHeader } from '../components/parts';
import { Pop, Pressy } from '../components/motion';
import { useTheme } from '../theme/ThemeProvider';
import { radius, space } from '../theme/tokens';
import { formatPaise } from '@roomsplit/expense-core';
import { titleCase } from '../lib/categoryStyle';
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
  onAdd?: () => void;
  onVoice?: () => void;
  onScan?: () => void;
  unread?: number;
}

function Quick({ emoji, label, onPress }: { emoji: string; label: string; onPress?: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressy accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
      <View style={{ width: 62, height: 62, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', shadowColor: '#3B2BA8', shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 }}>
        <Text style={{ fontSize: 28, lineHeight: 34 }}>{emoji}</Text>
      </View>
      <Text variant="caption" style={{ fontSize: 12 }}>{label}</Text>
    </Pressy>
  );
}

function IconButton({ icon, label, onPress, badge }: { icon: React.ComponentProps<typeof Feather>['name']; label: string; onPress?: () => void; badge?: number }) {
  const { colors } = useTheme();
  return (
    <Pressy accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
      <Feather name={icon} size={20} color={colors.ink} />
      {badge ? (
        <View style={{ position: 'absolute', top: 2, right: 2, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
          <Text variant="caption" style={{ color: colors.onAccent, fontSize: 11, lineHeight: 14 }}>{badge > 9 ? '9+' : badge}</Text>
        </View>
      ) : null}
    </Pressy>
  );
}

function Stat({ label, paise }: { label: string; paise: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: radius.md, padding: space.md, gap: 2 }}>
      <Text variant="caption" tone="onPrimary" style={{ opacity: 0.85 }}>{label}</Text>
      <Amount paise={paise} size="row" color={colors.onPrimary} />
    </View>
  );
}

export function HomeView({ data, loading, error, onCreateRoom, onJoinRoom, onSwitchRoom, onOpenMembers, onOpenAnalytics, onOpenAlerts, onAdd, onVoice, onScan, unread }: Props) {
  const { colors } = useTheme();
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
        <EmptyState emoji="📡" title="Could not load" body={error} />
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen tabbed>
        <Text variant="title">Hey there 👋</Text>
        <EmptyState
          emoji="🏠"
          title="Make your first room"
          body="Create a room for your flat, or join one with an invite code from a roommate."
          actionLabel="Create a room"
          onAction={onCreateRoom}
        />
        <Button variant="secondary" label="Join with a code" onPress={onJoinRoom} />
      </Screen>
    );
  }
  const top = Math.max(1, ...data.categories.map((c) => c.paise));
  const owed = data.netPaise < 0;
  const even = data.netPaise === 0;
  return (
    <Screen tabbed>
      <Pop style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Pressy accessibilityRole="button" accessibilityLabel="Switch room" onPress={onSwitchRoom} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text variant="title" numberOfLines={1} style={{ flexShrink: 1 }}>{data.roomName}</Text>
          <Feather name="chevron-down" size={22} color={colors.ink} />
        </Pressy>
        <IconButton icon="users" label="Members" onPress={onOpenMembers} />
        <IconButton icon="bell" label={unread ? `Alerts, ${unread} new` : 'Alerts'} badge={unread} onPress={onOpenAlerts} />
      </Pop>

      <Pop index={1}>
        <View style={{ backgroundColor: colors.primary, borderRadius: 28, padding: space.xl, gap: space.lg }}>
          <View style={{ gap: 2 }}>
            <Text variant="caption" tone="onPrimary" style={{ opacity: 0.85 }}>{data.monthLabel}: room spent</Text>
            <Amount paise={data.totalPaise} size="hero" color={colors.onPrimary} />
          </View>
          <View style={{ flexDirection: 'row', gap: space.md }}>
            <Stat label="You paid" paise={data.myPaidPaise} />
            <Stat label="Your share" paise={data.mySharePaise} />
          </View>
        </View>
      </Pop>

      <Pop index={2}>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Text style={{ fontSize: 34, lineHeight: 40 }}>{even ? '🤝' : owed ? '💸' : '🎉'}</Text>
          <View style={{ flex: 1 }}>
            <Text variant="caption" tone="inkMuted">{even ? 'All even so far' : owed ? 'You owe so far' : 'You are owed so far'}</Text>
            <Amount paise={Math.abs(data.netPaise)} size="large" tone={even ? 'ink' : owed ? 'negative' : 'positive'} />
          </View>
        </Card>
      </Pop>

      <Pop index={3} style={{ flexDirection: 'row', gap: space.sm }}>
        <Quick emoji="✍️" label="Add" onPress={onAdd} />
        <Quick emoji="🎙️" label="Say it" onPress={onVoice} />
        <Quick emoji="🧾" label="Scan" onPress={onScan} />
        <Quick emoji="📊" label="Insights" onPress={onOpenAnalytics} />
      </Pop>

      {data.categories.length > 0 ? (
        <Pop index={4}>
          <Card style={{ gap: space.lg }}>
            <SectionHeader title="Where it went" />
            {data.categories.map((c) => (
              <View key={c.category} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                <CategoryBadge category={c.category} size={40} />
                <View style={{ flex: 1, gap: 6 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text variant="bodyMedium">{titleCase(c.category)}</Text>
                    <Text variant="bodyMedium" style={{ fontVariant: ['tabular-nums'] }}>{formatPaise(c.paise)}</Text>
                  </View>
                  <Meter ratio={c.paise / top} tone="accent" />
                </View>
              </View>
            ))}
          </Card>
        </Pop>
      ) : null}

      <Pop index={5} style={{ gap: space.sm }}>
        <SectionHeader title={`Latest · ${data.transactionCount} this month`} />
        {data.recent.length === 0 ? (
          <EmptyState emoji="🌱" title="Nothing yet" body="Add your first expense with the big + button." />
        ) : (
          <Card style={{ paddingVertical: space.sm }}>
            {data.recent.map((e) => (
              <ListRow
                key={e.id}
                leading={<CategoryBadge category={e.category} />}
                title={e.name}
                subtitle={`${e.paidBy} · ${e.dateLabel}`}
                trailing={<Amount paise={e.paise} size="row" />}
              />
            ))}
          </Card>
        )}
      </Pop>
    </Screen>
  );
}
