import { useState } from 'react';
import { Image, View } from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { hashImage } from '../lib/imageHash';
import { Screen } from '../components/Screen';
import { Text } from '../components/Text';
import { Button } from '../components/Button';
import { space } from '../theme/tokens';
import { useDraftStore } from '../data/draft';
import { recognize } from '../lib/ocr';
import { parseReceipt } from '@roomsplit/expense-core';
import { toISODate } from '../lib/dates';

const PICKER = { mediaTypes: ['images'] as ImagePicker.MediaType[], quality: 0.6, allowsEditing: false };

export default function ScanReceipt() {
  const setDraft = useDraftStore((s) => s.setDraft);
  const [uri, setUri] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function pick(camera: boolean) {
    setError(undefined);
    try {
      if (camera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) return setError('Camera permission is off. Allow it in Settings or choose an image instead.');
      }
      const res = camera ? await ImagePicker.launchCameraAsync(PICKER) : await ImagePicker.launchImageLibraryAsync(PICKER);
      if (!res.canceled) setUri(res.assets[0].uri);
    } catch (e) {
      setError('Could not open the camera or gallery (' + String((e as Error)?.message ?? e).slice(0, 160) + ').');
    }
  }

  async function read() {
    if (!uri) return;
    setBusy(true);
    setError(undefined);
    try {
      const text = await recognize(uri);
      const imageHash = await hashImage(uri);
      const r = parseReceipt(text);
      setDraft({
        source: 'receipt',
        name: r.store ?? 'Receipt',
        amountPaise: r.totalPaise,
        category: r.category,
        merchant: r.store,
        date: r.date ?? toISODate(new Date()),
        warnings: r.warnings,
        imageHash,
        items: r.items,
        taxPaise: r.taxPaise,
        discountPaise: r.discountPaise,
        imageUri: uri,
        ocrText: text,
      });
      router.push('/expense-form');
    } catch (e) {
      // The reason is shown so a failure on a real phone can be reported exactly.
      setError('Could not read this receipt (' + String((e as Error)?.message ?? e).slice(0, 160) + '). You can continue and fill it in by hand; the photo is kept.');
    } finally {
      setBusy(false);
    }
  }

  function manual() {
    setDraft({ source: 'receipt', name: '', amountPaise: null, category: 'others', date: toISODate(new Date()), warnings: ['The receipt text was not read. Enter the details yourself.'], imageUri: uri });
    router.push('/expense-form');
  }

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Text variant="overline" tone="inkMuted">New expense</Text>
        <Text variant="title">Scan a receipt</Text>
        <Text tone="inkMuted">The text is read on your phone. The photo is stored privately in your room only if you save the expense.</Text>
      </View>

      {uri ? (
        <Image source={{ uri }} accessibilityLabel="Receipt preview" style={{ width: '100%', height: 360, borderRadius: 10 }} resizeMode="contain" />
      ) : null}

      <View style={{ gap: space.md }}>
        {uri ? (
          <>
            <Button label="Read receipt" loading={busy} onPress={read} />
            <Button variant="secondary" label="Continue without reading" onPress={manual} />
            <Button variant="quiet" label="Choose another" onPress={() => setUri(undefined)} />
          </>
        ) : (
          <>
            <Button label="Take a photo" onPress={() => pick(true)} />
            <Button variant="secondary" label="Choose from gallery" onPress={() => pick(false)} />
          </>
        )}
      </View>
      {error ? <Text variant="caption" tone="negative" accessibilityRole="alert">{error}</Text> : null}
    </Screen>
  );
}
