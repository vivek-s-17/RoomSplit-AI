import { closeScreen } from '../lib/nav';
import { View } from 'react-native';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { ApiError, useCreateRoom } from '../data/api';
import { roomSchema } from '../lib/schemas';
import { space } from '../theme/tokens';

export default function CreateRoom() {
  const create = useCreateRoom();
  const { control, handleSubmit } = useForm({ resolver: zodResolver(roomSchema), defaultValues: { name: '', description: '' } });
  return (
    <Screen>
      <Text variant="title">Create a room</Text>
      <View style={{ gap: space.lg }}>
        <Field control={control} name="name" label="Room name" placeholder="Flat 4B" />
        <Field control={control} name="description" label="Description (optional)" multiline />
        {create.error ? <Text variant="caption" tone="negative" accessibilityRole="alert">{create.error instanceof ApiError ? create.error.userMessage : 'Something went wrong.'}</Text> : null}
        <Button label="Create room" loading={create.isPending} onPress={handleSubmit((v) => create.mutate(v, { onSuccess: () => closeScreen() }))} />
      </View>
    </Screen>
  );
}
