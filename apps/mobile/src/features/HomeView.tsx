import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Amount } from '../components/Amount';
import { Button } from '../components/Button';
import { CategoryBadge, EmptyState, ListRow, Rule, SectionHeader } from '../components/parts';
import { Pressy } from '../components/motion';
import { useTheme } from '../theme/ThemeProvider';
import { radius, space } from '../theme/tokens';
import { formatPaise } from '@roomsplit/expense-core';
import { styleFor, titleCase } from '../lib/categoryStyle';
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

export function HomeView({ data, loading, error, onCreateRoom, onJoinRoom, onSwitchRoom, onOpenMembers, onOpenAnalytics, onOpenAlerts, onAdd, onVoice, onScan, unread }: Props) {
  const { colors } = useTheme();
  const net = data ? Math.abs(data.netPaise) : 0;
  const shown = useCountUp(net);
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
  const owed = data.netPaise < 0;
  const even = data.netPaise === 0;
  return (
    <Screen tabbed>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Pressy accessibilityRole="button" accessibilityLabel="Switch room" onPress={onSwitchRoom} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text variant="heading" numberOfLines={1} style={{ flexShrink: 1 }}>{data.roomName}</Text>
          <MaterialCommunityIcons name="chevron-down" size={20} color={colors.ink} />
        </Pressy>
        <IconButton icon="account-multiple-outline" label="Members" onPress={onOpenMembers} />
        <IconButton icon="bell-outline" label={unread ? `Alerts, ${unread} new` : 'Alerts'} badge={unread} onPress={onOpenAlerts} />
      </View>

      <View style={{ gap: space.xs }}>
        <Text variant="body" tone="inkMuted">{even ? 'You are all even' : owed ? 'You owe' : 'You are owed'}</Text>
        <Amount paise={even ? 0 : shown} size="hero" tone={even ? 'ink' : owed ? 'negative' : 'positive'} />
        <Text variant="caption" tone="inkMuted">{`${data.monthLabel}: you paid ${formatPaise(data.myPaidPaise)}, your share is ${formatPaise(data.mySharePaise)}`}</Text>
      </View>

      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Action icon="plus" label="Add" filled onPress={onAdd} />
        <Action icon="microphone-outline" label="Say it" onPress={onVoice} />
        <Action icon="receipt-text-outline" label="Scan" onPress={onScan} />
        <Action icon="chart-box-outline" label="Insights" onPress={onOpenAnalytics} />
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

