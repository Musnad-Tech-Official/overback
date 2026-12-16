import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  loadCartOffers,
  loadNewArrivalOffers,
  loadHomeBestsellers,
  loadHomePriceReductions,
} from '@overback/api';
import type { Currency } from '@overback/types';
import type { createPublicClient } from './supabase';
import type { Offer } from './catalog';
import { hydrateRecentlyViewed, useRecentlyViewed } from '../state/recently-viewed';
import { useAuthStore } from '../state/app-state';
import { representativeOffers } from './discovery';
export function useHomeOffers(
  client: ReturnType<typeof createPublicClient> | null,
  visible: boolean,
  regionId: string | null,
  currency: Currency,
  currencyAvailable: boolean,
) {
  const enabled = visible && !!client && !!regionId && currencyAvailable;
  const actor = useAuthStore((s) => (s.ready ? (s.session?.user.id ?? 'guest') : null));
  const viewed = useRecentlyViewed();
  useEffect(() => {
    if (visible) void hydrateRecentlyViewed();
  }, [visible]);
  const recentIds =
    actor && viewed.hydrated && viewed.actor === actor ? viewed.items.map((i) => i.variantId) : [];
  const recent = useQuery({
    queryKey: ['catalog', 'recently-viewed', actor, regionId, currency, recentIds],
    enabled: enabled && recentIds.length > 0,
    queryFn: ({ signal }) => loadCartOffers(client!, regionId!, currency, recentIds, signal),
    staleTime: 30000,
  });
  const arrivals = useQuery({
    queryKey: ['catalog', 'new-arrivals', regionId, currency],
    enabled: enabled,
    queryFn: ({ signal }) => loadNewArrivalOffers(client!, regionId!, currency, signal),
    staleTime: 60000,
  });
  const homeSignalsEnabled = process.env.EXPO_PUBLIC_OVERBACK_HOME_SIGNALS_ENABLED === 'true';
  const managedSectionsV2 =
    process.env.EXPO_PUBLIC_OVERBACK_HOME_SECTIONS_ENABLED === 'true' &&
    process.env.EXPO_PUBLIC_OVERBACK_HOME_SECTIONS_V2_ENABLED === 'true';
  const bestsellers = useQuery({
    queryKey: ['catalog', 'bestsellers', regionId, currency],
    enabled: homeSignalsEnabled && enabled,
    queryFn: ({ signal }) => loadHomeBestsellers(client!, regionId!, currency, signal),
    staleTime: 300000,
  });
  const reductions = useQuery({
    queryKey: ['catalog', 'price-reductions', regionId],
    enabled: homeSignalsEnabled && enabled && currency === 'YER',
    queryFn: ({ signal }) => loadHomePriceReductions(client!, regionId!, signal),
    staleTime: 30000,
  });
  const previousPrice = (o: Offer) =>
    currency === 'YER' && reductions.isSuccess && !reductions.isError
      ? reductions.data.find(
          (row) =>
            row.offer.variant_id === o.variant_id &&
            row.offer.region_id === o.region_id &&
            row.offer.display_price === o.display_price,
        )?.previousYER
      : undefined;
  const discountedOffers =
    currency === 'YER' && !reductions.isError
      ? representativeOffers(reductions.data?.map((row) => row.offer) ?? []).slice(0, 6)
      : [];
  const recentOffers = recentIds.flatMap((id) => {
    const item = recent.data?.find((o) => o.variant_id === id);
    return item ? [item] : [];
  });

  return {
    managedSectionsV2,
    homeSignalsEnabled,
    arrivals,
    bestsellers,
    discountedOffers,
    recentOffers,
    previousPrice,
    clearRecent: () => {
      if (actor) viewed.clear(actor);
    },
  };
}
