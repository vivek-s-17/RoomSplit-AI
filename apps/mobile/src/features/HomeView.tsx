import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Amount } from '../components/Amount';
import { Button } from '../components/Button';
import { Avatar, CategoryBadge, EmptyState, ListRow, Rule, SectionHeader } from '../components/parts';
import { Pressy } from '../components/motion';
import { useTheme } from '../theme/ThemeProvider';
import { GUTTER, radius, space } from '../theme/tokens';
import { formatPaise } from '@roomsplit/expense-core';
import { styleFor, titleCase } from '../lib/categoryStyle';
import type { HomeData, PendingTransfer } from './types';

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
  onSettle?: () => void;
  unread?: number;
}

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

/** The one animation on this screen: the balance counts up once when it first shows. */
function useCountUp(target: number) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const start = Date.now();
    let raf = 0;
    const step = () => {
      const t = Math.min(1, (Date.now() - start) / 700);
      setV(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return v;
}

function IconButton({ icon, label, onPress, badge }: { icon: IconName; label: string; onPress?: () => void; badge?: number }) {
  const { colors } = useTheme();
  return (
    <Pressy accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: 44, height: 44, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
      <MaterialCommunityIcons name={icon} size={22} color={colors.ink} />
      {badge ? (
        <View style={{ position: 'absolute', top: -6, right: -6, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: colors.negative, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
          <Text variant="caption" style={{ color: '#FFFFFF', fontSize: 11, lineHeight: 14, fontFamily: 'DMSans_700Bold' }}>{badge > 9 ? '9+' : badge}</Text>
        </View>
      ) : null}
    </Pressy>
  );
}

function Action({ icon, label, onPress, filled }: { icon: IconName; label: string; onPress?: () => void; filled?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressy
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ flex: 1, minHeight: 64, borderRadius: radius.md, borderWidth: 2, borderColor: colors.ink, backgroundColor: filled ? colors.accent : colors.surface, alignItems: 'center', justifyContent: 'center', gap: 2 }}
    >
      <MaterialCommunityIcons name={icon} size={24} color={filled ? colors.onAccent : colors.ink} />
      <Text variant="caption" style={{ color: filled ? colors.onAccent : colors.ink, fontFamily: 'DMSans_700Bold' }}>{label}</Text>
    </Pressy>
  );
}

/** One bar split by category, in the same colours as the category tiles. */
function SpendBar({ categories }: { categories: { category: string; paise: number }[] }) {
  const { colors } = useTheme();
  const total = Math.max(1, categories.reduce((n, c) => n + c.paise, 0));
  return (
    <View style={{ flexDirection: 'row', height: 18, borderRadius: 9, overflow: 'hidden', backgroundColor: colors.surfaceAlt, gap: 2 }}>
      {categories.map((c) => (
        <View key={c.category} accessibilityLabel={`${titleCase(c.category)} ${formatPaise(c.paise)}`} style={{ flex: c.paise / total, backgroundColor: styleFor(c.category).tint }} />
      ))}
    </View>
  );
}

function BalanceCard({ net, shown, paid, share, onSettle }: { net: number; shown: number; paid: number; share: number; onSettle?: () => void }) {
  const { colors, scheme } = useTheme();
  const bg = scheme === 'light' ? '#0F1B20' : colors.surfaceAlt;
  const fg = scheme === 'light' ? '#FFFFFF' : colors.ink;
  const muted = scheme === 'light' ? '#9FB0B5' : colors.inkMuted;
  const even = net === 0;
  const owed = net < 0;
  const tone = even ? fg : owed ? '#FF8A7D' : '#5DD9A8';
  return (
    <View style={{ backgroundColor: bg, borderRadius: 24, padding: space.xl, gap: space.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <View style={{ gap: 2, flex: 1 }}>
          <Text variant="body" style={{ color: muted }}>{even ? 'You are all even' : owed ? 'You owe' : 'You are owed'}</Text>
          <Amount paise={even ? 0 : shown} size="hero" color={tone} />
        </View>
        <Pressy accessibilityRole="button" accessibilityLabel="Open settlements" onPress={onSettle} style={{ width: 46, height: 46, borderRadius: radius.md, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
          <MaterialCommunityIcons name="arrow-top-right" size={24} color={colors.onAccent} />
        </Pressy>
      </View>
      <View style={{ flexDirection: 'row', gap: space.xl }}>
        <View>
          <Text variant="caption" style={{ color: muted }}>You paid</Text>
          <Text variant="heading" style={{ color: fg }}>{formatPaise(paid)}</Text>
        </View>
        <View>
          <Text variant="caption" style={{ color: muted }}>Your share</Text>
          <Text variant="heading" style={{ color: fg }}>{formatPaise(share)}</Text>
        </View>
      </View>
    </View>
  );
}

function PendingCard({ p, onPress }: { p: PendingTransfer; onPress?: () => void }) {
  const { colors } = useTheme();
  const pay = p.direction === 'pay';
  return (
    <View style={{ width: 252, backgroundColor: colors.primary, borderRadius: 22, padding: space.lg, gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text variant="caption" style={{ color: colors.onPrimary, opacity: 0.8 }}>{p.monthLabel} settlement</Text>
        <Avatar name={p.counterparty} size={30} />
      </View>
      <View>
        <Text variant="bodyMedium" style={{ color: colors.onPrimary }}>{pay ? `You pay ${p.counterparty}` : `${p.counterparty} pays you`}</Text>
        <Amount paise={p.paise} size="large" color={colors.onPrimary} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
        <Text variant="caption" style={{ color: colors.onPrimary, opacity: 0.8, flex: 1 }} numberOfLines={1}>{p.status}</Text>
        <Pressy accessibilityRole="button" accessibilityLabel={pay ? 'Pay now' : 'Review'} onPress={onPress} style={{ backgroundColor: colors.accent, paddingHorizontal: space.lg, minHeight: 38, borderRadius: radius.sm, justifyContent: 'center' }}>
          <Text variant="heading" style={{ color: colors.onAccent, fontSize: 14 }}>{pay ? 'Pay now' : 'Review'}</Text>
        </Pressy>
      </View>
    </View>
  );
}

export function HomeView({ data, loading, error, onCreateRoom, onJoinRoom, onSwitchRoom, onOpenMembers, onOpenAnalytics, onOpenAlerts, onAdd, onVoice, onScan, onSettle, unread }: Props) {
  const { colors } = useTheme();
  const net = data ? data.netPaise : 0;
  const shown = useCountUp(Math.abs(net));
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
        <EmptyState icon="wifi-off" title="Could not load" body={error} />
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen tabbed>
        <EmptyState
          icon="home-plus-outline"
          title="Set up your flat"
          body="Create a room for your flat, or join one with an invite code from a roommate."
          actionLabel="Create a room"
          onAction={onCreateRoom}
        />
        <Button variant="secondary" label="Join with a code" onPress={onJoinRoom} />
      </Screen>
    );
  }
  const top = [...data.categories].sort((a, b) => b.paise - a.paise);
  const pending = data.pending ?? [];
  const members = data.members ?? [];
  return (
    <Screen tabbed>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Pressy accessibilityRole="button" accessibilityLabel="Switch room" onPress={onSwitchRoom} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text variant="heading" numberOfLines={1} style={{ flexShrink: 1 }}>{data.roomName}</Text>
          <MaterialCommunityIcons name="chevron-down" size={20} color={colors.ink} />
        </Pressy>
        <IconButton icon="bell-outline" label={unread ? `Alerts, ${unread} new` : 'Alerts'} badge={unread} onPress={onOpenAlerts} />
      </View>

      <BalanceCard net={net} shown={shown} paid={data.myPaidPaise} share={data.mySharePaise} onSettle={onSettle} />

      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Action icon="plus" label="Add" filled onPress={onAdd} />
        <Action icon="microphone-outline" label="Say it" onPress={onVoice} />
        <Action icon="receipt-text-outline" label="Scan" onPress={onScan} />
        <Action icon="chart-box-outline" label="Insights" onPress={onOpenAnalytics} />
      </View>

      {pending.length > 0 ? (
        <View style={{ gap: space.md }}>
          <SectionHeader title="To settle" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -GUTTER }} contentContainerStyle={{ paddingHorizontal: GUTTER, gap: space.md }}>
            {pending.map((p) => <PendingCard key={p.id} p={p} onPress={onSettle} />)}
          </ScrollView>
        </View>
      ) : null}

      <View style={{ gap: space.md }}>
        <SectionHeader title="Roommates" action={<Pressy accessibilityRole="button" onPress={onOpenMembers}><Text variant="bodyMedium" tone="primary">Manage</Text></Pressy>} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -GUTTER }} contentContainerStyle={{ paddingHorizontal: GUTTER, gap: space.lg }}>
          {members.map((m) => (
            <View key={m.id} style={{ alignItems: 'center', gap: 6, width: 56 }}>
              <Avatar name={m.name} size={52} />
              <Text variant="caption" numberOfLines={1}>{m.name.split(' ')[0]}</Text>
            </View>
          ))}
          <Pressy accessibilityRole="button" accessibilityLabel="Invite a roommate" onPress={onOpenMembers} style={{ alignItems: 'center', gap: 6, width: 56 }}>
            <View style={{ width: 52, height: 52, borderRadius: 52 * 0.32, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.inkMuted, alignItems: 'center', justifyContent: 'center' }}>
              <MaterialCommunityIcons name="plus" size={24} color={colors.inkMuted} />
            </View>
            <Text variant="caption" tone="inkMuted">Invite</Text>
          </Pressy>
        </ScrollView>
      </View>

      {top.length > 0 ? (
        <View style={{ gap: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <Text variant="heading">Room spent {formatPaise(data.totalPaise)}</Text>
            <Text variant="caption" tone="inkMuted">{data.monthLabel}</Text>
          </View>
          <SpendBar categories={top} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
            {top.slice(0, 4).map((c) => (
              <View key={c.category} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: styleFor(c.category).tint }} />
                <Text variant="caption">{titleCase(c.category)} {formatPaise(c.paise)}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <View style={{ gap: space.xs }}>
        <SectionHeader title={`Latest of ${data.transactionCount}`} />
        {data.recent.length === 0 ? (
          <EmptyState title="No expenses yet" body="Tap Add to record the first one." />
        ) : (
          data.recent.map((e, i) => (
            <View key={e.id}>
              {i > 0 ? <Rule /> : null}
              <ListRow
                leading={<CategoryBadge category={e.category} />}
                title={e.name}
                subtitle={`${e.paidBy}, ${e.dateLabel}`}
                trailing={<Amount paise={e.paise} size="row" />}
              />
            </View>
          ))
        )}
      </View>
    </Screen>
  );
}
