import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Button } from '../components/Button';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radius, space } from '../theme/tokens';
import { useDraftStore } from '../data/draft';
import { fetchAiSuggestion } from '../data/api';
import { mergeAi, needsAi } from '@roomsplit/expense-core';
import { parseVoice } from '@roomsplit/expense-core';

const ERRORS: Record<string, string> = {
  'not-allowed': 'Microphone permission is off. Allow it in Settings, or type the sentence below.',
  'no-speech': 'Nothing was heard. Try again, or type the sentence below.',
  'audio-capture': 'No microphone was found. Type the sentence below.',
  network: 'Speech recognition needs a connection on this device. Type the sentence below.',
};

export default function VoiceExpense() {
  const { colors } = useTheme();
  const setDraft = useDraftStore((s) => s.setDraft);
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useSpeechRecognitionEvent('start', () => setListening(true));
  useSpeechRecognitionEvent('end', () => setListening(false));
  useSpeechRecognitionEvent('result', (ev) => setText(ev.results[0]?.transcript ?? ''));
  useSpeechRecognitionEvent('error', (ev) => {
    setListening(false);
    setError(ERRORS[ev.error] ?? 'Could not hear that. Type the sentence below.');
  });

  async function start() {
    setError(undefined);
    try {
      const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!perm.granted) return setError(ERRORS['not-allowed']);
      ExpoSpeechRecognitionModule.start({ lang: 'en-IN', interimResults: true, continuous: false });
    } catch {
      setError('Voice input is not available here. Type the sentence below.');
    }
  }

  async function use() {
    setBusy(true);
    const local = parseVoice(text);
    const merged = needsAi(local) ? mergeAi(local, await fetchAiSuggestion(text)) : local;
    setDraft({ source: 'voice', name: merged.name, amountPaise: merged.amountPaise, category: merged.category, merchant: merged.merchant, date: merged.date, warnings: merged.warnings });
    setBusy(false);
    router.push('/expense-form');
  }

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Text variant="overline" tone="inkMuted">New expense</Text>
        <Text variant="title">Say it</Text>
        <Text tone="inkMuted">For example: “Bought groceries from D-Mart for 2500 rupees.”</Text>
      </View>

      <Button
        label={listening ? 'Stop' : 'Start speaking'}
        variant={listening ? 'secondary' : 'primary'}
        onPress={() => (listening ? ExpoSpeechRecognitionModule.stop() : start())}
      />

      <View style={{ gap: 6 }}>
        <Text variant="caption" tone="inkMuted">What we heard (you can edit it)</Text>
        <TextInput
          accessibilityLabel="Transcript"
          value={text}
          onChangeText={setText}
          multiline
          placeholder="Your words appear here"
          placeholderTextColor={colors.inkMuted}
          style={{
            minHeight: 96, borderWidth: 1.5, borderColor: colors.line, borderRadius: radius.md, padding: space.lg,
            color: colors.ink, fontFamily: fonts.body, fontSize: 16, backgroundColor: colors.surface, textAlignVertical: 'top',
          }}
        />
      </View>

      {error ? <Text variant="caption" tone="negative" accessibilityRole="alert">{error}</Text> : null}
      <Button label="Review expense" loading={busy} disabled={!text.trim() || listening} onPress={use} />
      <Text variant="caption" tone="inkMuted">Nothing is saved until you confirm on the next screen.</Text>
    </Screen>
  );
}
