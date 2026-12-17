import * as ImagePicker from 'expo-image-picker';
import {
  prepareNativeReceipt,
  disposeNativeReceipt,
  nativeReceiptCompressionAvailable,
} from '../lib/native-receipt-image';
import { cameraDenied, type ImageSourceProps } from '../lib/upload-image';
import { Button } from './ui';

export function ImageSource({ label, disabled, choose }: ImageSourceProps) {
  const select = (camera: boolean) =>
    choose(async (preparing) => {
      if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw Error(cameraDenied);
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        allowsEditing: false,
        allowsMultipleSelection: false,
        quality: nativeReceiptCompressionAvailable ? 1 : 0.88,
        exif: false,
        base64: false,
      };
      const result = camera
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled) return null;
      preparing();
      const image = await prepareNativeReceipt(result.assets[0]);
      return {
        ...image,
        dispose: () => {
          if (image.temporary) disposeNativeReceipt(image.uri);
        },
      };
    });
  return (
    <>
      <Button
        label={label}
        icon="upload"
        variant="secondary"
        disabled={disabled}
        onPress={() => select(false)}
      />
      <Button
        label="التقاط صورة بالكاميرا"
        variant="outline"
        disabled={disabled}
        onPress={() => select(true)}
      />
    </>
  );
}
