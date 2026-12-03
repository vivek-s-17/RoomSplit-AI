import { closeScreen } from '../lib/nav';
import { View } from 'react-native';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { ApiError, useJoinRoom } from '../data/api';
import { joinSchema } from '../lib/schemas';
import { space } from '../theme/tokens';

export default function JoinRoom() {
  const join = useJoinRoom();
  const { control, handleSubmit } = useForm({ resolver: zodResolver(joinSchema), defaultValues: { code: '' } });
  const message = join.error instanceof ApiError
    ? join.error.code === 'invalid_invite' ? 'That code is invalid, expired or already used.' : join.error.userMessage
    : join.error ? 'Something went wrong.' : null;
  return (
    <Screen>
      <Text variant="title">Join a room</Text>
      <View style={{ gap: space.lg }}>
        <Field control={control} name="code" label="Invite code" autoCapitalize="characters" autoCorrect={false} placeholder="XXXXX-XXXXX-XXXXX-XXXXX" />
        {message ? <Text variant="caption" tone="negative" accessibilityRole="alert">{message}</Text> : null}
        <Button label="Join room" loading={join.isPending} onPress={handleSubmit((v) => join.mutate(v.code, { onSuccess: () => closeScreen() }))} />
      </View>
    </Screen>
  );
}
