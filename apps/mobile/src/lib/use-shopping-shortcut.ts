import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { loadProductDetail, productDetailKeys, loadVariantPresentation } from '@overback/api';
import type { createPublicClient } from './supabase';
import { MAX_LINES, MAX_QUANTITY } from './cart';
import type { Offer } from './catalog';
import { useCatalogState } from '../state/catalog-state';
import { useAuthStore } from '../state/app-state';
import { useShopping } from '../components/shopping-provider';
import { useToast } from '../components/overlays';

export function useShoppingShortcut(
  client: ReturnType<typeof createPublicClient> | null,
  automaticFeed: boolean,
  attributesEnabled: boolean,
  openProduct: (offer: Offer) => void,
) {
  const shopping = useShopping(),
    toast = useToast(),
    queryClient = useQueryClient();
  const actor = useAuthStore((s) => s.session?.user.id);
  const regionId = useCatalogState((s) => s.regionId),
    currency = useCatalogState((s) => s.currency);
  const quickLock = useRef(false);
  const [quickOffer, setQuickOffer] = useState<Offer | null>(null);
  const [quickPending, setQuickPending] = useState<string | null>(null);
  useEffect(() => setQuickOffer(null), [actor, regionId, currency]);
  async function quickShop(o: Offer) {
    if (!automaticFeed || !client) {
      openProduct(o);
      return;
    }
    if (quickLock.current || !shopping.canWrite) {
      if (!shopping.canWrite) toast({ message: 'تحقق من مزامنة السلة أولاً.', tone: 'warning' });
      return;
    }
    const identity = actor,
      context = () => {
        const current = useCatalogState.getState();
        return (
          useAuthStore.getState().session?.user.id === identity &&
          current.regionId === o.region_id &&
          current.currency === o.currency_code
        );
      };
    if (!context()) return;
    quickLock.current = true;
    setQuickPending(o.product_id);
    try {
      const detail = await queryClient.fetchQuery({
        queryKey: productDetailKeys.detail(o.product_id, o.region_id, o.currency_code),
        queryFn: ({ signal }) =>
          loadProductDetail(client, o.product_id, o.region_id, o.currency_code, signal, attributesEnabled),
        staleTime: 0,
      });
      if (!context()) return;
      const selected = detail.variants.length === 1 ? detail.variants[0] : undefined;
      // A direct add is permitted only when the current sole variant still matches the card price and stock.
      if (
        selected &&
        selected.variant_id === o.variant_id &&
        selected.in_stock === true &&
        selected.display_price === o.display_price
      ) {
        const existing = shopping.data.cart.find((l) => l.variantId === selected.variant_id)?.quantity ?? 0;
        if (existing >= MAX_QUANTITY || (!existing && shopping.data.cart.length >= MAX_LINES)) {
          toast({ message: 'بلغت الحد المسموح للسلة.', tone: 'warning' });
          return;
        }
        if (process.env.EXPO_PUBLIC_OVERBACK_VARIANT_PRESENTATION_ENABLED === 'true') {
          const current = await queryClient.fetchQuery({
            queryKey: ['catalog', 'variant-presentation', o.product_id, o.region_id, o.currency_code],
            queryFn: ({ signal }) =>
              loadVariantPresentation(client, o.product_id, o.region_id, o.currency_code, signal),
            staleTime: 0,
          });
          if (!context()) return;
          if ((current.find((v) => v.id === selected.variant_id)?.max_quantity ?? 0) <= existing) {
            toast({ message: 'لا توجد كمية إضافية متاحة.', tone: 'warning' });
            return;
          }
        }
        await shopping.addQuantity(selected.variant_id, 1, existing);
        if (context()) toast({ message: 'أضيف المنتج إلى السلة', tone: 'success', placement: 'top' });
      } else setQuickOffer(o);
    } catch {
      if (context())
        toast({ message: 'تعذر تأكيد الإضافة. راجع السعر والسلة ثم أعد المحاولة.', tone: 'warning' });
    } finally {
      quickLock.current = false;
      setQuickPending(null);
    }
  }

  return { quickOffer, quickPending, quickShop, closeQuickShop: () => setQuickOffer(null) };
}
