import { TextInput, View, type TextInputProps } from 'react-native';
import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radius, space } from '../theme/tokens';
import { Text } from './Text';

type Props<T extends FieldValues> = Omit<TextInputProps, 'value' | 'onChangeText'> & {
  control: Control<T>;
  name: Path<T>;
  label: string;
};

/** Labelled text input bound to react-hook-form, with an inline error. */
export function Field<T extends FieldValues>({ control, name, label, ...rest }: Props<T>) {
  const { colors } = useTheme();
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <View style={{ gap: 6 }}>
          <Text variant="caption" tone="inkMuted">{label}</Text>
          <TextInput
            accessibilityLabel={label}
            placeholderTextColor={colors.inkMuted}
            value={(field.value as string | undefined) ?? ''}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            style={{
              minHeight: 52,
              borderWidth: 1.5,
              borderColor: fieldState.error ? colors.negative : colors.line,
              borderRadius: radius.md,
              paddingHorizontal: space.lg,
              color: colors.ink,
              fontFamily: fonts.body,
              fontSize: 16,
              backgroundColor: colors.surface,
              ...(rest.multiline ? { minHeight: 88, paddingTop: space.md, textAlignVertical: 'top' as const } : null),
            }}
            {...rest}
          />
          {fieldState.error ? (
            <Text variant="caption" tone="negative" accessibilityRole="alert">{fieldState.error.message}</Text>
          ) : null}
        </View>
      )}
    />
  );
}
