import { Checkbox } from '../../components/ui/checkbox';
import { Suspense } from 'react';
import { ModuleLoading } from '../../components/module-loading';
import Link from '../../components/ui/pending-link';
import { redirect } from 'next/navigation';
import { AdminShell } from '../../components/admin-shell';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { RouteDialog } from '../../components/route-dialog';
import { CatalogPageHeader } from '../../components/catalog-page-header';
import { StatusToast } from '../../components/ui/status-toast';
import { SubmitButton } from '../../components/ui/submit-button';
import { Notice } from '../../components/ui/notice';
import { hasAuthConfig, serverAuth } from '../../lib/server-auth';
import { resolveStaffAccess } from '../../lib/staff-access';
import {
  canManageCatalog,
  sections,
  sectionOf,
  sectionLabels,
  isPricingSetting,
} from '../../lib/catalog-admin';
import { changeCatalogVisibility, manageProductLifecycle, deleteCategory } from './actions';
import { rowText, rowKey, rowLabel } from './catalog-row';
import { type CatalogParams, loadCatalog } from './load-catalog';
import { CatalogForm } from './catalog-form';
import { CatalogListing } from './catalog-listing';

export const dynamic = 'force-dynamic';
const lifecycleSuccess = [
  'option-deleted',
  'published',
  'unpublished',
  'archived',
  'restored',
  'deleted',
  'category-deleted',
  'category-order-saved',
];
const messages: Record<string, string> = {
  'delete-unavailable': 'يتطلب الحذف الكامل تحديث عقد قاعدة البيانات. لم يتم حذف أي سجل.',
  'option-deleted': 'تم حذف السجل غير المستخدم.',
  'option-retained': 'السجل مرتبط بتاريخ سابق أو ليس ضمن مسودة قابلة للتنظيف. استخدم التعطيل بدلاً من الحذف.',
  'option-conflict': 'تغير السجل منذ فتحه. حدّث القائمة.',
  'price-conflict': 'تغير السعر أو حالته منذ فتح السجل. راجع السعر الحالي قبل التعديل.',
  'settings-stale':
    'تغيرت إعدادات التسعير منذ فتحها أو تعذر التحقق من نسختها. أعد فتح السجل وراجع القيم قبل الحفظ.',
  'category-deleted': 'تم حذف التصنيف غير المستخدم.',
  'category-order-saved': 'تم حفظ ترتيب التصنيفات.',
  'category-retained': 'لا يمكن حذف هذا التصنيف لوجود منتجات أو أقسام أو سياسات مرتبطة به. يمكنك إيقاف عرضه.',
  published: 'تم نشر المنتج. يظهر حسب المنطقة والأسعار والتوفر.',
  unpublished: 'تم إلغاء نشر المنتج دون حذف سجلاته.',
  archived: 'تمت أرشفة المنتج.',
  restored: 'تمت استعادة المنتج كغير منشور.',
  deleted: 'تم حذف مسودة المنتج.',
  'product-not-ready': 'أضف خياراً نشطاً وسعر بيع في منطقة نشطة، وتأكد من نشاط التصنيف قبل النشر.',
  'product-has-dependencies': 'هذا المنتج مرتبط بخيارات أو سجلات أخرى. استخدم الأرشفة بدلاً من الحذف.',
  saved: 'تم الحفظ بنجاح.',
  'visibility-saved': 'تم تحديث حالة العرض.',
  'visibility-stale': 'تغيرت حالة السجل منذ فتحه أو لم يعد متاحاً. حدّث القائمة قبل المحاولة.',
  'duplicate-code': 'هذا الرمز أو السجل مستخدم بالفعل. راجع القيم قبل الحفظ.',
  invalid: 'تحقق من القيم والحقول المطلوبة.',
  'invalid-options': 'تعذر التحقق من الخيارات المحددة. راجع أسماء الخصائص والقيم والتركيبات.',
  'invalid-prices': 'تعذر التحقق من الأسعار الأولية. راجع الأسعار وعدد الخانات المحددة.',
  'invalid-regions': 'تعذر التحقق من مناطق التسعير النشطة. حدّث القائمة قبل الحفظ.',
  failed: 'تعذر الحفظ. تحقق من الصلاحيات وعدم تكرار المعرف أو الرمز.',
};
export default async function CatalogPage({ searchParams }: { searchParams: Promise<CatalogParams> }) {
  if (!hasAuthConfig()) redirect('/');
  const client = await serverAuth(),
    access = await resolveStaffAccess(client);
  if (access.kind !== 'allowed' || !canManageCatalog(access.role)) redirect('/');
  const filters = await searchParams;
  const activeSection = sectionOf(filters.section);
  return (
    <AdminShell
      title={sectionLabels[activeSection]}
      role={access.role}
      owner={access.role === 'owner'}
      catalog
      inventory
      orders
      active={isPricingSetting(activeSection) ? 'settings' : 'catalog'}
      activeSection={activeSection}
    >
      <Suspense key={activeSection} fallback={<ModuleLoading />}>
        <ModuleBody client={client} searchParams={filters} />
      </Suspense>
    </AdminShell>
  );
}
async function ModuleBody({
  client,
  searchParams,
}: {
  client: Awaited<ReturnType<typeof serverAuth>>;
  searchParams: CatalogParams;
}) {
  const model = await loadCatalog(client, searchParams);
  const {
    params,
    section,
    edit,
    page,
    categoryManagement,
    workspace,
    failed,
    priceSearchFailed,
    regionRows,
    variantRows,
    lastCategoryOrder,
    categoryDeleteTarget,
    existing,
    editing,
    settingSnapshot,
    priceSnapshot,
    canForm,
    pageHref,
    lifecycleTarget,
    visibilityTarget,
    fullEditor,
  } = model;
  return (
    <>
      {workspace && (
        <Button asChild variant="outline">
          <Link href={'/catalog/products/' + workspace}>العودة لإدارة المنتج</Link>
        </Button>
      )}
      {!fullEditor && !isPricingSetting(section) && (
        <nav aria-label="أقسام إدارة الكتالوج" className="ob-catalog-nav">
          {(['products', 'categories', 'variants', 'prices'] as const).map((n) => (
            <Button key={n} asChild size="sm" variant={n === section ? 'default' : 'ghost'}>
              <Link
                href={'/catalog?section=' + n}
                prefetch={null}
                warm
                aria-current={n === section ? 'page' : undefined}
              >
                {n === 'variants' ? 'الخيارات' : n === 'prices' ? 'الأسعار' : sectionLabels[n]}
              </Link>
            </Button>
          ))}
        </nav>
      )}
      {!fullEditor && isPricingSetting(section) && (
        <Card className="grid gap-3">
          <CatalogPageHeader
            title="إعدادات المتجر"
            description="مناطق الأسعار والعملات والصرف ورسوم التوصيل مستقلة عن أسعار المنتجات."
          />
          <nav aria-label="إعدادات التسعير والتوصيل" className="flex flex-wrap gap-2">
            {sections.filter(isPricingSetting).map((n) => (
              <Button key={n} asChild variant={n === section ? 'default' : 'outline'}>
                <Link href={'/catalog?section=' + n} aria-current={n === section ? 'page' : undefined}>
                  {sectionLabels[n]}
                </Link>
              </Button>
            ))}
          </nav>
          <Notice>
            {section === 'regions'
              ? 'تحدد منطقة التسعير الأسعار التي تظهر للعميل. لا يؤدي إنشاؤها إلى نسخ أسعار منطقة أخرى.'
              : section === 'currencies'
                ? 'الريال اليمني هو العملة الأساسية ولا يمكن تعطيله. إتاحة عملة أجنبية تتطلب سعر صرف في منطقة العميل.'
                : section === 'rates'
                  ? 'أدخل عدد الريالات اليمنية مقابل وحدة واحدة من العملة الأجنبية. يحفظ النظام تاريخ الصرف ولا يغيّر أسعار الطلبات السابقة.'
                  : 'رسوم التوصيل بالريال اليمني؛ الصفر يعني توصيلاً مجانياً. ترتبط كل منطقة توصيل بمنطقة تسعير ثابتة.'}
          </Notice>
        </Card>
      )}
      {editing && section === 'prices' && !priceSnapshot && (
        <Notice error>تعذر التحقق من السعر الحالي. حدّث الصفحة قبل التعديل.</Notice>
      )}
      {editing && isPricingSetting(section) && !settingSnapshot && (
        <Notice error>تعذر التحقق من نسخة إعدادات السجل، أعد تحميل الصفحة قبل التعديل.</Notice>
      )}
      {typeof params.status === 'string' && Object.hasOwn(messages, params.status) && (
        <>
          <StatusToast
            message={messages[params.status]!}
            error={!['saved', 'visibility-saved', ...lifecycleSuccess].includes(params.status)}
          />
          {!['saved', 'visibility-saved', ...lifecycleSuccess].includes(params.status) && (
            <Notice error>{messages[params.status]}</Notice>
          )}
        </>
      )}
      {failed ? (
        <Notice error>
          {priceSearchFailed
            ? 'تعذر إكمال البحث أو تجاوز نطاقه الحد الآمن. ضيّق البحث باسم المنتج أو رمز المخزون.'
            : 'تعذر تحميل الكتالوج. تحقق من تفعيل ترحيل قاعدة البيانات والاتصال.'}
        </Notice>
      ) : (
        <>
          {lastCategoryOrder?.error && (
            <Notice error>تعذر قراءة ترتيب التصنيفات. أعد المحاولة قبل الإضافة.</Notice>
          )}
          {edit && !existing && (
            <Notice error>
              السجل المطلوب غير متاح. <Link href={'/catalog?section=' + section}>العودة للقائمة</Link>
            </Notice>
          )}
          {lifecycleTarget && !canForm && (
            <RouteDialog
              title={
                (
                  {
                    publish: 'نشر المنتج',
                    unpublish: 'إلغاء النشر',
                    archive: 'أرشفة المنتج',
                    restore: 'استعادة المنتج',
                    delete: 'حذف المسودة',
                  } as Record<string, string>
                )[params.action!] ?? 'إجراء المنتج'
              }
              closeHref={workspace ? '/catalog/products/' + workspace : pageHref(page)}
            >
              <form action={manageProductLifecycle} className="grid gap-3">
                <input type="hidden" name="return_workspace" value={workspace} />
                <input type="hidden" name="id" value={rowText(lifecycleTarget, 'id')} />
                <input type="hidden" name="action" value={params.action} />
                <input type="hidden" name="expected" value={String(lifecycleTarget.active)} />
                <input type="hidden" name="archive" value={rowText(lifecycleTarget, 'archived_at')} />
                <strong>{rowText(lifecycleTarget, 'name_ar')}</strong>
                <Notice>
                  {params.action === 'delete'
                    ? 'الحذف نهائي للمسودة غير المستخدمة مع خياراتها وأسعارها. تبقى السجلات التاريخية محفوظة ولا تُحذف ملفات الصور تلقائياً.'
                    : params.action === 'archive'
                      ? 'يختفي المنتج من المتجر ويحفظ في الأرشيف دون حذف الطلبات والمخزون.'
                      : params.action === 'restore'
                        ? 'يعود المنتج للقائمة كغير منشور حتى تراجع بياناته.'
                        : params.action === 'publish'
                          ? 'يتطلب تصنيفاً نشطاً وخياراً نشطاً له سعر في منطقة نشطة.'
                          : 'يتوقف ظهور المنتج للعملاء الجدد وتبقى السجلات السابقة.'}
                </Notice>
                <label className="flex items-center gap-2">
                  <Checkbox name="confirmed" value="yes" required />
                  أؤكد هذا الإجراء.
                </label>
                <SubmitButton
                  variant={
                    ['delete', 'archive', 'unpublish'].includes(params.action ?? '') ? 'danger' : undefined
                  }
                >
                  تأكيد الإجراء
                </SubmitButton>
              </form>
            </RouteDialog>
          )}
          {categoryDeleteTarget && !canForm && (
            <RouteDialog title="حذف التصنيف" closeHref={pageHref(page)}>
              <form action={deleteCategory} className="grid gap-3">
                <input type="hidden" name="id" value={rowText(categoryDeleteTarget, 'id')} />
                <input type="hidden" name="expected_name" value={rowText(categoryDeleteTarget, 'name_ar')} />
                <input
                  type="hidden"
                  name="expected_order"
                  value={rowText(categoryDeleteTarget, 'sort_order')}
                />
                <strong>{rowText(categoryDeleteTarget, 'name_ar')}</strong>
                <Notice>
                  الحذف نهائي للتصنيف غير النشط وغير المرتبط بأي سجل. لن تُحذف ملفات الصور تلقائياً.
                </Notice>
                <label className="operation-check">
                  <Checkbox name="confirmed" value="yes" required /> أؤكد حذف التصنيف.
                </label>
                <SubmitButton variant="danger">حذف التصنيف نهائياً</SubmitButton>
              </form>
            </RouteDialog>
          )}
          {categoryManagement && params.deleteCategory && !categoryDeleteTarget && (
            <Notice error>التصنيف غير متاح للحذف. أوقف عرضه وتحقق من ارتباطاته أولاً.</Notice>
          )}
          {params.lifecycle && !lifecycleTarget && <Notice error>المنتج المطلوب غير متاح في القائمة.</Notice>}
          {params.visibility && !visibilityTarget && (
            <Notice error>السجل المطلوب غير متاح في هذه الصفحة. حدّث القائمة.</Notice>
          )}
          {visibilityTarget && !canForm && (
            <RouteDialog
              title={visibilityTarget.active ? 'إيقاف العرض' : 'إعادة التفعيل'}
              closeHref={pageHref(page)}
            >
              <form action={changeCatalogVisibility} className="grid gap-3">
                <input type="hidden" name="section" value={section} />
                <input type="hidden" name="id" value={rowKey(visibilityTarget, section)} />
                <input type="hidden" name="expected" value={String(visibilityTarget.active)} />
                <p className="font-bold">{rowLabel(visibilityTarget, section, regionRows, variantRows)}</p>
                <Notice>
                  {visibilityTarget.active
                    ? 'سيتم تغيير حالة السجل إلى غير نشط دون حذف بياناته أو سجلات الطلبات السابقة. يؤثر الإيقاف في التوفر للعمليات الجديدة حسب نوع السجل. لا يغير أسعار الطلبات التاريخية.'
                    : 'سيتم إعادة تفعيل السجل. يظل عرضه للعملاء مرتبطاً بتوفر التصنيف والمنتج والسعر والمنطقة والمخزون حسب الحالة.'}
                </Notice>
                <label className="flex items-center gap-2">
                  <Checkbox name="confirmed" value="yes" required />
                  أؤكد تغيير حالة هذا السجل.
                </label>
                <SubmitButton variant={visibilityTarget.active ? 'danger' : undefined}>
                  {visibilityTarget.active ? 'تأكيد إيقاف العرض' : 'تأكيد إعادة التفعيل'}
                </SubmitButton>
              </form>
            </RouteDialog>
          )}
          {canForm && <CatalogForm model={model} />}
          {!fullEditor && <CatalogListing model={model} />}
        </>
      )}
    </>
  );
}
