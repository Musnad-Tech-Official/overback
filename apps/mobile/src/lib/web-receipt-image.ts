// Browser-only preprocessing. Keep originals when already within the upload cap.
import { imageMime, imageLimit as limit, sourceLimit, checkImageSource } from './upload-image.ts';
export async function prepareWebReceipt(file: Blob): Promise<{ blob: Blob; compressed: boolean }> {
  if (file.size <= 0 || file.size > sourceLimit) throw Error('image source size');
  if (imageMime(await file.slice(0, 12).arrayBuffer()) !== file.type) throw Error('invalid image type');
  const url = URL.createObjectURL(file),
    image = new Image();
  try {
    image.src = url;
    await image.decode();
    checkImageSource(file.size, image.naturalWidth, image.naturalHeight);
    if (file.size <= limit) return { blob: file, compressed: false };
    // Never aggressively shrink small text. At most downscale the longer side to 2200px.
    const canvas = document.createElement('canvas'),
      ratio = Math.min(1, 2200 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error('canvas unavailable');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.94, 0.88, 0.82, 0.76]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (blob && blob.size > 0 && blob.size <= limit) return { blob, compressed: true };
    }
    throw Error('cannot compress without excessive quality loss');
  } finally {
    URL.revokeObjectURL(url);
  }
}
