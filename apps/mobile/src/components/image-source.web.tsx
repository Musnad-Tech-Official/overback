import { useRef } from 'react';
import { checkedImageType, supportedImages, type ImageSourceProps } from '../lib/upload-image';
import { prepareWebReceipt } from '../lib/web-receipt-image';
import { Button } from './ui';

export function ImageSource({ disabled, label, choose }: ImageSourceProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        aria-label={label}
        accept={supportedImages.join(',')}
        hidden
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file || disabled) return;
          choose(async (preparing) => {
            preparing();
            const { blob, compressed } = await prepareWebReceipt(file);
            const bytes = await blob.arrayBuffer();
            checkedImageType(bytes, blob.type);
            const uri = URL.createObjectURL(blob);
            return { uri, bytes, compressed, dispose: () => URL.revokeObjectURL(uri) };
          });
        }}
      />
      <Button
        label={label}
        icon="upload"
        variant="secondary"
        disabled={disabled}
        onPress={() => input.current?.click()}
      />
    </>
  );
}
