export const imageLimit = 2 * 1024 * 1024;
export const sourceLimit = 24 * 1024 * 1024;
export const supportedImages = ['image/png', 'image/jpeg', 'image/webp'] as const;
export type ImagePurpose = 'receipt' | 'support' | 'avatar';

export function imageMime(bytes: ArrayBuffer) {
  const b = new Uint8Array(bytes);
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((n, i) => b[i] === n)) return 'image/png';
  if (b[0] === 255 && b[1] === 216 && b[2] === 255) return 'image/jpeg';
  if ([82, 73, 70, 70].every((n, i) => b[i] === n) && [87, 69, 66, 80].every((n, i) => b[i + 8] === n))
    return 'image/webp';
  return null;
}

export function checkImageSource(size: number, width: number, height: number) {
  if (
    !Number.isSafeInteger(size) ||
    size < 1 ||
    size > sourceLimit ||
    !Number.isSafeInteger(width) ||
    width < 1 ||
    !Number.isSafeInteger(height) ||
    height < 1 ||
    width * height > 50_000_000
  )
    throw Error('image dimensions or size');
}

export function checkedImageType(bytes: ArrayBuffer, declared?: string) {
  const mime = imageMime(bytes);
  if (!mime || bytes.byteLength > imageLimit || (declared !== undefined && mime !== declared))
    throw Error('invalid upload image');
  return mime;
}

export type LocalImage = { uri: string; bytes: ArrayBuffer; compressed: boolean; dispose: () => void };
export type ImageSourceProps = {
  label: string;
  disabled: boolean;
  choose: (select: (preparing: () => void) => Promise<LocalImage | null>) => void;
};

export const cameraDenied = 'يلزم السماح بالكاميرا لالتقاط الصورة.';
export const pickerLabels = {
  receipt: {
    action: 'اختيار لقطة شاشة الإيصال',
    alt: 'معاينة لقطة شاشة الإيصال',
    review: 'تأكد من وضوح المبلغ والمرجع وتاريخ التحويل. لم تُرفع الصورة بعد.',
    upload: 'جارٍ رفع الإيصال والتحقق منه…',
    error: 'تعذر تأكيد الرفع. تحقق من حالة الإيصال قبل إعادة المحاولة.',
  },
  support: {
    action: 'اختيار صورة للمحادثة',
    alt: 'معاينة صورة المحادثة',
    review: 'تأكد من وضوح الصورة وعدم احتوائها على بيانات حساسة.',
    upload: 'جارٍ إرفاق الصورة…',
    error: 'تعذر إرفاق الصورة. تحقق من المحادثة قبل إعادة المحاولة.',
  },
  avatar: {
    action: 'اختيار صورة شخصية',
    alt: 'معاينة الصورة الشخصية',
    review: 'راجع الصورة قبل حفظها في حسابك.',
    upload: 'جارٍ حفظ الصورة الشخصية…',
    error: 'تعذر حفظ الصورة الشخصية. تحقق من الاتصال وحاول مجددًا.',
  },
} as const;
