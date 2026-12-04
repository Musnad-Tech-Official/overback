import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

type Manifest = { version: string; count: number };
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const read = (key: string) => SecureStore.getItemAsync(key, options);
const write = (key: string, value: string) => SecureStore.setItemAsync(key, value, options);
const remove = (key: string) => SecureStore.deleteItemAsync(key, options);
const manifestKey = (key: string) => key + '.manifest';
const chunkKey = (key: string, version: string, i: number) => key + '.' + version + '.' + i;
async function manifest(key: string): Promise<Manifest | null> {
  const value = await read(manifestKey(key));
  if (!value) return null;
  try {
    const m = JSON.parse(value) as Manifest;
    return /^[a-z0-9]+$/.test(m.version) && Number.isInteger(m.count) && m.count > 0 && m.count <= 256 ? m : null;
  } catch { return null; }
}
async function clearChunks(key: string, m: Manifest | null) {
  if (m) await Promise.allSettled(Array.from({ length: m.count }, (_, i) => remove(chunkKey(key, m.version, i))));
}
// Chunk to avoid platform item size limits. Commit manifest last, then remove previous chunks.
export const sessionStorage = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === 'web') return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
    const m = await manifest(key);
    if (!m) return null;
    const parts = await Promise.all(Array.from({ length: m.count }, (_, i) => read(chunkKey(key, m.version, i))));
    return parts.some(v => v === null) ? null : parts.join('');
  },
  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') { if (typeof window !== 'undefined') window.localStorage.setItem(key, value); return; }
    const previous = await manifest(key);
    const chars = Array.from(value);
    const parts = Array.from({ length: Math.max(1, Math.ceil(chars.length / 400)) }, (_, i) => chars.slice(i*400, (i+1)*400).join(''));
    if (parts.length > 256) throw new Error('Session exceeds storage limit');
    const next = { version: Date.now().toString(36) + Math.random().toString(36).slice(2), count: parts.length };
    try {
      for (let i=0; i<parts.length; i++) await write(chunkKey(key, next.version, i), parts[i]);
      await write(manifestKey(key), JSON.stringify(next));
    } catch (error) { await clearChunks(key, next); throw error; }
    await clearChunks(key, previous);
  },
  async removeItem(key: string): Promise<void> {
    if (Platform.OS === 'web') { if (typeof window !== 'undefined') window.localStorage.removeItem(key); return; }
    const previous = await manifest(key);
    await remove(manifestKey(key));
    await clearChunks(key, previous);
  }
};
