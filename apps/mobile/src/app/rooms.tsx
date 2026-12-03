import { closeScreen } from '../lib/nav';
import { router } from 'expo-router';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Button } from '../components/Button';
import { ListRow, Rule, SectionHeader } from '../components/parts';
import { useActiveRoomStore, useCurrentRoom } from '../data/api';
import { space } from '../theme/tokens';
import { View } from 'react-native';

export default function Rooms() {
  const { room, rooms } = useCurrentRoom();
  const setRoomId = useActiveRoomStore((s) => s.setRoomId);
  return (
    <Screen>
      <Text variant="title">Your rooms</Text>
      <View>
        <SectionHeader title="Switch room" />
        {rooms.map((r, i) => (
          <View key={r.id}>
            {i > 0 ? <Rule /> : null}
            <ListRow
              title={r.name}
              subtitle={r.role === 'admin' ? 'Admin' : 'Member'}
              trailing={<Text variant="caption" tone="primary">{r.id === room?.id ? 'Current' : ''}</Text>}
              onPress={() => { setRoomId(r.id); closeScreen(); }}
            />
          </View>
        ))}
      </View>
      <View style={{ gap: space.md }}>
        <Button label="Create a room" onPress={() => router.replace('/create-room')} />
        <Button variant="secondary" label="Join with a code" onPress={() => router.replace('/join-room')} />
      </View>
    </Screen>
  );
}
