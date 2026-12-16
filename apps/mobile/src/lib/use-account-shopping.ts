import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { loadShoppingState, saveShoppingState, shoppingKeys } from '@overback/api';
import { shoppingOutboxSchema } from '@overback/validation';
import { getAuthClient } from './auth-client';
import { useAuthStore } from '../state/app-state';
import {
  readShoppingOutbox,
  persistShoppingOutbox,
  clearShoppingOutbox,
  shoppingOutboxKey,
  withShoppingWriteLock,
  type ShoppingOutbox,
} from './shopping-outbox';
import {
  shoppingConflict,
  prepareShoppingMerge,
  type ShoppingData,
  type ShoppingState,
} from './shopping-reconcile';
const operationId = () =>
  globalThis.crypto?.randomUUID?.() ??
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const n = Math.floor(Math.random() * 16);
    return (c === 'x' ? n : (n & 3) | 8).toString(16);
  });
// Mount exactly once, above all account shopping consumers. Not a Zustand cache.
// A pending write is durable before sending. Never retry a different operation ID
// after a lost response. No automatic overwrite on conflict.
export function useAccountShopping(userId: string, onApplied: (pending: ShoppingOutbox) => Promise<void>) {
  const qc = useQueryClient(),
    key = shoppingKeys.own(userId),
    outboxKey = ['shopping-outbox', userId] as const,
    lock = useRef(false);
  const own = () => {
    if (!userId || useAuthStore.getState().session?.user.id !== userId) throw Error('session changed');
  };
  const server = useQuery({
    queryKey: key,
    enabled: !!userId,
    queryFn: async ({ signal }) => {
      own();
      const state = await loadShoppingState(getAuthClient(), userId, signal);
      own();
      return state;
    },
    staleTime: 0,
    gcTime: 0,
  });
  const outbox = useQuery({
    queryKey: outboxKey,
    enabled: !!userId,
    queryFn: async () => {
      own();
      const pending = await readShoppingOutbox(userId);
      own();
      return pending;
    },
    staleTime: Infinity,
    gcTime: 0,
  });
  useEffect(() => {
    if (!userId || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const listener = (event: StorageEvent) => {
      if (event.key !== shoppingOutboxKey(userId)) return;
      void qc.invalidateQueries({ queryKey: outboxKey, exact: true });
      void qc.invalidateQueries({ queryKey: key, exact: true });
    };
    window.addEventListener('storage', listener);
    return () => window.removeEventListener('storage', listener);
  }, [userId, qc]);
  const mutation = useMutation({
    mutationKey: ['shopping-write', userId],
    networkMode: 'always',
    retry: false,
    gcTime: 0,
    mutationFn: async (pending: ShoppingOutbox) => {
      own();
      return saveShoppingState(getAuthClient(), userId, pending.write);
    },
  });
  const pending = outbox.data ?? null;
  const reconciliation = shoppingConflict(pending, server.data);
  async function exclusive<T>(work: () => Promise<T>) {
    if (lock.current) throw Error('shopping busy');
    lock.current = true;
    try {
      return await withShoppingWriteLock(userId, async () => {
        own();
        return work();
      });
    } finally {
      lock.current = false;
    }
  }
  async function latest() {
    const state = await loadShoppingState(getAuthClient(), userId, new AbortController().signal);
    own();
    await qc.cancelQueries({ queryKey: key, exact: true });
    own();
    qc.setQueryData(key, state);
    return state;
  }
  async function send(pending: ShoppingOutbox) {
    own();
    const result = await mutation.mutateAsync(pending);
    own();
    if (result.status === 'applied' && result.state.revision !== pending.write.operation)
      throw Error('unexpected shopping acknowledgement');
    await qc.cancelQueries({ queryKey: key, exact: true });
    own();
    qc.setQueryData(key, result.state);
    if (result.status === 'applied') {
      await onApplied(pending);
      own();
      await clearShoppingOutbox(userId, pending.write.operation);
      own();
      qc.setQueryData(outboxKey, null);
    }
    return result;
  }
  async function commit(
    next: ShoppingData,
    expected: ShoppingState['revision'],
    guestImport?: ShoppingOutbox['guestImport'],
  ) {
    return exclusive(async () => {
      const base = qc.getQueryData<ShoppingState>(key);
      if (!base || base.revision !== expected || !outbox.isSuccess || qc.getQueryData(outboxKey) !== null)
        throw Error('shopping not ready');
      const nextPending = shoppingOutboxSchema.parse({
        userId,
        base,
        write: { expected, operation: operationId(), ...next },
        ...(guestImport ? { guestImport } : {}),
      });
      await persistShoppingOutbox(userId, nextPending);
      own();
      qc.setQueryData(outboxKey, nextPending);
      return send(nextPending);
    });
  }
  async function reviewedOperation() {
    const stored = await readShoppingOutbox(userId);
    own();
    if (!stored || stored.write.operation !== pending?.write.operation) {
      qc.setQueryData(outboxKey, stored);
      await latest();
      throw Error('pending operation changed');
    }
    return stored;
  }
  const retry = () => exclusive(async () => send(await reviewedOperation()));
  const mergePending = () =>
    exclusive(async () => {
      if (!pending || !server.data || reconciliation?.kind !== 'merge') throw Error('no merge to review');
      const stored = await reviewedOperation();
      const current = await latest();
      const nextPending = shoppingOutboxSchema.parse(
        prepareShoppingMerge(pending, stored, server.data, current, operationId()),
      );
      own();
      await persistShoppingOutbox(userId, nextPending, stored.write.operation);
      own();
      qc.setQueryData(outboxKey, nextPending);
      return send(nextPending);
    });
  const discardPending = () =>
    exclusive(async () => {
      const stored = await reviewedOperation();
      // Re-read authoritative data before discarding; an earlier reply may have been lost.
      const state = await latest();
      if (state.revision === stored.write.operation) await onApplied(stored);
      own();
      await clearShoppingOutbox(userId, stored.write.operation);
      own();
      qc.setQueryData(outboxKey, null);
      mutation.reset();
    });
  return { server, outbox, mutation, pending, reconciliation, commit, retry, discardPending, mergePending };
}
