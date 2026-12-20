import { View, Pressable } from 'react-native';
import type { Currency, Offer, CartLine } from '@overback/types';
import { useTheme } from '../theme/theme-provider';
import { AppText } from '../theme/typography';
import { formatCatalogPrice } from '../lib/catalog';
import { Price } from './price';
import { QuantityStepper } from './design-primitives';
import { ProductImage } from './commerce-primitives';
import { Icon } from './icons';
import { Button, Notice } from './ui';

type Props = {
  line: CartLine;
  offer?: Offer;
  subtotal: string | null;
  currency: Currency;
  limit: number;
  stockChecked: boolean;
  quoted: boolean;
  disabled: boolean;
  selecting: boolean;
  selected: boolean;
  priceChange?: { before: string; after: string };
  onOpenProduct?: (offer: Offer) => void;
  onEdit?: (offer: Offer) => void;
  onToggle: () => void;
  onMenu: () => void;
  onQuantity: (value: number) => void;
};

export function CartItemCard({
  line,
  offer,
  subtotal,
  currency,
  limit,
  stockChecked,
  quoted,
  disabled,
  selecting,
  selected,
  priceChange,
  onOpenProduct,
  onEdit,
  onToggle,
  onMenu,
  onQuantity,
}: Props) {
  const { colors } = useTheme();
  return (
    <View
      testID="cart-item-card"
      className="rounded-xl p-2.5 gap-1"
      style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}
    >
      <View className="flex-row-reverse items-start gap-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={offer ? 'عرض ' + offer.product_name : 'منتج محفوظ'}
          disabled={!offer || !onOpenProduct}
          onPress={() => offer && onOpenProduct?.(offer)}
          className="w-[64px] h-[64px] rounded-xl overflow-hidden items-center justify-center"
          style={{ backgroundColor: colors.background }}
        >
          <ProductImage
            source={offer?.image_url ? { uri: offer.image_url } : undefined}
            label={offer?.product_name}
          />
        </Pressable>
        <View className="flex-1 min-w-0 gap-1">
          <AppText
            numberOfLines={2}
            style={{
              fontSize: 15,
              fontWeight: '700',
              color: colors.text,
              textAlign: 'right',
            }}
          >
            {offer?.product_name ?? (quoted ? 'منتج غير متاح في المنطقة' : 'منتج محفوظ في السلة')}
          </AppText>
          {offer && (
            <>
              <AppText style={{ fontSize: 12, color: colors.muted, textAlign: 'right' }}>
                {offer.variant_name}
              </AppText>
              {line.quantity > 1 && (
                <AppText style={{ fontSize: 12, color: colors.muted, textAlign: 'right' }}>
                  {formatCatalogPrice(offer.display_price, currency) + ' للقطعة'}
                </AppText>
              )}
              {offer.variant_count !== 1 && (
                <Button
                  icon="chevron-down"
                  label="تعديل الخيار"
                  variant="ghost"
                  size="small"
                  disabled={disabled || !onEdit || selecting}
                  onPress={() => onEdit?.(offer)}
                />
              )}
            </>
          )}
        </View>
        {selecting ? (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel={'تحديد ' + (offer?.product_name ?? 'المنتج')}
            accessibilityState={{ checked: selected }}
            className="size-11 items-center justify-center"
            onPress={onToggle}
          >
            <View
              className="size-5 rounded border items-center justify-center"
              style={{
                borderColor: colors.link,
                backgroundColor: selected ? colors.link : colors.surface,
              }}
            >
              {selected && <Icon name="check" size={14} color={colors.surface} />}
            </View>
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="إجراءات المنتج"
            disabled={disabled}
            onPress={onMenu}
            className="size-11 items-center justify-center"
          >
            <Icon name="menu" size={18} color={colors.link} />
          </Pressable>
        )}
      </View>
      <View className="flex-row-reverse items-center justify-between gap-2">
        <QuantityStepper
          compact
          value={line.quantity}
          max={Math.max(line.quantity, limit)}
          disabled={disabled || selecting}
          onChange={onQuantity}
        />
        <Price
          size={17}
          style={{ textAlign: 'left' }}
          label={subtotal !== null ? formatCatalogPrice(subtotal, currency) : '—'}
        />
      </View>
      {priceChange && (
        <View className="flex-row-reverse flex-wrap items-center gap-2">
          <Price size={12} previous label={formatCatalogPrice(priceChange.before, currency)} />
          <AppText className="text-sm" style={{ color: colors.link, fontWeight: '700' }}>
            {formatCatalogPrice(priceChange.after, currency) + ' للقطعة'}
          </AppText>
        </View>
      )}
      {quoted && (subtotal === null || (stockChecked && limit === 0)) && <Notice tone="warning">غير متاح للشراء حالياً</Notice>}
      {stockChecked && quoted && subtotal !== null && offer && limit > 0 && line.quantity > limit && (
        <Button
          label={'تعديل الكمية إلى المتاح (' + limit + ')'}
          variant="outline"
          size="compact"
          disabled={disabled || selecting}
          onPress={() => onQuantity(limit)}
        />
      )}
    </View>
  );
}
