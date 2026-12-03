// Device side of reports: write a file, open the share sheet, open WhatsApp. Thin on purpose; the content comes from report.ts.
import { Linking, Platform, Share } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { buildReportHtml, buildShareText, buildXlsx, type ReportData } from './report';

const safeName = (r: ReportData, ext: string) => `RoomSplit-${r.roomName}-${r.monthLabel}`.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-+/g, '-') + '.' + ext;

export async function sharePdf(r: ReportData): Promise<void> {
  const html = buildReportHtml(r);
  if (Platform.OS === 'web') return Print.printAsync({ html }); // preview only: opens the browser print dialog
  const { uri } = await Print.printToFileAsync({ html });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Share report', UTI: 'com.adobe.pdf' });
}

export async function shareXlsx(r: ReportData): Promise<void> {
  const bytes = buildXlsx(r);
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = safeName(r, 'xlsx');
    a.click();
    URL.revokeObjectURL(url);
    return;
  }
  const file = new File(Paths.cache, safeName(r, 'xlsx'));
  file.create({ overwrite: true });
  file.write(bytes);
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    dialogTitle: 'Share spreadsheet',
    UTI: 'org.openxmlformats.spreadsheetml.sheet',
  });
}

/** Opens WhatsApp with the text ready to send. Falls back to the normal share sheet when WhatsApp is not installed. */
export async function shareWhatsApp(r: ReportData): Promise<void> {
  const text = buildShareText(r);
  try {
    await Linking.openURL(`whatsapp://send?text=${encodeURIComponent(text)}`);
  } catch {
    await Share.share({ message: text });
  }
}
