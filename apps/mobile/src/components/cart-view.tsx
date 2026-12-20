import { liveCouponEnabled } from '../lib/checkout-config';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useAuthStore } from '../state/app-state';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { catalogKeys, loadCartOffers, loadActiveCheckout, orderKeys } from '@overback/api';
import { ActivityIndicator, View, Pressable, useWindowDimensions } from 'react-native';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ShoppingConflictError, useShopping, type CartMoveReceipt } from './shopping-provider';
import { previewActor, previewOf, rememberSavedPreviews } from '../lib/saved-product-preview';
import { ShoppingStatusPanel } from './shopping-status-panel';
import { cartTotals, MAX_QUANTITY, type CartLine } from '../lib/cart';
import { formatCatalogPrice } from '../lib/catalog';
import { Price } from './price';
import type { Currency } from '../state/catalog-state';
import { useTheme } from '../theme/theme-provider';
import { AppText } from '../theme/typography';
import { Surface, SectionHeading, StoreLayout, Toolbar, StickyActionBar } from './store-layout';
import { EmptyState } from './storefront';
import { CartItemCard } from './cart-item-card';
import { Icon } from './icons';
import type { Offer } from '@overback/types';
import { Button, Notice } from './ui';
import { useToast, ConfirmDialog, BottomSheet } from './overlays';
import {
  loadQuantityLimits,
  verifySavedOptions,
  shoppingContext,
  quantityContractEnabled,
} from '../lib/shopping-stock';
import { CartVariantSheet } from './cart-variant-sheet';
import { getAuthClient } from '../lib/auth-client';
import { useRouter, useFocusEffect } from 'expo-router';
import { AmountRow } from './commerce-primitives';
import { Skeleton } from './design-primitives';
function cartCountLabel(count: number) {
  if (count === 1) return 'قطعة واحدة في السلة';
  if (count === 2) return 'قطعتان في السلة';
  const remainder = count % 100;
  return count + (remainder >= 3 && remainder <= 10 ? ' قطع في السلة' : ' قطعة في السلة');
}
export function CartView({
  client,
  regionId,
  currency,
  regionName,
  chooseRegion,
  chooseCurrency,
  continueShopping,
  signIn,
  signedIn,
  onOpenProduct,
  header,
  overlays,
}: {
  header?: ReactNode;
  overlays?: ReactNode;
  client: SupabaseClient | null;
  regionId: string | null;
  currency: Currency;
  regionName?: string;
  chooseRegion: () => void;
  chooseCurrency: () => void;
  continueShopping: () => void;
  signIn: () => void;
  signedIn: boolean;
  onOpenProduct?: (offer: Offer) => void;
}) {
  const router = useRouter(),
    [removed, setRemoved] = useState<CartLine[]>([]),
    [clearOpen, setClearOpen] = useState(false);
  const toast = useToast();
  const { colors } = useTheme(),
    { width } = useWindowDimensions();
  const userId = useAuthStore((s) => s.session?.user.id);
  const shopping = useShopping(),
    lines = shopping.data.cart,
    hydrated = shopping.status !== 'loading';
  const qc = useQueryClient(),
    lock = useRef(false),
    [busy, setBusy] = useState(false),
    [menu, setMenu] = useState(false),
    [itemMenu, setItemMenu] = useState<string | null>(null),
    [selecting, setSelecting] = useState(false),
    [selected, setSelected] = useState<string[]>([]),
    [confirmRows, setConfirmRows] = useState<CartLine[] | null>(null),
    [edit, setEdit] = useState<{ offer: Offer; line: CartLine } | null>(null),
    [moved, setMoved] = useState<CartMoveReceipt | null>(null),
    [priceChanges, setPriceChanges] = useState<Record<string, { before: string; after: string }>>({}),
    [refreshing, setRefreshing] = useState(false);
  const priceSnapshot = useRef<{ context: string; prices: Map<string, string> } | null>(null);
  const priceChanged = Object.keys(priceChanges).length > 0;
  const fail = () =>
    toast({
      message: 'لم يتم تأكيد تعديل السلة. راجع حالة المزامنة وأعد المحاولة.',
      tone: 'warning',
      placement: 'top',
    });
  const run = async (fn: () => Promise<void>) => {
    if (lock.current || !shopping.canWrite) return;
    lock.current = true;
    setBusy(true);
    try {
      await fn();
    } catch (error) {
      if (!(error instanceof ShoppingConflictError)) fail();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const hold = useQuery({
    queryKey: orderKeys.hold(userId ?? ''),
    enabled: !!userId,
    queryFn: ({ signal }) => loadActiveCheckout(getAuthClient(), signal, liveCouponEnabled ? userId : undefined),
    staleTime: 0,
    gcTime: 0,
  });
  const navigationLock = useRef(false);
  const resume = () => {
    if (navigationLock.current) return;
    navigationLock.current = true;
    router.push('/checkout');
  };
  useFocusEffect(
    useCallback(() => {
      navigationLock.current = false;
    }, []),
  );
  const resumePanel =
    userId && hold.data ? (
      <Surface>
        <SectionHeading title="أكمل عملية الشراء" />
        <Notice>لديك حجز شراء قائم. تابع الدفع أو ألغ الحجز من صفحة إتمام الطلب قبل إنشاء طلب جديد.</Notice>
        <Button label="متابعة الدفع" onPress={resume} />
      </Surface>
    ) : userId && hold.isError ? (
      <Surface>
        <Notice>تعذر التحقق من عملية الشراء السابقة.</Notice>
        <Button label="إعادة المحاولة" variant="secondary" onPress={() => void hold.refetch()} />
      </Surface>
    ) : null;
  const ids = lines.map((l) => l.variantId).sort();
  const menuLine = lines.find((l) => l.variantId === itemMenu);
  const quote = useQuery({
    queryKey: catalogKeys.cart(regionId, currency, ids),
    enabled: hydrated && !!regionId && !!ids.length,
    staleTime: 0,
    queryFn: ({ signal }) => {
      if (!client) throw Error('configuration');
      return loadCartOffers(client, regionId!, currency, ids, signal);
    },
  });
  const current = !regionId
    ? null
    : quote.data
      ? { offers: quote.data, error: quote.isError }
      : quote.isPending && !quote.isError
        ? null
        : { offers: [], error: quote.isError };
  const label = (value: string) => (
    <AppText style={{ color: colors.muted, textAlign: 'right', lineHeight: 22 }}>{value}</AppText>
  );
  const totals = cartTotals(lines, current && !current.error ? current.offers : [], currency);
  const stock = useQuery({
    queryKey: ['catalog', 'cart-stock', regionId, currency, ids, quote.dataUpdatedAt],
    enabled: quantityContractEnabled && !!client && !!regionId && !!quote.data && ids.length > 0,
    queryFn: ({ signal }) => loadQuantityLimits(client!, quote.data!, regionId!, currency, signal),
    staleTime: 0,
  });
  const limitFor = (offer: Offer | undefined) =>
    offer?.in_stock === true
      ? quantityContractEnabled
        ? (stock.data?.[offer.variant_id] ?? 0)
        : MAX_QUANTITY
      : 0;
  const overStock =
    quantityContractEnabled &&
    stock.isSuccess &&
    totals.rows.some(({ line, offer }) => line.quantity > limitFor(offer));
  const stockReady =
    !quantityContractEnabled ||
    (stock.isSuccess && !stock.isFetching && stock.fetchStatus !== 'paused' && !overStock);
  const disabled = busy || !shopping.canWrite;
  const canContinue =
    !disabled &&
    !!regionId &&
    totals.complete &&
    quote.isSuccess &&
    !quote.isFetching &&
    quote.fetchStatus !== 'paused' &&
    stockReady &&
    !priceChanged;
  const chosen = lines.filter((l) => selected.includes(l.variantId));
  useEffect(() => {
    setEdit(null);
    setPriceChanges({});
    priceSnapshot.current = null;
  }, [regionId, currency]);
  useEffect(() => {
    if (!quote.isSuccess || !regionId) return;
    const context = regionId + ':' + currency,
      prices = new Map(quote.data.map((o) => [o.variant_id, o.display_price]));
    const before = priceSnapshot.current;
    if (before?.context === context)
      setPriceChanges((old) => {
        const next: typeof old = {};
        for (const [id, after] of prices) {
          const previous = old[id]?.before ?? before.prices.get(id);
          if (previous !== undefined && previous !== after) next[id] = { before: previous, after };
        }
        return next;
      });
    priceSnapshot.current = { context, prices };
  }, [quote.data, quote.isSuccess, regionId, currency]);
  const setQuantity = (line: CartLine, n: number, offer?: Offer) =>
    run(async () => {
      if (n < line.quantity) {
        await shopping.setCheckedQuantity(line.variantId, line.quantity, n, MAX_QUANTITY);
        return;
      }
      if (!offer || !regionId || !client) return;
      const context = shoppingContext(regionId, currency),
        fresh = await qc.fetchQuery({
          queryKey: ['catalog', 'verify-cart-option', regionId, currency, line.variantId],
          queryFn: ({ signal }) => verifySavedOptions(client, regionId, currency, [line.variantId], signal),
          staleTime: 0,
          networkMode: 'always',
        });
      const current = fresh.offers.find((o) => o.variant_id === line.variantId);
      if (!context()) throw Error('context changed');
      if (
        !current?.in_stock ||
        current.display_price !== offer.display_price ||
        n > (fresh.limits[line.variantId] ?? 0)
      ) {
        toast({ message: 'تغيّر السعر أو الكمية المتاحة. راجع السلة.', tone: 'warning', placement: 'top' });
        await quote.refetch();
        return;
      }
      await shopping.setCheckedQuantity(line.variantId, line.quantity, n, fresh.limits[line.variantId] ?? 0);
    });
  const undo = () =>
    run(async () => {
      if (!removed.length) return;
      if (moved) await shopping.undoCartMove(moved);
      else await shopping.restoreMissing(removed);
      setRemoved([]);
      setMoved(null);
    });
  const remove = (line: CartLine) =>
    run(async () => {
      await shopping.removeCartLines([line]);
      setRemoved([{ ...line }]);
      setMoved(null);
    });
  const removeSelected = () =>
    run(async () => {
      if (!confirmRows?.length) return;
      await shopping.removeCartLines(confirmRows);
      setRemoved(confirmRows);
      setMoved(null);
      setSelected([]);
      setSelecting(false);
      setConfirmRows(null);
    });
  const move = (line: CartLine) =>
    run(async () => {
      const actor = previewActor(),
        offer = quote.data?.find((o) => o.variant_id === line.variantId);
      const receipt = await shopping.moveCartToFavorite(line);
      if (offer) void rememberSavedPreviews(actor, [previewOf(offer)]);
      setRemoved([{ ...line }]);
      setMoved(receipt);
      toast({ message: 'تم النقل إلى المفضلة', tone: 'success', placement: 'top' });
    });
  const clear = () =>
    run(async () => {
      await shopping.removeCartLines(lines);
      setRemoved(lines.map((l) => ({ ...l })));
      setMoved(null);
      setClearOpen(false);
      setSelected([]);
      setSelecting(false);
    });
  const undoPanel =
    removed.length > 0 ? (
      <View
        className="flex-row-reverse items-center gap-2 rounded-xl px-3 py-1"
        style={{ backgroundColor: colors.infoSurface }}
      >
        <AppText
          style={{ flex: 1, color: colors.info, fontSize: 13, textAlign: 'right' }}
          accessibilityLiveRegion="polite"
        >
          {moved
            ? 'نُقل المنتج إلى المفضلة؛ يمكنك إعادته للسلة'
            : removed.length === 1
              ? 'تمت إزالة المنتج'
              : 'تمت إزالة المنتجات'}
        </AppText>
        <Button
          label="تراجع"
          variant="ghost"
          size="compact"
          disabled={disabled}
          onPress={() => void undo()}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="إخفاء التراجع"
          onPress={() => setRemoved([])}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="close" size={18} color={colors.info} />
        </Pressable>
      </View>
    ) : null;
  const refreshCart = async () => {
    if (refreshing || busy) return;
    setRefreshing(true);
    try {
      await Promise.all([
        shopping.refresh(),
        regionId && ids.length ? quote.refetch({throwOnError:true}) : Promise.resolve(),
        userId ? hold.refetch({throwOnError:true}) : Promise.resolve(),
      ]);
    } catch {
      toast({ message: 'تعذر تحديث السلة.', tone: 'warning', placement: 'top' });
    } finally {
      setRefreshing(false);
    }
  };
  // Make a blocked checkout actionable even if the affected item is above the viewport.
  const cartReason = !regionId || busy || quote.isFetching || hold.isError
    ? null
    : quote.fetchStatus === 'paused' || hold.fetchStatus === 'paused' || stock.fetchStatus === 'paused'
      ? 'تحقق من الاتصال لتحديث السلة.'
      : priceChanged
        ? 'اعتمد الأسعار الجديدة للمتابعة.'
        : quote.isError
          ? 'أعد تحميل الأسعار للمتابعة.'
          : quote.isSuccess && !totals.complete
            ? 'عدّل المنتجات غير المتاحة أو أزلها.'
            : quantityContractEnabled && stock.isError
              ? 'أعد التحقق من الكميات.'
              : overStock
                ? 'خفّض الكمية إلى المتاح للمتابعة.'
                : null;
  const pendingHold = !!userId && (hold.isPending || hold.isFetching || hold.isError || !!hold.data);
  const footer =
    hydrated && lines.length > 0 && !hold.data ? (
      <StickyActionBar testID="cart-checkout-footer">
        <View className="gap-1">
          <View className="flex-row-reverse items-center justify-between gap-2">
            <AppText style={{ fontSize: 12, color: colors.muted, textAlign: 'right' }}>
              المجموع قبل التوصيل
            </AppText>
            <Price size={21} label={totals.complete ? formatCatalogPrice(totals.display, currency) : '—'} />
          </View>
          {cartReason && <AppText accessibilityLiveRegion="polite" className="text-right text-xs" style={{color: colors.muted}}>{cartReason}</AppText>}
          <Button
            icon="bag"
            label={
              !regionId
                ? 'اختيار المنطقة'
                : pendingHold
                  ? hold.isError
                    ? 'تعذر التحقق من الحجز'
                    : 'جارٍ التحقق من الحجز'
                  : 'إتمام الطلب'
            }
            busy={busy || quote.isFetching || (quantityContractEnabled && stock.isFetching)}
            disabled={!!regionId && (!canContinue || pendingHold)}
            onPress={() => (!regionId ? chooseRegion() : signedIn ? resume() : signIn())}
          />
        </View>
      </StickyActionBar>
    ) : undefined;
  return (
    <StoreLayout
      header={header}
      footer={footer}
      tabbed
      onRefresh={() => void refreshCart()}
      refreshing={refreshing}
    >
      <ShoppingStatusPanel allowGuestImport />
      {!hydrated ? (
        <ActivityIndicator color={colors.link} />
      ) : (
        <>
          {undoPanel}
          {resumePanel}
          {!lines.length ? (
            shopping.status === 'ready' ? (
              <EmptyState
                title="سلتك فارغة"
                description="أضف المنتجات التي ترغب في شرائها."
                icon="cart"
                action={{ label: 'متابعة التسوق', onPress: continueShopping }}
              />
            ) : null
          ) : (
            <>
              <Toolbar>
                <AppText
                  accessibilityRole="header"
                  style={{ fontSize: 15, fontWeight: '700', color: colors.text, textAlign: 'right' }}
                >
                  {cartCountLabel(lines.reduce((n, l) => n + l.quantity, 0))}
                </AppText>
                <View className="flex-1" />
                {(lines.length > 1 || selecting) && (
                  <Button
                    icon={selecting ? 'close' : 'check'}
                    label={selecting ? 'إلغاء التحديد' : 'تحديد'}
                    variant="ghost"
                    size="small"
                    onPress={() => {
                      setSelecting((v) => !v);
                      setSelected([]);
                    }}
                  />
                )}
                <Button
                  icon="menu"
                  label="إجراءات"
                  variant="ghost"
                  size="small"
                  onPress={() => setMenu(true)}
                />
              </Toolbar>
              {selecting && (
                <Toolbar>
                  <AppText className="text-right text-sm" style={{ color: colors.text }}>
                    {chosen.length + ' محدد'}
                  </AppText>
                  <View className="flex-1" />
                  <Button
                    icon="check"
                    label="تحديد الكل"
                    variant="ghost"
                    size="small"
                    onPress={() => setSelected(ids)}
                  />
                  <Button
                    icon="trash"
                    label="حذف المحدد"
                    variant="danger"
                    size="small"
                    disabled={disabled || !chosen.length}
                    onPress={() => setConfirmRows(chosen)}
                  />
                </Toolbar>
              )}
              {priceChanged && (
                <Surface>
                  <Notice tone="warning">تغير سعر بعض المنتجات. راجع المجموع الجديد قبل المتابعة.</Notice>
                  <Button label="اعتماد الأسعار المحدثة" onPress={() => setPriceChanges({})} />
                </Surface>
              )}
              {quantityContractEnabled && stock.isError && (
                <Surface>
                  <Notice tone="warning">تعذر التحقق من الكميات.</Notice>
                  <Button label="إعادة التحقق" onPress={() => void stock.refetch()} />
                </Surface>
              )}
              {!regionId ? (
                <Surface>
                  <Notice>منتجاتك محفوظة. اختر منطقة التسوق لحساب الأسعار والتوصيل قبل إتمام الطلب.</Notice>
                </Surface>
              ) : !current ? (
                <Skeleton style={{ height: 60 }} />
              ) : current.error ? (
                <EmptyState
                  title="تعذر تحديث الأسعار"
                  description="لا يمكن تأكيد الأسعار حالياً."
                  action={{ label: 'إعادة المحاولة', onPress: () => void quote.refetch() }}
                />
              ) : null}
              {quote.isFetching && current && <Notice>جارٍ تحديث الأسعار والتوفر…</Notice>}
              <View
                style={{
                  flexDirection: width >= 850 ? 'row-reverse' : 'column',
                  alignItems: 'flex-start',
                  gap: 16,
                }}
              >
                <View
                  className="gap-2 min-w-0"
                  style={{ width: width >= 850 ? undefined : '100%', flex: width >= 850 ? 1 : undefined }}
                >
                  {totals.rows.map(({ line, offer, subtotal }) => (
                    <CartItemCard
                      key={line.variantId}
                      line={line}
                      offer={offer}
                      subtotal={subtotal}
                      currency={currency}
                      limit={limitFor(offer)}
                      stockChecked={quantityContractEnabled && stock.isSuccess}
                      quoted={!!regionId && !!current && !current.error}
                      disabled={disabled}
                      selecting={selecting}
                      selected={selected.includes(line.variantId)}
                      priceChange={priceChanges[line.variantId]}
                      onOpenProduct={onOpenProduct}
                      onEdit={client ? (option) => setEdit({ line, offer: option }) : undefined}
                      onMenu={() => setItemMenu(line.variantId)}
                      onToggle={() =>
                        setSelected((old) =>
                          old.includes(line.variantId)
                            ? old.filter((id) => id !== line.variantId)
                            : [...old, line.variantId],
                        )
                      }
                      onQuantity={(n) => {
                        if (!disabled && !selecting) void setQuantity(line, n, offer);
                      }}
                    />
                  ))}
                </View>
                <View className="gap-2 min-w-0" style={{ width: width >= 850 ? 340 : '100%' }}>
                  <Surface>
                    <SectionHeading title="ملخص الطلب" />
                    {regionId && regionName && <AmountRow label="منطقة التسعير" value={regionName} />}
                    <AmountRow label="عدد القطع" value={String(lines.reduce((n, l) => n + l.quantity, 0))} />
                    <AmountRow label="التوصيل" value="يُحسب حسب العنوان" />
                    {!regionId
                      ? label('اختر المنطقة لحساب إجمالي السلة.')
                      : quote.isSuccess && !totals.complete
                        ? label('حدّث الأسعار وتحقق من توفر المنتجات.')
                        : null}
                    {!!regionId && quote.isSuccess && !totals.complete && (
                      <Button
                        label="تحديث الأسعار"
                        variant="outline"
                        disabled={quote.isFetching}
                        onPress={() => void quote.refetch()}
                      />
                    )}
                  </Surface>
                </View>
              </View>
            </>
          )}
        </>
      )}
      <BottomSheet open={!!menuLine} title="إجراءات المنتج" onClose={() => setItemMenu(null)}>
        {menuLine && (
          <>
            <Button
              icon="heart"
              label="نقل إلى المفضلة"
              variant="outline"
              disabled={disabled}
              onPress={() => {
                setItemMenu(null);
                void move(menuLine);
              }}
            />
            <Button
              icon="trash"
              label="إزالة المنتج"
              variant="danger"
              disabled={disabled}
              onPress={() => {
                setItemMenu(null);
                void remove(menuLine);
              }}
            />
          </>
        )}
      </BottomSheet>
      <BottomSheet open={menu} title="إجراءات السلة" onClose={() => setMenu(false)}>
        <Button
          icon="pin"
          label="تغيير المنطقة"
          variant="ghost"
          onPress={() => {
            setMenu(false);
            chooseRegion();
          }}
        />
        <Button
          icon="wallet"
          label="تغيير العملة"
          variant="ghost"
          onPress={() => {
            setMenu(false);
            chooseCurrency();
          }}
        />
        <Button
          label="تحديث الأسعار والتوفر"
          variant="ghost"
          onPress={() => {
            setMenu(false);
            void refreshCart();
          }}
        />
        <Button
          label="إفراغ السلة"
          variant="danger"
          disabled={disabled}
          onPress={() => {
            setMenu(false);
            setClearOpen(true);
          }}
        />
      </BottomSheet>
      <ConfirmDialog
        open={confirmRows !== null}
        title="حذف المحدد"
        message="ستزال العناصر المحددة من السلة فقط."
        danger
        confirmLabel="حذف"
        busy={busy}
        onClose={() => setConfirmRows(null)}
        onConfirm={() => void removeSelected()}
      />
      {edit && client && (
        <CartVariantSheet
          key={edit.line.variantId + ':' + regionId + ':' + currency}
          client={client}
          offer={edit.offer}
          line={edit.line}
          onClose={() => setEdit(null)}
        />
      )}
      <ConfirmDialog
        open={clearOpen}
        title="إفراغ السلة"
        message="ستزال جميع المنتجات من السلة. لن يؤدي هذا إلى إلغاء أي طلب أو حجز سابق."
        danger
        confirmLabel="إفراغ السلة"
        onClose={() => setClearOpen(false)}
        busy={busy || shopping.status === 'saving'}
        onConfirm={() => void clear()}
      />
      {overlays}
    </StoreLayout>
  );
}
