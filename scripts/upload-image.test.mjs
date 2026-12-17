import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  checkedImageType,
  checkImageSource,
  imageLimit,
  sourceLimit,
  imageMime,
  pickerLabels,
} from '../apps/mobile/src/lib/upload-image.ts';
import { prepareWebReceipt } from '../apps/mobile/src/lib/web-receipt-image.ts';

const png = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);
const jpeg = Uint8Array.of(255, 216, 255);
const webp = Uint8Array.of(82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80);

test('upload headers require a supported image matching the declared type', async () => {
  for (const [start, type] of [
    [png, 'image/png'],
    [jpeg, 'image/jpeg'],
    [webp, 'image/webp'],
  ]) {
    assert.equal(checkedImageType(start.buffer, type), type);
    assert.equal(imageMime(start.slice(0, -1).buffer), null);
    assert.throws(() => checkedImageType(start.buffer, 'application/pdf'));
  }
  await assert.rejects(prepareWebReceipt(new Blob([png], { type: 'image/jpeg' })), /invalid image type/);
  await assert.rejects(prepareWebReceipt(new Blob([])), /image source size/);
});
test('source and final image limits are independent and inclusive', () => {
  checkImageSource(sourceLimit, 10000, 5000);
  for (const args of [
    [sourceLimit + 1, 1, 1],
    [1, 10001, 5000],
    [0, 1, 1],
    [1, 0, 1],
    [1, 1, Infinity],
    [1, NaN, 1],
    [1, 0.5, 1],
  ])
    assert.throws(() => checkImageSource(...args));
  const file = new Uint8Array(imageLimit + 1);
  file.set(png);
  assert.equal(checkedImageType(file.slice(0, -1).buffer), 'image/png');
  assert.throws(() => checkedImageType(file.buffer));
});
test('non-payment picker copy avoids payment instructions and identifies the intended action', () => {
  for (const purpose of ['support', 'avatar'])
    assert.doesNotMatch(Object.values(pickerLabels[purpose]).join(' '), /إيصال|تحويل|المبلغ|مرجع/);
  assert.match(pickerLabels.avatar.action, /شخصية/);
  assert.match(pickerLabels.support.review, /حساسة/);
  assert.match(pickerLabels.receipt.review, /المرجع/);
});
test('the Expo bootstrap adapter matches the native image processor', () => {
  const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
  assert.equal(
    source('../apps/mobile/src/lib/native-receipt-image.native.ts'),
    source('native-bootstrap/native-receipt-image.native.ts.txt'),
  );
});
