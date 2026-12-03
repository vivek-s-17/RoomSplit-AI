import { useState } from 'react';
import { Image, TextInput, View } from 'react-native';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Button } from '../components/Button';
import { Chip, Rule } from '../components/parts';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radius, space } from '../theme/tokens';
import { duplicateText, rejectionText, savedLine, type NeedsField, type QuickAnswer, type QuickResponse } from '../lib/quickRequest';

export const SPEECH_LANGS: { code: string; label: string }[] = [
  { code: 'en-IN', label: 'English' }, { code: 'hi-IN', label: 'हिन्दी' }, { code: 'ta-IN', label: 'தமிழ்' }, { code: 'te-IN', label: 'తెలుగు' },
  { code: 'bn-IN', label: 'বাংলা' }, { code: 'mr-IN', label: 'मराठी' }, { code: 'gu-IN', label: 'ગુજરાતી' }, { code: 'kn-IN', label: 'ಕನ್ನಡ' }, { code: 'ml-IN', label: 'മലയാളം' },
];

export type QuickPhase = 'idle' | 'listening' | 'working' | 'result' | 'undone';
type Person = { id: string; name: string };

export interface QuickCaptureProps {
  mode: 'voice' | 'receipt';
  phase: QuickPhase;
  transcript: string;
  imageUri?: string;
  result?: QuickResponse;
  note?: string;
  error?: string;
  undoLeft: number;
  members: Person[];
  today: string;
  onTranscript: (t: string) => void;
  onMic: () => void;
  lang: string;
  onLang: (l: string) => void;
  onSend: () => void;
  onCamera: () => void;
  onGallery: () => void;
  onAnswer: (a: QuickAnswer) => void;
  onForce: () => void;
  onUndo: () => void;
  onEdit: () => void;
  onAgain: () => void;
  onClose: () => void;
  onOpenForm: () => void;
}

function Box({ children, tone }: { children: React.ReactNode; tone?: 'ok' | 'warn' }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        borderWidth: 1.5, borderRadius: radius.lg, padding: space.lg, gap: space.md, backgroundColor: colors.surface,
        borderColor: tone === 'ok' ? colors.positive : tone === 'warn' ? colors.warning : colors.line,
      }}
    >
      {children}
    </View>
  );
}

function Input(props: React.ComponentProps<typeof TextInput>) {
  const { colors } = useTheme();
  return (
    <TextInput
      placeholderTextColor={colors.inkMuted}
      {...props}
      style={[{ minHeight: 52, borderWidth: 1.5, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: space.lg, color: colors.ink, fontFamily: fonts.body, fontSize: 16, backgroundColor: colors.bg }, props.style]}
    />
  );
}

/** The short question the function asked, with the smallest input that answers it. */
function Clarify({ field, question, options, members, today, onAnswer, onClose }: {
  field: NeedsField; question: string; options?: Person[]; members: Person[]; today: string; onAnswer: (a: QuickAnswer) => void; onClose: () => void;
}) {
  const [text, setText] = useState(field === 'date' ? today : '');
  const [picked, setPicked] = useState<string[]>([]);
  const people = options && options.length ? options : members;

  return (
    <Box tone="warn">
      <Text variant="bodyMedium" accessibilityRole="alert">{question}</Text>
      {field === 'amount' || field === 'date' ? (
        <>
          <Input
            accessibilityLabel={field === 'amount' ? 'Amount in rupees' : 'Date'}
            value={text}
            onChangeText={setText}
            keyboardType={field === 'amount' ? 'decimal-pad' : 'numbers-and-punctuation'}
            placeholder={field === 'amount' ? 'For example 250' : 'YYYY-MM-DD'}
            autoFocus
          />
          <Button label="Save" disabled={!text.trim()} onPress={() => onAnswer({ field, value: text.trim() })} />
        </>
      ) : null}
      {field === 'payer' || field === 'room' ? (
        <View style={{ gap: space.sm }}>
          {(field === 'room' ? options ?? [] : people).map((p) => (
            <Button key={p.id} variant="secondary" label={p.name} onPress={() => onAnswer({ field, value: p.id })} />
          ))}
        </View>
      ) : null}
      {field === 'participants' ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {people.map((p) => (
              <Chip key={p.id} label={p.name} selected={picked.includes(p.id)} onPress={() => setPicked((s) => (s.includes(p.id) ? s.filter((x) => x !== p.id) : [...s, p.id]))} />
            ))}
          </View>
          <Button label="Save" disabled={picked.length === 0} onPress={() => onAnswer({ field: 'participants', value: picked })} />
        </>
      ) : null}
      {field === 'confirm_large' ? (
        <View style={{ gap: space.sm }}>
          <Button label="Save it" onPress={() => onAnswer({ field: 'confirm_large', value: true })} />
          <Button variant="quiet" label="Cancel" onPress={onClose} />
        </View>
      ) : null}
    </Box>
  );
}

