import Form from 'next/form';
import Link from '../../components/ui/pending-link';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { CatalogFilter } from '../../components/catalog-filter';
import { CatalogPageHeader } from '../../components/catalog-page-header';
import { CatalogRecordMenu } from '../../components/catalog-record-menu';
import { AddCategoryButton } from '../../components/quick-category-editor';
import { CatalogSearch } from '../../components/catalog-search';
import { CatalogFieldSelect } from '../../components/catalog-field-select';
import { Plus } from 'lucide-react';
import { PagePagination } from '../../components/page-pagination';
import { EmptyState } from '../../components/ui/empty-state';
import { ProductBatch } from './product-batch';
import { CategoryOrder } from './category-order';
import { Notice } from '../../components/ui/notice';
import { sectionLabels, validId } from '../../lib/catalog-admin';
import { rowText } from './catalog-row';
import { type CatalogModel } from './load-catalog';
import { CatalogRecords } from './catalog-records';

export function CatalogListing({ model }: { model: CatalogModel }) {
  const {
    regionRows,
    categoryRows,
    section,
    edit,
    page,
    lifecycleEnabled,
    archived,
    categoryManagement,
    workspace,
    variantFilter,
    create,
    term,
    stateFilter,
    categoryFilter,
    sortName,
    productFilter,
    filterCount,
    codeSearch,
    regionFilter,
    list,
    categorySummary,
    metrics,
    rows,
    productRows,
    counts,
    total,
    summaryResult,
    listHref,
    searchable,
    pageHref,
    statusHref,
  } = model;

  return (
    <>
      <section className="grid min-w-0 gap-3" aria-label="سجلات الكتالوج">
        <CatalogPageHeader
          title={
            section === 'variants' && productFilter
              ? 'خيارات ' + (productRows.find((p) => p.id === productFilter)?.name_ar ?? 'المنتج')
              : archived
                ? 'أرشيف المنتجات'
                : sectionLabels[section]
          }
          description={rows.length + ' سجل في الصفحة'}
        >
          {section === 'categories' ? (
            <AddCategoryButton comparisonEnabled={process.env.OVERBACK_COMPARISON_ENABLED === 'true'} />
          ) : (
            section !== 'currencies' &&
            !archived && (
              <Button asChild size="sm">
                <Link href={pageHref(page) + '&new=1'} warm>
                  <Plus size={16} />
                  {section === 'products'
                    ? 'إضافة منتج'
                    : section === 'variants'
                      ? 'إضافة خيار'
                      : 'إضافة جديد'}
                </Link>
              </Button>
            )
          )}
          <CatalogRecordMenu
            label="أدوات الكتالوج"
            actions={[
              ...((section === 'products' || section === 'variants') &&
              process.env.OVERBACK_CATALOG_TRANSFER_ENABLED === 'true'
                ? [{ label: 'استيراد وتصدير', href: '/catalog/transfer', icon: 'transfer' as const }]
                : []),
              ...(section === 'prices' && process.env.OVERBACK_BULK_PRICES_ENABLED === 'true'
                ? [{ label: 'تعديل الأسعار بالجملة', href: '/catalog/bulk-prices', icon: 'price' as const }]
                : []),
              { label: 'إعدادات التسعير والتوصيل', href: '/catalog?section=regions', icon: 'settings' },
            ]}
          />
        </CatalogPageHeader>
        {categoryManagement && categorySummary?.error && (
          <Notice error>تعذر تحميل ارتباطات التصنيفات. الحذف غير متاح حتى إعادة المحاولة.</Notice>
        )}
        {categoryManagement &&
          !create &&
          !edit &&
          page === 0 &&
          !term &&
          !stateFilter &&
          !sortName &&
          rows.length > 1 &&
          (list.data?.length ?? 0) <= 50 && (
            <CategoryOrder
              key={JSON.stringify(rows.map((r) => [r.id, r.sort_order, r.name_ar, r.active]))}
              categories={rows.map((r) => ({
                id: rowText(r, 'id'),
                name: rowText(r, 'name_ar'),
                active: r.active === true,
              }))}
            />
          )}{' '}
        {(searchable || section !== 'rates') && (
          <div className="ob-catalog-toolbar catalog-toolbar">
            {searchable && (
              <Form action="/catalog" prefetch={false} className="ob-catalog-search catalog-search-form">
                <input type="hidden" name="section" value={section} />
                {archived && <input type="hidden" name="archived" value="1" />}
                <input type="hidden" name="active" value={stateFilter} />
                <input type="hidden" name="category" value={categoryFilter} />
                <input type="hidden" name="product" value={productFilter} />
                <input type="hidden" name="sort" value={sortName ? 'name' : 'default'} />
                {codeSearch && <input type="hidden" name="by" value="code" />}
                {workspace && <input type="hidden" name="workspace" value={workspace} />}
                {variantFilter && <input type="hidden" name="variant" value={variantFilter} />}
                {regionFilter && <input type="hidden" name="region" value={regionFilter} />}
                <CatalogSearch
                  key={section + ':' + productFilter + ':' + variantFilter + ':' + archived}
                  initial={term}
                  placeholder={
                    section === 'products' || section === 'variants' || section === 'prices'
                      ? 'الاسم، SKU، الباركود'
                      : 'بحث بالاسم…'
                  }
                />
              </Form>
            )}
            <CatalogFilter
              key={
                section +
                ':' +
                stateFilter +
                ':' +
                categoryFilter +
                ':' +
                regionFilter +
                ':' +
                productFilter +
                ':' +
                sortName +
                ':' +
                archived
              }
              count={filterCount + Number(!!regionFilter)}
            >
              <Form action="/catalog" prefetch={false} className="grid gap-3">
                <input type="hidden" name="section" value={section} />
                {archived && <input type="hidden" name="archived" value="1" />}
                <input type="hidden" name="q" value={term} />
                {workspace && <input type="hidden" name="workspace" value={workspace} />}
                {variantFilter && <input type="hidden" name="variant" value={variantFilter} />}
                {codeSearch && <input type="hidden" name="by" value="code" />}
                {section !== 'rates' && (
                  <label>
                    الحالة
                    <CatalogFieldSelect
                      name="active"
                      label="الحالة"
                      initial={stateFilter}
                      options={[
                        { value: '', label: 'كل الحالات' },
                        { value: 'true', label: 'نشط' },
                        { value: 'false', label: 'غير نشط' },
                      ]}
                    />
                  </label>
                )}
                {(section === 'prices' || section === 'delivery') && (
                  <label>
                    المنطقة
                    <CatalogFieldSelect
                      name="region"
                      label="المنطقة"
                      initial={regionFilter}
                      options={[
                        { value: '', label: 'كل المناطق' },
                        ...regionRows.map((r) => ({ value: rowText(r, 'id'), label: rowText(r, 'name_ar') })),
                      ]}
                    />
                  </label>
                )}
                {(section === 'products' || section === 'prices') && (
                  <label>
                    التصنيف
                    <CatalogFieldSelect
                      name="category"
                      label="التصنيف"
                      initial={categoryFilter}
                      options={[
                        { value: '', label: 'كل التصنيفات' },
                        ...categoryRows.map((x) => ({
                          value: rowText(x, 'id'),
                          label: rowText(x, 'name_ar'),
                        })),
                      ]}
                    />
                  </label>
                )}
                {section === 'variants' && (
                  <label>
                    المنتج
                    <CatalogFieldSelect
                      name="product"
                      label="المنتج"
                      initial={productFilter}
                      options={[
                        { value: '', label: 'كل المنتجات' },
                        ...productRows.map((x) => ({
                          value: rowText(x, 'id'),
                          label: rowText(x, 'name_ar'),
                        })),
                      ]}
                    />
                  </label>
                )}
                {searchable && section !== 'prices' && (
                  <label>
                    الترتيب
                    <CatalogFieldSelect
                      name="sort"
                      label="الترتيب"
                      initial={sortName ? 'name' : 'default'}
                      options={[
                        { value: 'default', label: 'الافتراضي' },
                        { value: 'name', label: 'الاسم' },
                      ]}
                    />
                  </label>
                )}
                <Button type="submit">تطبيق الفلاتر</Button>
                <Button asChild variant="outline">
                  <Link href={listHref}>مسح البحث والفلاتر</Link>
                </Button>
              </Form>
            </CatalogFilter>
            {(term || filterCount + Number(!!regionFilter) > 0) && (
              <Button asChild variant="ghost">
                <Link href={listHref}>مسح</Link>
              </Button>
            )}
          </div>
        )}
        {section === 'products' && (
          <nav className="ob-status-nav" aria-label="حالة المنتجات">
            {[
              { label: 'الكل', href: statusHref(''), on: !archived && !stateFilter },
              { label: 'النشطة', href: statusHref('true'), on: !archived && stateFilter === 'true' },
              { label: 'غير النشطة', href: statusHref('false'), on: !archived && stateFilter === 'false' },
              ...(lifecycleEnabled ? [{ label: 'المؤرشفة', href: statusHref('', true), on: archived }] : []),
            ].map((x) => (
              <Button key={x.href} asChild variant={x.on ? 'secondary' : 'ghost'} size="sm">
                <Link href={x.href} aria-current={x.on ? 'page' : undefined}>
                  {x.label}
                </Link>
              </Button>
            ))}
          </nav>
        )}
        {section === 'prices' && (
          <p className="text-xs text-muted-foreground">
            تحدد الأسعار حسب منطقة العميل. لا يُستخدم سعر منطقة أخرى تلقائياً.
          </p>
        )}
        {section === 'rates' && <p>تحديث الصرف يسجل قيمة تاريخية جديدة دون تعديل السجل القديم.</p>}
        {metrics.length === 3 && (
          <section
            aria-label="إحصائيات جميع المنتجات"
            className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 sm:gap-3"
          >
            {[
              ['إجمالي المنتجات', total],
              ['منشورة', counts[0]],
              ['غير منشورة', counts[1]],
              ['مؤرشفة', counts[2]],
            ].map(([label, count]) => (
              <Card
                key={String(label)}
                className="!flex-row items-center justify-between !gap-1 !rounded-lg !px-2 !py-2 sm:!px-3"
              >
                <span className="text-xs text-muted-foreground sm:text-sm">{label}</span>
                <strong className="text-base tabular-nums sm:text-xl">{count ?? '—'}</strong>
              </Card>
            ))}
          </section>
        )}
        {lifecycleEnabled && rows.length > 0 && (
          <ProductBatch
            key={pageHref(page)}
            archived={archived}
            products={rows
              .filter((r) => validId(rowText(r, 'id')) && typeof r.active === 'boolean')
              .map((r) => ({
                id: rowText(r, 'id'),
                name: rowText(r, 'name_ar'),
                active: r.active === true,
                archive: rowText(r, 'archived_at'),
              }))}
          />
        )}
        {summaryResult?.error && (
          <Notice error>تعذر تحميل ملخص الأسعار والمخزون. لا تعتبر القيم الناقصة صفراً.</Notice>
        )}
        <CatalogRecords model={model} />
        {!rows.length && (
          <EmptyState
            title={term || filterCount || regionFilter ? 'لا توجد نتائج مطابقة' : 'لا توجد سجلات حتى الآن'}
            description={
              term || filterCount || regionFilter
                ? 'جرّب تغيير البحث أو الفلاتر.'
                : 'يمكنك إضافة سجل من زر الإضافة بالأعلى.'
            }
            action={
              term || filterCount || regionFilter ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={listHref}>مسح البحث والفلاتر</Link>
                </Button>
              ) : undefined
            }
          />
        )}
        <PagePagination
          page={page}
          previousHref={page > 0 ? pageHref(page - 1) : undefined}
          nextHref={(list.data?.length ?? 0) > 50 && page < 10000 ? pageHref(page + 1) : undefined}
        />
      </section>
    </>
  );
}
