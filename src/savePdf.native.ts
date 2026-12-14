import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** iOS/Android: writes the PDF to the app's cache and opens the share sheet (Save to Files, Print, Mail…). */
export async function savePdf(bytes: Uint8Array, filename: string): Promise<void> {
  const file = new File(Paths.cache, filename);
  file.create({ overwrite: true });
  await file.write(bytes);
  await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
}