export function QuickCaptureView(p: QuickCaptureProps) {
  const { colors } = useTheme();
  const working = p.phase === 'working';
  const showResult = p.phase === 'result' && p.result;
  const res = p.result;

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Text variant="overline" tone="inkMuted">Quick add</Text>
        <Text variant="title">{p.mode === 'voice' ? 'Say it' : 'Scan a receipt'}</Text>
        <Text tone="inkMuted">
          {p.mode === 'voice' ? 'For example: “Bob bought groceries for 200.” Clear expenses are saved right away, and you can undo.' : 'Clear receipts are saved right away. The text is read on your phone.'}
        </Text>
      </View>

      {p.phase === 'idle' || p.phase === 'listening' || working ? (
        <View style={{ gap: space.md }}>
          {p.mode === 'voice' ? (
            <>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }} accessibilityLabel="Speech language">
                {SPEECH_LANGS.map((l) => (
                  <Chip key={l.code} label={l.label} selected={p.lang === l.code} onPress={() => p.onLang(l.code)} />
                ))}
              </View>
              <Button label={p.phase === 'listening' ? 'Stop and save' : 'Start speaking'} variant={p.phase === 'listening' ? 'secondary' : 'primary'} disabled={working} onPress={p.onMic} />
              <Input
                accessibilityLabel="What was said"
                value={p.transcript}
                onChangeText={p.onTranscript}
                editable={!working && p.phase !== 'listening'}
                multiline
                placeholder={p.phase === 'listening' ? 'Listening…' : 'Or type it here'}
                style={{ minHeight: 88, paddingTop: space.md, textAlignVertical: 'top' }}
              />
              <Button variant="secondary" label="Add expense" loading={working} disabled={!p.transcript.trim() || p.phase === 'listening'} onPress={p.onSend} />
            </>
          ) : (
            <>
              {p.imageUri ? <Image source={{ uri: p.imageUri }} accessibilityLabel="Receipt preview" style={{ width: '100%', height: 240, borderRadius: radius.md }} resizeMode="contain" /> : null}
              <Button label="Take a photo" loading={working} disabled={working} onPress={p.onCamera} />
              <Button variant="secondary" label="Choose from gallery" disabled={working} onPress={p.onGallery} />
            </>
          )}
        </View>
      ) : null}

      {p.error ? <Text variant="caption" tone="negative" accessibilityRole="alert">{p.error}</Text> : null}

      {showResult && res?.status === 'saved' ? (
        <Box tone="ok">
          <Text variant="overline" tone="positive">Saved</Text>
          <Text variant="heading" accessibilityRole="alert">{savedLine(res.summary)}</Text>
          {p.note ? <Text variant="caption" tone="warning">{p.note}</Text> : null}
          <Rule />
          {p.undoLeft > 0 ? <Button variant="secondary" label={`Undo (${p.undoLeft})`} onPress={p.onUndo} /> : null}
          <Button variant="quiet" label="Edit details" onPress={p.onEdit} />
          <Button label="Add another" onPress={p.onAgain} />
          <Button variant="quiet" label="Done" onPress={p.onClose} />
        </Box>
      ) : null}

      {showResult && res?.status === 'needs_info' ? (
        <>
          <Clarify key={res.field + res.question} field={res.field} question={res.question} options={res.options} members={p.members} today={p.today} onAnswer={p.onAnswer} onClose={p.onClose} />
          <Button variant="quiet" label="Fill in the full form instead" onPress={p.onOpenForm} />
        </>
      ) : null}

      {showResult && res?.status === 'duplicate' ? (
        <Box tone="warn">
          <Text variant="bodyMedium" accessibilityRole="alert">This looks like a duplicate</Text>
          <Text tone="inkMuted">{duplicateText(res.match)}</Text>
          <Button variant="secondary" label="Add it anyway" onPress={p.onForce} />
          <Button variant="quiet" label="Cancel" onPress={p.onClose} />
        </Box>
      ) : null}

      {showResult && res?.status === 'rejected' ? (
        <Box tone="warn">
          <Text accessibilityRole="alert">{rejectionText(res.reason)}</Text>
          <Button variant="secondary" label="Fill in the full form" onPress={p.onOpenForm} />
          <Button variant="quiet" label="Close" onPress={p.onClose} />
        </Box>
      ) : null}

      {p.phase === 'undone' ? (
        <Box>
          <Text variant="bodyMedium" accessibilityRole="alert">Removed. Nothing was added.</Text>
          <Button label="Add another" onPress={p.onAgain} />
          <Button variant="quiet" label="Done" onPress={p.onClose} />
        </Box>
      ) : null}
      <View style={{ height: 1, backgroundColor: colors.bg }} />
    </Screen>
  );
}
