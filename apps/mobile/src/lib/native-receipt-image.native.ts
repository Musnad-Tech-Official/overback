import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
export const nativeReceiptCompressionAvailable = true;
export type PreparedNativeReceipt = {
  uri: string;
  bytes: ArrayBuffer;
  compressed: boolean;
  temporary: boolean;
};
import { imageLimit as limit, imageMime, checkImageSource } from './upload-image';
export function disposeNativeReceipt(uri: string) {
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    /* cache cleanup best effort */
  }
}
export async function prepareNativeReceipt(asset: {
  uri: string;
  width: number;
  height: number;
}): Promise<PreparedNativeReceipt> {
  const source = new File(asset.uri);
  if (!source.exists) throw Error('missing image');
  checkImageSource(source.size, asset.width, asset.height);
  const header = await source.arrayBuffer();
  if (!imageMime(header)) throw Error('unsupported receipt image');
  if (header.byteLength <= limit)
    return { uri: asset.uri, bytes: header, compressed: false, temporary: false };
  // Avoid aggressive resizing; preview the exact output before customer approval.
  const context = ImageManipulator.manipulate(asset.uri);
  try {
    if (Math.max(asset.width, asset.height) > 2200)
      context.resize(asset.width >= asset.height ? { width: 2200 } : { height: 2200 });
    const image = await context.renderAsync();
    try {
      for (const compress of [0.94, 0.88, 0.82, 0.76]) {
        const result = await image.saveAsync({ format: SaveFormat.JPEG, compress });
        let keep = false;
        try {
          const output = new File(result.uri);
          if (output.exists && output.size > 0 && output.size <= limit) {
            const bytes = await output.arrayBuffer();
            if (bytes.byteLength <= limit && imageMime(bytes) === 'image/jpeg') {
              keep = true;
              return { uri: result.uri, bytes, compressed: true, temporary: true };
            }
          }
        } finally {
          if (!keep) disposeNativeReceipt(result.uri);
        }
      }
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
  throw Error('cannot compress without excessive quality loss');
}
