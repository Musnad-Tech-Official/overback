import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, View } from 'react-native';
import { AppText } from '../theme/typography';
import { useTheme } from '../theme/theme-provider';
import {
  cameraDenied,
  checkedImageType,
  pickerLabels,
  type ImagePurpose,
  type ImageSourceProps,
  type LocalImage,
} from '../lib/upload-image';
import { ImageSource } from './image-source';
import { Button, Notice } from './ui';

type Props = {
  purpose?: ImagePurpose;
  disabled: boolean;
  onBusy: (busy: boolean) => void;
  onFile: (bytes: ArrayBuffer, mime: string) => Promise<void>;
};
type Selection = LocalImage & { mime: string };
export function ReceiptPicker({ disabled, onBusy, onFile, purpose = 'receipt' }: Props) {
  const { colors } = useTheme(),
    copy = pickerLabels[purpose];
  const current = useRef<Selection | null>(null),
    alive = useRef(true),
    lock = useRef(false);
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [ready, setReady] = useState(false),
    [error, setError] = useState(''),
    [expanded, setExpanded] = useState(false);
  const [phase, setPhase] = useState<'choose' | 'prepare' | 'upload' | null>(null);
  const busy = phase !== null;
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      current.current?.dispose();
      current.current = null;
    };
  }, []);
  const clear = () => {
    current.current?.dispose();
    current.current = null;
    setSelected(null);
    setReady(false);
    setExpanded(false);
    setError('');
  };
  const begin = (step: 'choose' | 'upload') => {
    lock.current = true;
    setPhase(step);
    setError('');
    onBusy(true);
  };
  const finish = () => {
    lock.current = false;
    if (alive.current) setPhase(null);
    onBusy(false);
  };
  const choose: ImageSourceProps['choose'] = async (select) => {
    if (disabled || lock.current) return;
    begin('choose');
    let image: LocalImage | null = null;
    try {
      image = await select(() => {
        if (alive.current) setPhase('prepare');
      });
      if (!image || !alive.current) return;
      const mime = checkedImageType(image.bytes);
      clear();
      current.current = { ...image, mime };
      setSelected(current.current);
      image = null;
    } catch (cause) {
      if (!alive.current) return;
      // Never leave an old picture ready for submission after an invalid replacement.
      clear();
      setError(
        cause instanceof Error && cause.message === cameraDenied
          ? cameraDenied
          : 'تعذر تجهيز الصورة. اختر صورة PNG أو JPEG أو WebP واضحة لا تتجاوز ٢٤ ميجابايت.',
      );
    } finally {
      image?.dispose();
      finish();
    }
  };
  const upload = async () => {
    if (disabled || lock.current || !selected || selected !== current.current || !ready) return;
    begin('upload');
    try {
      await onFile(selected.bytes, selected.mime);
      if (alive.current) clear();
    } catch {
      if (alive.current) setError(copy.error);
    } finally {
      finish();
    }
  };
  const progress =
    phase === 'upload' ? copy.upload : phase === 'prepare' ? 'جارٍ تجهيز الصورة…' : 'جارٍ اختيار الصورة…';
  return (
    <View
      className="gap-3 rounded-xl border p-3"
      style={{ backgroundColor: colors.background, borderColor: colors.border }}
    >
      <AppText className="text-center text-xs" style={{ color: colors.muted }}>
        يُقبل PNG وJPEG وWebP حتى ٢٤ ميجابايت. تُضغط الصور الأكبر من ٢ ميجابايت قبل الرفع.
      </AppText>
      <ImageSource
        label={selected ? 'اختيار صورة أخرى' : copy.action}
        disabled={disabled || busy}
        choose={choose}
      />
      {busy && (
        <View
          accessibilityRole="progressbar"
          accessibilityLabel={progress}
          className="flex-row-reverse items-center gap-2"
        >
          <ActivityIndicator color={colors.link} />
          <AppText className="flex-1 text-sm" style={{ color: colors.text }}>
            {progress}
          </AppText>
        </View>
      )}
      {selected && (
        <>
          <Notice>
            {selected.compressed ? 'تم ضغط الصورة. ' : ''}
            {copy.review}
          </Notice>
          <View
            onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
            className="overflow-hidden rounded-xl"
          >
            {width > 0 && (
              <ScrollView
                horizontal
                scrollEnabled={expanded}
                showsHorizontalScrollIndicator={expanded}
                style={{ height: expanded ? 400 : 200 }}
              >
                <Image
                  key={selected.uri}
                  source={{ uri: selected.uri }}
                  accessibilityLabel={copy.alt}
                  resizeMode="contain"
                  style={{
                    width: expanded ? width * 2 : width,
                    height: expanded ? 400 : 200,
                    borderRadius: 12,
                  }}
                  onLoad={() => {
                    if (selected === current.current) setReady(true);
                  }}
                  onError={() => {
                    if (selected !== current.current) return;
                    clear();
                    setError('تعذر قراءة الصورة. اختر صورة أخرى.');
                  }}
                />
              </ScrollView>
            )}
          </View>
          <Button
            label={expanded ? 'تصغير المعاينة' : 'معاينة بحجم أكبر'}
            variant="ghost"
            disabled={!ready || busy}
            onPress={() => setExpanded(!expanded)}
          />
          <Button
            label="رفع هذه الصورة"
            icon="upload"
            disabled={disabled || busy || !ready}
            busy={phase === 'upload'}
            onPress={() => void upload()}
          />
          <Button
            label="إزالة الصورة المختارة"
            icon="trash"
            variant="ghost"
            disabled={disabled || busy}
            onPress={clear}
          />
        </>
      )}
      {!!error && <Notice>{error}</Notice>}
    </View>
  );
}
