import { View, ScrollView } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { Chip, PersonTile } from '../components/parts';
import { space } from '../theme/tokens';
import { styleFor } from '../lib/categoryStyle';
import { CATEGORIES, expenseFormSchema, type ExpenseForm } from '../lib/schemas';

export interface FormMember {
  userId: string;
  name: string;
}

interface Props {
  title: string;
  members: FormMember[];
  initial: ExpenseForm;
  loading?: boolean;
  error?: string;
  submitLabel: string;
  onSubmit: (v: ExpenseForm) => void;
  onDelete?: () => void;
  readOnly?: boolean;
  /** Review banner lines for voice/receipt drafts. */
  notices?: string[];
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function ExpenseFormView({ title, members, initial, loading, error, submitLabel, onSubmit, onDelete, readOnly, notices }: Props) {
  const { control, handleSubmit } = useForm<ExpenseForm>({ resolver: zodResolver(expenseFormSchema), defaultValues: initial });
  return (
    <Screen>
      <Text variant="title">{title}</Text>
      {notices && notices.length > 0 ? (
        <View style={{ gap: 4 }} accessibilityRole="summary">
          {notices.map((n) => (
            <Text key={n} variant="caption" tone="warning">{n}</Text>
          ))}
        </View>
      ) : null}
      <View style={{ gap: space.lg }}>
        <Field control={control} name="name" label="What was it?" editable={!readOnly} />
        <Field control={control} name="amount" label="Amount (₹)" keyboardType="decimal-pad" placeholder="2500" editable={!readOnly} />

        <View style={{ gap: 6 }}>
          <Text variant="caption" tone="inkMuted">Category</Text>
          <Controller control={control} name="category" render={({ field }) => (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
              {CATEGORIES.map((c) => (
                <Chip key={c} icon={styleFor(c).icon} label={cap(c)} selected={field.value === c} onPress={() => !readOnly && field.onChange(c)} />
              ))}
            </ScrollView>
          )} />
        </View>

        <Field control={control} name="merchant" label="Merchant (optional)" editable={!readOnly} />
        <Field control={control} name="date" label="Date (YYYY-MM-DD)" autoCapitalize="none" editable={!readOnly} />

        <View style={{ gap: 6 }}>
          <Text variant="caption" tone="inkMuted">Paid by</Text>
          <Controller control={control} name="paidBy" render={({ field, fieldState }) => (
            <>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
                {members.map((m) => (
                  <PersonTile key={m.userId} name={m.name} selected={field.value === m.userId} onPress={() => !readOnly && field.onChange(m.userId)} />
                ))}
              </View>
              {fieldState.error ? <Text variant="caption" tone="negative">{fieldState.error.message}</Text> : null}
            </>
          )} />
        </View>

        <View style={{ gap: 6 }}>
          <Text variant="caption" tone="inkMuted">Split equally between (tap to include or leave out)</Text>
          <Controller control={control} name="participants" render={({ field, fieldState }) => (
            <>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                {members.map((m) => {
                  const on = field.value.includes(m.userId);
                  return (
                    <PersonTile
                      key={m.userId}
                      name={m.name}
                      selected={on}
                      onPress={() => !readOnly && field.onChange(on ? field.value.filter((x) => x !== m.userId) : [...field.value, m.userId])}
                    />
                  );
                })}
              </View>
              {fieldState.error ? <Text variant="caption" tone="negative">{fieldState.error.message}</Text> : null}
            </>
          )} />
        </View>

        <Field control={control} name="notes" label="Notes (optional)" multiline editable={!readOnly} />

        {error ? <Text variant="caption" tone="negative" accessibilityRole="alert">{error}</Text> : null}
        {readOnly ? (
          <Text variant="caption" tone="inkMuted">Only the person who added this expense, or a room admin, can change it.</Text>
        ) : (
          <Button label={submitLabel} loading={loading} onPress={handleSubmit(onSubmit)} />
        )}
        {onDelete && !readOnly ? <Button variant="secondary" label="Delete expense" onPress={onDelete} /> : null}
      </View>
    </Screen>
  );
}
