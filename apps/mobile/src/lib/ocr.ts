import { Platform } from 'react-native';
import { linesToRows, type OcrLine } from './ocrRows';

/** On-device OCR (Google ML Kit). The image never leaves the phone for text recognition. */
export async function recognize(uri: string): Promise<string> {
  if (Platform.OS === 'web') throw new Error('unsupported');
  // Loaded lazily: the native module does not exist on web or in Expo Go.
  const TextRecognition = (await import('@react-native-ml-kit/text-recognition')).default;
  const result = await TextRecognition.recognize(uri);
  // A line without geometry keeps reading order by getting its own synthetic row.
  const lines: OcrLine[] = result.blocks
    .flatMap((b) => b.lines)
    .map((l, i) => ({ text: l.text, frame: l.frame ?? { top: i * 40, left: 0, height: 20 } }));
  return linesToRows(lines);
}
