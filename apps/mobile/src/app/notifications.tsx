import { View } from 'react-native';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Button } from '../components/Button';
import { EmptyState, ListRow, SectionHeader } from '../components/parts';
import { Chip } from '../components/parts';
import { space } from '../theme/tokens';
import { useMarkAllRead, useNotificationPrefs, useNotifications, type NotificationGroup } from '../data/api';
import { dayLabel } from '../lib/dates';

const GROUPS: { id: NotificationGroup; label: string }[] = [
  { id: 'settlement', label: 'Settlements' },
  { id: 'payment', label: 'Payments' },
  { id: 'member', label: 'New members' },
];

export default function Notifications() {
  const q = useNotifications();
  const markAll = useMarkAllRead();
  const { prefs, set } = useNotificationPrefs();
  const items = q.data ?? [];
  const unread = items.some((n) => !n.read);

  return (
    <Screen>
      <Text variant="title">Alerts</Text>
      {q.error ? <EmptyState title="Could not load" body="Check your connection and try again." /> : null}
      {!q.isLoading && !q.error && items.length === 0 ? <EmptyState title="Nothing yet" body="You will see settlements, payments and new members here." /> : null}
      {unread ? <Button variant="secondary" label="Mark all as read" loading={markAll.isPending} onPress={() => markAll.mutate()} /> : null}
      <View>
        {items.map((n) => (
          <ListRow key={n.id} title={n.title} subtitle={[n.body, dayLabel(n.createdAt.slice(0, 10))].filter(Boolean).join(' · ')} trailing={n.read ? undefined : <Text variant="caption" tone="primary">New</Text>} />
        ))}
      </View>
      <View style={{ gap: space.sm }}>
        <SectionHeader title="Tell me about" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {GROUPS.map((g) => (
            <Chip key={g.id} label={g.label} selected={prefs[g.id] !== false} onPress={() => set.mutate({ group: g.id, enabled: prefs[g.id] === false })} />
          ))}
        </View>
        <Text variant="caption" tone="inkMuted">Alerts show in the app. Push notifications to your phone are not set up yet.</Text>
      </View>
    </Screen>
  );
}
