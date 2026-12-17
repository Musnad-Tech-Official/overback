import { useRouter, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useState } from 'react';
import { theme } from '@overback/theme';
import { copyTransferText, transferClipboardAvailable } from '../src/lib/transfer-clipboard';
import Animated from 'react-native-reanimated';
import { enterPanel } from '../src/components/motion';
import { Icon } from '../src/components/icons';
import { useQuery } from '@tanstack/react-query';
import { loadOrders, orderKeys } from '@overback/api';
import { useAuthStore } from '../src/state/app-state';
import { getAuthClient } from '../src/lib/auth-client';
import { shopId } from '../src/lib/shop-routes';
import { formatCatalogPrice } from '../src/lib/catalog';
import { useTheme } from '../src/theme/theme-provider';
import { AppText } from '../src/theme/typography';
import { StoreLayout, AppBar, Surface } from '../src/components/store-layout';
import { OrderRefund } from '../src/components/order-refund';
import { TransferDetails } from '../src/components/transfer-details';
import { OrderStatusBadge } from '../src/components/order-status';
import { AmountRow } from '../src/components/commerce-primitives';
import { Button, Notice } from '../src/components/ui';
export default function CheckoutResult() {
  const router = useRouter(),
    params = useLocalSearchParams(),
    id = shopId(params.order),
    user = useAuthStore((s) => s.session?.user.id),
    { colors } = useTheme();
  const [copied, setCopied] = useState(false),
    displayEnabled = process.env.EXPO_PUBLIC_OVERBACK_ORDER_DISPLAY_ENABLED === 'true';
  const q = useQuery<Awaited<ReturnType<typeof loadOrders>>>({
    refetchInterval: (query) =>
      query.state.data?.rows[0]?.status === 'pending_confirmation' ? 30000 : false,
    refetchIntervalInBackground: false,
    queryKey: [...orderKeys.own(user ?? ''), 0, id, displayEnabled],
    enabled: !!user && !!id,
    queryFn: ({ signal }) =>
      loadOrders(
        getAuthClient(),
        { userId: user!, orderId: id!, page: 0, includeReference: displayEnabled },
        signal,
      ),
    staleTime: 0,
    gcTime: 0,
  });
  const order = q.data?.rows.find((o) => o.id === id && o.customer_id === user);
  const display = useQuery({
    queryKey: [...orderKeys.own(user ?? ''), 'result-display', id],
    enabled: displayEnabled && !!order && !!user,
    queryFn: async ({ signal }) => {
      if (useAuthStore.getState().session?.user.id !== user) throw Error('session changed');
      const { data, error } = await getAuthClient()
        .rpc('overback_customer_order_display', { p_order: id })
        .abortSignal(signal);
      if (
        useAuthStore.getState().session?.user.id !== user ||
        error ||
        !data ||
        !['gross_products', 'gross_delivery', 'discount'].every(
          (k) => typeof data[k] === 'string' && /^\d+(\.\d{1,2})?$/.test(data[k]),
        )
      )
        throw Error('order display unavailable');
      return data as { gross_products: string; gross_delivery: string; discount: string };
    },
    gcTime: 0,
    staleTime: 0,
  });
  const reference = order?.order_number ? 'OB-' + order.order_number : order?.id.slice(0, 8);
  const closed = order?.status === 'cancelled' || order?.status === 'returned_to_warehouse';
  const delivered = order?.status === 'delivered';
  const header = (
    <AppBar
      title={
        closed || delivered
          ? 'تفاصيل الطلب'
          : order?.payment_method === 'manual_transfer'
            ? 'إتمام الدفع'
            : 'تم تسجيل الطلب'
      }
      back={{ label: 'متابعة التسوق', onPress: () => router.replace('/') }}
    />
  );
  return (
    <StoreLayout header={header}>
      {!id ? (
        <Notice>رابط الطلب غير صالح.</Notice>
      ) : !user || q.isPending ? (
        <Notice>جارٍ التحقق من الطلب…</Notice>
      ) : q.isError ? (
        <Button label="إعادة تحميل الطلب" onPress={() => void q.refetch()} />
      ) : !order ? (
        <Notice>لم نجد هذا الطلب في حسابك.</Notice>
      ) : (
        <>
          <Animated.View
            entering={enterPanel}
            style={{
              alignItems: 'center',
              padding: 16,
              borderRadius: 12,
              gap: 6,
              backgroundColor: colors.surface,
            }}
          >
            <View
              className="w-16 h-16 rounded-full items-center justify-center"
              style={{
                backgroundColor:
                  order.payment_method === 'manual_transfer' ? colors.infoSurface : theme.brand.accent,
              }}
            >
              <Icon
                name={order.payment_method === 'manual_transfer' ? 'wallet' : 'check'}
                size={32}
                color={order.payment_method === 'manual_transfer' ? colors.info : theme.brand.ink}
              />
            </View>
            <AppText
              accessibilityRole="header"
              style={{ fontSize: 22, fontWeight: '700', color: colors.text, textAlign: 'center' }}
            >
              {closed
                ? 'الطلب مغلق'
                : delivered
                  ? 'تم تسليم طلبك'
                  : order.payment_method === 'manual_transfer'
                    ? 'تم تسجيل الطلب — متابعة الدفع'
                    : 'تم تسجيل طلبك!'}
            </AppText>
            <AppText className="text-center text-sm" style={{ color: colors.muted }}>
              شكراً لتسوقك من أوفر باك
            </AppText>
            <View className="flex-row-reverse items-center gap-1">
              <AppText selectable style={{ fontSize: 13, color: colors.text, textAlign: 'center' }}>
                طلب {reference}
              </AppText>
              {transferClipboardAvailable && reference && (
                <Button
                  icon="copy"
                  label={copied ? 'تم النسخ' : 'نسخ'}
                  size="small"
                  variant="ghost"
                  onPress={async () => setCopied(await copyTransferText(reference))}
                />
              )}
            </View>
            <View className="items-center">
              <OrderStatusBadge status={order.status} />
            </View>
            {order.status === 'pending_confirmation' && (
              <AppText className="text-center text-xs" style={{ color: colors.muted }}>
                تم تسجيل الطلب، وهو بانتظار تأكيد الإدارة.
              </AppText>
            )}
          </Animated.View>
          <Surface>
            <AmountRow
              label="المنتجات"
              value={formatCatalogPrice(
                display.data?.gross_products ?? order.quote.products_display,
                order.currency_code,
              )}
            />
            <AmountRow
              label="التوصيل"
              value={formatCatalogPrice(
                display.data?.gross_delivery ?? order.quote.delivery_display,
                order.currency_code,
              )}
            />
            {display.data && Number(display.data.discount) > 0 && (
              <AmountRow
                label="الخصم"
                value={formatCatalogPrice(display.data.discount, order.currency_code)}
              />
            )}
            <AmountRow
              label="الإجمالي"
              value={formatCatalogPrice(order.quote.total_display, order.currency_code)}
              total
            />
            {displayEnabled && display.isError && (
              <Notice>تعذر تحميل تفصيل الخصم. الإجمالي المحفوظ معروض أعلاه.</Notice>
            )}
          </Surface>
          {order.payment_method === 'manual_transfer' ? (
            <>
              {closed && process.env.EXPO_PUBLIC_OVERBACK_FAILED_PREPAID_REFUNDS_ENABLED === 'true' && (
                <OrderRefund userId={user!} orderId={order.id} />
              )}
              <TransferDetails
                closed={closed}
                key={user + ':' + order.id}
                userId={user!}
                orderId={order.id}
              />
            </>
          ) : closed || delivered ? null : (
            <View className="flex-row-reverse items-center justify-center gap-2 py-1">
              <Icon name="wallet" size={20} color={colors.link} />
              <AppText className="text-center text-sm" style={{ color: colors.muted }}>
                ستدفع قيمة طلبك عند الاستلام.
              </AppText>
            </View>
          )}
          <Button
            label="تتبع طلبي"
            icon="package"
            variant={order.payment_method === 'manual_transfer' ? 'outline' : 'primary'}
            onPress={() =>
              router.replace({ pathname: '/my-shop', params: { section: 'orders', target: order.id } })
            }
          />
          <Button icon="bag" label="متابعة التسوق" variant="outline" onPress={() => router.replace('/')} />
        </>
      )}
    </StoreLayout>
  );
}
