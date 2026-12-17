import { useQuery } from '@tanstack/react-query';
import { loadMyFailedRefunds } from '@overback/api';
import { getAuthClient } from '../lib/auth-client';
import { formatCatalogPrice } from '../lib/catalog';
import { useAuthStore } from '../state/app-state';
import { Surface, SectionHeading } from './store-layout';
import { Button, Notice } from './ui';

export function OrderRefund({ userId, orderId }: { userId: string; orderId: string }) {
  const query = useQuery({
    queryKey: ['own-failed-refunds', userId, orderId],
    queryFn: async ({ signal }) => {
      const sameUser = () => useAuthStore.getState().session?.user.id === userId;
      if (!sameUser()) throw Error('session changed');
      const rows = await loadMyFailedRefunds(getAuthClient(), [orderId], signal);
      if (!sameUser()) throw Error('session changed');
      return rows[0] ?? null;
    },
    gcTime: 0,
    refetchInterval: (query) => (query.state.data?.status === 'pending' ? 30000 : false),
    refetchIntervalInBackground: false,
    retry: false,
  });
  const refund = query.data;
  return (
    <Surface>
      <SectionHeading title="استرداد الحوالة" />
      {query.isPending ? (
        <Notice>جارٍ تحميل حالة الاسترداد…</Notice>
      ) : query.isError ? (
        <Notice tone="warning">تعذر التحقق من حالة الاسترداد. حاول مجددًا.</Notice>
      ) : !refund ? (
        <Notice>لا توجد حالة استرداد مؤكدة لهذا الطلب.</Notice>
      ) : (
        <Notice tone={refund.status === 'refunded' ? 'success' : 'info'}>
          {(refund.status === 'refunded' ? 'سجّل المتجر ردّ المبلغ كاملًا' : 'بانتظار ردّ المبلغ كاملًا') +
            ' · ' +
            formatCatalogPrice(refund.amount, refund.currency_code)}
        </Notice>
      )}
      {(query.isError || (!query.isPending && refund?.status !== 'refunded')) && (
        <Button
          label="تحديث حالة الاسترداد"
          variant="outline"
          busy={query.isFetching}
          onPress={() => void query.refetch()}
        />
      )}
    </Surface>
  );
}
