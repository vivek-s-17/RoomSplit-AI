import { View } from 'react-native';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { space } from '../theme/tokens';
import { loginSchema } from '../lib/schemas';

interface Props {
  onSubmit?: (email: string, password: string) => void;
  onRegister?: () => void;
  onForgot?: () => void;
  /** Shown only when Google sign-in is configured. */
  onGoogle?: () => void;
  error?: string;
  loading?: boolean;
}

export function LoginView({ onSubmit, onRegister, onForgot, onGoogle, error, loading }: Props) {
  const { control, handleSubmit } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  return (
    <Screen>
      <View style={{ gap: space.sm, marginTop: space.xxl }}>
        <Text variant="overline" tone="primary">RoomSplit AI</Text>
        <Text variant="display">Shared rooms,{'\n'}settled fairly.</Text>
      </View>
      <View style={{ gap: space.lg }}>
        <Field control={control} name="email" label="Email" autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        <Field control={control} name="password" label="Password" secureTextEntry autoComplete="password" />
        {error ? <Text variant="caption" tone="negative" accessibilityRole="alert">{error}</Text> : null}
        <Button label="Sign in" loading={loading} onPress={handleSubmit((v) => onSubmit?.(v.email, v.password))} />
        {onGoogle ? <Button variant="secondary" label="Continue with Google" onPress={onGoogle} /> : null}
        <Button variant="secondary" label="Create an account" onPress={onRegister} />
        <Button variant="quiet" label="Forgot password" onPress={onForgot} />
      </View>
    </Screen>
  );
}
