import { View } from 'react-native';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { space } from '../theme/tokens';
import { forgotSchema, registerSchema, resetSchema } from '../lib/schemas';

interface Common {
  error?: string;
  notice?: string;
  loading?: boolean;
  onBack?: () => void;
}

function Header({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <View style={{ gap: space.sm, marginTop: space.xl }}>
      <Text variant="overline" tone="primary">{eyebrow}</Text>
      <Text variant="title">{title}</Text>
    </View>
  );
}

function Messages({ error, notice }: Pick<Common, 'error' | 'notice'>) {
  return (
    <>
      {error ? <Text variant="caption" tone="negative" accessibilityRole="alert">{error}</Text> : null}
      {notice ? <Text variant="caption" tone="positive">{notice}</Text> : null}
    </>
  );
}

export function RegisterView({ onSubmit, error, notice, loading, onBack }: Common & { onSubmit: (v: { fullName: string; email: string; password: string }) => void }) {
  const { control, handleSubmit } = useForm({ resolver: zodResolver(registerSchema), defaultValues: { fullName: '', email: '', password: '' } });
  return (
    <Screen>
      <Header eyebrow="Create account" title="Join RoomSplit" />
      <View style={{ gap: space.lg }}>
        <Field control={control} name="fullName" label="Full name" autoComplete="name" />
        <Field control={control} name="email" label="Email" autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        <Field control={control} name="password" label="Password (8+ characters)" secureTextEntry autoComplete="new-password" />
        <Messages error={error} notice={notice} />
        <Button label="Create account" loading={loading} onPress={handleSubmit(onSubmit)} />
        <Button variant="quiet" label="I already have an account" onPress={onBack} />
      </View>
    </Screen>
  );
}

export function ForgotView({ onSubmit, error, notice, loading, onBack }: Common & { onSubmit: (email: string) => void }) {
  const { control, handleSubmit } = useForm({ resolver: zodResolver(forgotSchema), defaultValues: { email: '' } });
  return (
    <Screen>
      <Header eyebrow="Reset password" title="We will email you a link" />
      <View style={{ gap: space.lg }}>
        <Field control={control} name="email" label="Email" autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        <Messages error={error} notice={notice} />
        <Button label="Send reset link" loading={loading} onPress={handleSubmit((v) => onSubmit(v.email))} />
        <Button variant="quiet" label="Back to sign in" onPress={onBack} />
      </View>
    </Screen>
  );
}

export function ResetView({ onSubmit, error, notice, loading, ready }: Common & { ready: boolean; onSubmit: (password: string) => void }) {
  const { control, handleSubmit } = useForm({ resolver: zodResolver(resetSchema), defaultValues: { password: '' } });
  return (
    <Screen>
      <Header eyebrow="Reset password" title="Choose a new password" />
      <View style={{ gap: space.lg }}>
        {ready ? (
          <>
            <Field control={control} name="password" label="New password (8+ characters)" secureTextEntry autoComplete="new-password" />
            <Messages error={error} notice={notice} />
            <Button label="Save password" loading={loading} onPress={handleSubmit((v) => onSubmit(v.password))} />
          </>
        ) : (
          <>
            <Text tone="inkMuted">Open the reset link from your email on this device to continue.</Text>
            <Messages error={error} notice={notice} />
          </>
        )}
      </View>
    </Screen>
  );
}
