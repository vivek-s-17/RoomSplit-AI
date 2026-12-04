import { Platform } from 'react-native';
import { linesToRows, type OcrLine } from './ocrRows';

async function mlKit(uri: string): Promise<string> {
  // Loaded lazily: the native module does not exist on web or in Expo Go.
  const TextRecognition = (await import('@react-native-ml-kit/text-recognition')).default;
  const result = await TextRecognition.recognize(uri);
  // A line without geometry keeps reading order by getting its own synthetic row.
  const lines: OcrLine[] = result.blocks
    .flatMap((b) => b.lines)
    .map((l, i) => ({ text: l.text, frame: l.frame ?? { top: i * 40, left: 0, height: 20 } }));
  return linesToRows(lines);
}

async function extractor(uri: string): Promise<string> {
  const { extractTextFromImage } = await import('expo-text-extractor');
  return (await extractTextFromImage(uri)).join('\n');
}

/** On-device OCR. Tries Google ML Kit, then expo-text-extractor. The image never leaves the phone. */
export async function recognize(uri: string): Promise<string> {
  if (Platform.OS === 'web') throw new Error('unsupported');
  let first: unknown;
  try {
    const t = await mlKit(uri);
    if (t.trim()) return t;
  } catch (e) {
    first = e;
  }
  try {
    const t = await extractor(uri);
    if (t.trim()) return t;
    throw new Error('no text found');
  } catch (e) {
    // Both readers' reasons, so a failure on a real phone can be reported exactly.
    throw new Error(`mlkit: ${String((first as Error)?.message ?? first ?? 'empty')}; extractor: ${String((e as Error)?.message ?? e)}`);
  }
}
