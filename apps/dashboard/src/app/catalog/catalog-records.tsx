import Link from '../../components/ui/pending-link';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { CatalogRecordMenu } from '../../components/catalog-record-menu';
import { Disclosure, DisclosureTrigger, DisclosureContent } from '../../components/ui/disclosure';
import { ImageOff, Tag } from 'lucide-react';
import { ResponsiveRecords } from '../../components/responsive-records';
import { Badge } from '../../components/ui/badge';
import { sectionLabels } from '../../lib/catalog-admin';
import { catalogBlocker, groupVariantPrices, rowText, optionText, productName, rowKey, rowLabel } from './catalog-row';
import { type CatalogModel } from './load-catalog';
import { catalogActions } from './catalog-actions';

export function CatalogRecords({ model }: { model: CatalogModel }) {
  const {
    section,
    lifecycleEnabled,
    categoryManagement,
    rows,
    regionRows,
    categoryRows,
    productRows,
    variantRows,
    usage,
    summariesEnabled,
    summaries,
    summaryPrice,
    summaryStock,
    recordHref,
  } = model;
  const actionsFor = catalogActions(model);
  return (
    <>
      {section === 'prices' ? (
        <div className="ob-price-groups">
          <p className="text-xs text-muted-foreground">تجميع أسعار الخيارات في الصفحة الحالية.</p>
          {groupVariantPrices(rows, variantRows).map(({ id, variant, group }) => {
            return (
              <Card key={id} className="ob-price-group">
                <Disclosure>
                  <DisclosureTrigger>
                    <span className="ob-price-icon">
                      <Tag size={18} />
                    </span>
                    <span className="min-w-0 flex-1 grid gap-1">
                      <strong>{productName(variant) || 'منتج غير متاح'}</strong>
                      <span className="text-xs text-muted-foreground">
                        {optionText(variant ?? {}) || id.slice(0, 8)} · {group.length} منطقة
                      </span>
                    </span>
                  </DisclosureTrigger>
                  <DisclosureContent>
                    {group.map((r) => (
                      <div className="ob-price-row" key={rowKey(r, section)}>
                        <span className="min-w-0 flex-1">
                          {rowText(
                            regionRows.find((v) => v.id === r.region_id),
                            'name_ar',
                          ) || 'منطقة غير متاحة'}
                        </span>
                        <bdi className="font-bold">{rowText(r, 'price_yer')} ر.ي</bdi>
                        <Badge tone={r.active ? 'success' : 'neutral'}>{r.active ? 'نشط' : 'غير نشط'}</Badge>
                        <CatalogRecordMenu
                          label={'إجراءات ' + rowLabel(r, section, regionRows, variantRows)}
                          actions={actionsFor(r)}
                        />
                      </div>
                    ))}
                    {variant && process.env.OVERBACK_PRODUCT_LIFECYCLE_ENABLED === 'true' && (
                      <Button asChild variant="ghost" size="sm">
                        <Link href={'/catalog/products/' + rowText(variant, 'product_id') + '#options'}>
                          تعديل أسعار المناطق
                        </Link>
                      </Button>
                    )}
                  </DisclosureContent>
                </Disclosure>
              </Card>
            );
          })}
        </div>
      ) : (
        rows.length > 0 && (
          <ResponsiveRecords
            label={sectionLabels[section]}
            titleLabel="الاسم / المرجع"
            columns={[
              section === 'products'
                ? 'التصنيف'
                : section === 'variants'
                  ? 'SKU'
                  : section === 'delivery'
                    ? 'رسوم التوصيل'
                    : 'التفاصيل',
              ...(categoryManagement ? ['المنتجات'] : []),
              ...(summariesEnabled ? ['السعر', 'المتاح بالمخزون', 'الخيارات'] : []),
              'الحالة',
            ]}
            rows={rows.map((r) => {
              const active = section === 'currencies' ? r.enabled : r.active;
              const blocker = summariesEnabled && !r.archived_at
                ? catalogBlocker(summaries.get(rowText(r, 'id'))) : null;
              const detail =
                section === 'rates'
                  ? rowText(r, 'yer_per_unit') + ' ر.ي'
                  : section === 'delivery'
                    ? Number(r.fee_yer) === 0
                      ? 'مجاني'
                      : rowText(r, 'fee_yer') + ' ر.ي'
                    : section === 'variants'
                      ? rowText(r, 'sku')
                      : section === 'products'
                        ? rowText(
                            categoryRows.find((c) => c.id === r.category_id),
                            'name_ar',
                          )
                        : section === 'categories'
                          ? rowText(r, 'sort_order')
                          : rowText(r, 'code');
              return {
                id: rowKey(r, section),
                title: rowLabel(r, section, regionRows, variantRows),
                subtitle:
                  section === 'variants'
                    ? rowText(
                        productRows.find((p) => p.id === r.product_id),
                        'name_ar',
                      )
                    : section === 'delivery'
                      ? rowText(
                          regionRows.find((p) => p.id === r.region_id),
                          'name_ar',
                        ) || 'منطقة تسعير غير متاحة'
                      : undefined,
                media:
                  section === 'products' || section === 'categories' ? (
                    rowText(r, 'image_url').startsWith('https://') ? (
                      <img
                        src={rowText(r, 'image_url')}
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="size-full object-contain"
                      />
                    ) : (
                      <ImageOff aria-hidden="true" size={19} />
                    )
                  ) : undefined,
                fields: [
                  {
                    label:
                      section === 'products'
                        ? 'التصنيف'
                        : section === 'variants'
                          ? 'SKU'
                          : section === 'delivery'
                            ? 'رسوم التوصيل'
                            : 'التفاصيل',
                    value: detail || '—',
                  },
                  ...(categoryManagement ? [{ label: 'المنتجات', value: usage(r) }] : []),
                  ...(summariesEnabled
                    ? [
                        { label: 'السعر', value: <bdi>{summaryPrice(r)}</bdi> },
                        { label: 'المتاح بالمخزون', value: summaryStock(r) },
                        {
                          label: 'الخيارات',
                          value: rowText(summaries.get(rowText(r, 'id')), 'option_count') || '—',
                        },
                      ]
                    : []),
                  {
                    label: 'الحالة',
                    value: (
                      <Badge tone={active ? 'success' : 'neutral'}>
                        {section === 'rates'
                          ? 'مسجل'
                          : lifecycleEnabled
                            ? r.archived_at
                              ? 'مؤرشف'
                              : active
                                ? 'منشور'
                                : 'غير منشور'
                            : active
                              ? 'نشط'
                              : 'غير نشط'}
                      </Badge>
                    ),
                  },
                ],
                detailHref: recordHref(r),
                detailLabel: section === 'products' && lifecycleEnabled ? 'إدارة المنتج' : 'عرض / تعديل',
                footerActions:
                  blocker ? (
                    <Button asChild size="sm" variant="outline">
                      <Link href={recordHref(r) + '#options'}>{blocker}</Link>
                    </Button>
                  ) : section === 'regions' ? (
                    <Button asChild size="sm" variant="outline">
                      <Link href={'/catalog?section=delivery&region=' + encodeURIComponent(rowText(r, 'id'))}>
                        مناطق التوصيل
                      </Link>
                    </Button>
                  ) : undefined,
                actions: (
                  <CatalogRecordMenu
                    label={'إجراءات ' + rowLabel(r, section, regionRows, variantRows)}
                    actions={actionsFor(r)}
                  />
                ),
              };
            })}
          />
        )
      )}
    </>
  );
}
