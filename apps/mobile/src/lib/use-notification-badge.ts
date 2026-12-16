import { useQuery } from '@tanstack/react-query';
import { loadNotificationInbox } from '@overback/api';
import { getAuthClient } from './auth-client';
import { useAuthStore } from '../state/app-state';
export function useNotificationBadge(visible: boolean) {
  const session = useAuthStore((s) => s.session);
  const notifications = useQuery({
    queryKey: ['notifications', session?.user.id, 'badge'],
    enabled: visible && !!session && process.env.EXPO_PUBLIC_OVERBACK_NOTIFICATIONS_ENABLED === 'true',
    queryFn: async ({ signal }) => {
      const id = session!.user.id,
        seen = new Set<string>();
      let count = 0,
        more = false;
      if (process.env.EXPO_PUBLIC_OVERBACK_NOTIFICATION_FILTERS_ENABLED === 'true') {
        if (useAuthStore.getState().session?.user.id !== id) throw Error('session changed');
        const result = await loadNotificationInbox(
          getAuthClient(),
          0,
          signal,
          process.env.EXPO_PUBLIC_OVERBACK_PAYMENT_NOTIFICATIONS_ENABLED === 'true',
          'all',
        );
        if (useAuthStore.getState().session?.user.id !== id || result.unreadCount === undefined)
          throw Error('notification count unavailable');
        return { count: result.unreadCount, more: false };
      }
      for (let page = 0; page < 5; page++) {
        if (useAuthStore.getState().session?.user.id !== id) throw Error('session changed');
        const result = await loadNotificationInbox(
          getAuthClient(),
          page,
          signal,
          process.env.EXPO_PUBLIC_OVERBACK_PAYMENT_NOTIFICATIONS_ENABLED === 'true',
        );
        if (useAuthStore.getState().session?.user.id !== id) throw Error('session changed');
        for (const row of result.rows)
          if (!seen.has(row.event_key)) {
            seen.add(row.event_key);
            if (!row.is_read) count++;
          }
        more = result.more;
        if (!more) break;
      }
      return { count, more };
    },
    staleTime: 30000,
    refetchInterval: 60000,
    gcTime: 0,
  });
  return notifications.isSuccess && !notifications.isError && notifications.data.count > 0
    ? notifications.data.count + (notifications.data.more ? '+' : '')
    : notifications.isSuccess && notifications.data.more
      ? '…'
      : undefined;
}
