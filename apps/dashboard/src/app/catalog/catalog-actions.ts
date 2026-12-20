import { type CatalogAction } from '../../components/catalog-record-menu';
import { validId } from '../../lib/catalog-admin';
import { type Row, rowText, rowKey, rowLabel } from './catalog-row';
import { type CatalogModel } from './load-catalog';

export function catalogActions(model: CatalogModel) {
  const {
    section,
    page,
    lifecycleEnabled,
    categoryManagement,
    workspace,
    regionRows,
    variantRows,
    categoryUsage,
    categoryCanDelete,
    listHref,
    pageHref,
    visibilitySupported,
  } = model;
  const actionsFor = (r: Row): CatalogAction[] => {
    const key = encodeURIComponent(rowKey(r, section)),
      actions: CatalogAction[] = [];
    if (section === 'products' && lifecycleEnabled)
      actions.push(
        { label: 'إدارة المنتج', href: '/catalog/products/' + rowText(r, 'id'), icon: 'view' },
        { label: 'عرض المخزون', href: '/catalog/products/' + rowText(r, 'id') + '#options', icon: 'stock' },
      );
    if (!r.archived_at)
      actions.push({
        label: section === 'products' ? 'تعديل المنتج' : 'تعديل',
        href: pageHref(page) + '&edit=' + key,
        icon: 'edit',
        ...(section === 'categories'
          ? {
              categoryEditor: {
                id: rowText(r, 'id'),
                name: rowText(r, 'name_ar'),
                image: rowText(r, 'image_url'),
                order: rowText(r, 'sort_order'),
                active: r.active === true,
                comparison: r.comparison_enabled === true,
                comparisonEnabled: process.env.OVERBACK_COMPARISON_ENABLED === 'true',
              },
            }
          : {}),
      });
    if (section === 'products' && !r.archived_at)
      actions.push(
        { label: 'خيارات المنتج', href: '/catalog?section=variants&product=' + key, icon: 'settings' },
        ...(lifecycleEnabled
          ? [
              {
                label: 'إدارة الأسعار',
                href: '/catalog/products/' + rowText(r, 'id') + '#options',
                icon: 'price' as const,
              },
            ]
          : []),
      );
    if (section === 'variants' && process.env.OVERBACK_PRODUCT_LIFECYCLE_ENABLED === 'true')
      actions.push({
        label: 'إدارة المنتج',
        href: '/catalog/products/' + rowText(r, 'product_id') + '#option-' + rowText(r, 'id'),
        icon: 'view',
      });
    if (section === 'variants')
      actions.push(
        { label: 'عرض المخزون', href: '/inventory?tab=balances&variant=' + key, icon: 'stock' },
        { label: 'أسعار الخيار', href: '/catalog?section=prices&variant=' + key, icon: 'price' },
        { label: 'ملصق', href: '/catalog/labels?variant=' + key, icon: 'label' },
      );
    if (section === 'products' && !r.archived_at)
      actions.push(
        { label: 'نسخ بيانات المنتج', href: listHref + '&new=1&copy=' + key, icon: 'copy' },
        {
          label: 'عرض الأسعار',
          href: '/catalog?section=prices&q=' + encodeURIComponent(rowText(r, 'name_ar')),
          icon: 'price',
        },
      );
    if (section === 'categories')
      actions.push({
        label: 'عرض المنتجات',
        href: '/catalog?section=products&category=' + key,
        icon: 'view',
      });
    if (visibilitySupported && typeof r.active === 'boolean')
      actions.push({
        label: r.active ? 'إيقاف العرض' : 'إعادة التفعيل',
        href: pageHref(page) + '&visibility=' + key,
        icon: r.active ? 'hide' : 'view',
        confirm: {
          record: rowLabel(r, section, regionRows, variantRows),
          description: r.active
            ? 'سيُوقف العرض دون حذف السجلات السابقة.'
            : 'سيُعاد تفعيل السجل وفق قواعد المتجر.',
          command: 'visibility',
          fields: { section, id: rowKey(r, section), expected: String(r.active) },
        },
      });
    if (lifecycleEnabled) {
      const transitions = r.archived_at
        ? ([['restore', 'استعادة المنتج']] as const)
        : ([
            r.active ? ['unpublish', 'إلغاء النشر'] : ['publish', 'نشر المنتج'],
            ['archive', 'أرشفة المنتج'],
          ] as const);
      for (const [action, label] of transitions) {
        actions.push({
          label,
          href: pageHref(page) + '&lifecycle=' + key + '&action=' + action,
          icon: action === 'archive' ? 'archive' : 'view',
          danger: action === 'archive',
          confirm: {
            record: rowText(r, 'name_ar'),
            description:
              action === 'archive'
                ? 'سيختفي المنتج من المتجر مع حفظ الطلبات والمخزون.'
                : action === 'publish'
                  ? 'يتطلب النشر تصنيفاً نشطاً وخياراً نشطاً له سعر في منطقة نشطة.'
                  : action === 'restore'
                    ? 'سيعود المنتج كغير منشور.'
                    : 'سيتوقف ظهور المنتج للعملاء.',
            command: 'product',
            fields: {
              id: rowText(r, 'id'),
              action,
              expected: String(r.active),
              archive: rowText(r, 'archived_at'),
              return_workspace: workspace,
            },
          },
        });
      }
      actions.push({
        label: 'حذف المنتج',
        href: pageHref(page) + '&lifecycle=' + key + '&action=delete',
        icon: 'delete',
        danger: true,
        confirm: {
          record: rowText(r, 'name_ar'),
          description:
            'يمكن حذف المسودة التي لم تُنشر، مع خياراتها وأسعارها غير المستخدمة. إذا وُجد طلب أو مخزون أو ارتباط يمنع الحذف تُحفظ جميع السجلات. لا تُحذف الصور تلقائياً.',
          ...(r.active || r.archived_at
            ? {
                blocked: r.active
                  ? 'المنتج منشور. أوقف نشره أولاً أو استخدم الأرشفة.'
                  : 'المنتج مؤرشف. استعده أولاً إن كان مسودة غير مستخدمة.',
              }
            : {
                command: 'product' as const,
                fields: {
                  id: rowText(r, 'id'),
                  action: 'delete',
                  expected: 'false',
                  archive: '',
                  return_workspace: workspace,
                },
              }),
        },
      });
    }
    if (section === 'categories' && categoryManagement)
      actions.push({
        label: 'حذف التصنيف',
        href: pageHref(page) + '&deleteCategory=' + key,
        icon: 'delete',
        danger: true,
        confirm: {
          record: rowText(r, 'name_ar'),
          description: 'لا يُحذف التصنيف إذا ارتبط بمنتجات أو أقسام أو سياسات.',
          ...(categoryCanDelete(r)
            ? {
                command: 'category' as const,
                fields: {
                  id: rowText(r, 'id'),
                  expected_name: rowText(r, 'name_ar'),
                  expected_order: rowText(r, 'sort_order'),
                },
                submitLabel: 'حذف التصنيف نهائياً',
              }
            : {
                blocked: r.active
                  ? 'أوقف عرض التصنيف أولاً.'
                  : categoryUsage.get(rowText(r, 'id'))?.has_dependencies === true
                    ? 'انقل المنتجات وعالج الارتباطات قبل الحذف، أو أبقِ التصنيف غير نشط.'
                    : 'تعذر التحقق من الارتباطات. حدّث الصفحة.',
              }),
        },
      });
    if (
      (section === 'variants' || section === 'prices') &&
      process.env.OVERBACK_OPTION_LIFECYCLE_ENABLED === 'true'
    ) {
      const v = section === 'variants' ? r : variantRows.find((v) => v.id === r.variant_id);
      const product = rowText(v, 'product_id'),
        variant = rowText(v, 'id'),
        region = section === 'prices' ? rowText(r, 'region_id') : '';
      const entity = section === 'prices' ? 'السعر' : 'الخيار';
      actions.push({
        label: 'حذف ' + entity,
        href: pageHref(page) + '&edit=' + key,
        icon: 'delete',
        danger: true,
        confirm: {
          record: rowLabel(r, section, regionRows, variantRows),
          description:
            'يتحقق الخادم من عدم وجود طلبات أو مخزون أو ارتباطات تمنع الحذف. السجلات التاريخية لا تُحذف.',
          ...(r.active || v?.active || !validId(product) || !validId(variant)
            ? {
                blocked:
                  r.active || v?.active
                    ? 'عطّل السعر والخيار المعني أولاً.'
                    : 'تعذر تحديد المنتج والخيار؛ حدّث الصفحة.',
              }
            : {
                command: 'option' as const,
                fields: {
                  product,
                  variant,
                  region,
                  page: String(page),
                  action: 'delete',
                  expected_active: 'false',
                  expected_price: region ? rowText(r, 'price_yer') : '',
                  return_section: section,
                },
                submitLabel: 'حذف ' + entity + ' نهائياً',
              }),
        },
      });
    }
    if (section === 'regions' || section === 'delivery')
      actions.push({
        label: section === 'regions' ? 'حذف منطقة التسعير' : 'حذف منطقة التوصيل',
        href: pageHref(page),
        icon: 'delete',
        danger: true,
        confirm: {
          record: rowLabel(r, section, regionRows, variantRows),
          description: 'تُحفظ إعدادات المناطق والرسوم المرتبطة بالتسعير والطلبات السابقة.',
          blocked: 'استخدم إيقاف العرض لإزالة المنطقة من العمليات الجديدة دون تغيير الطلبات التاريخية.',
        },
      });
    if (
      (section === 'products' && !lifecycleEnabled) ||
      (section === 'categories' && !categoryManagement) ||
      (['variants', 'prices'].includes(section) && process.env.OVERBACK_OPTION_LIFECYCLE_ENABLED !== 'true')
    )
      actions.push({
        label: 'حذف السجل',
        href: pageHref(page),
        icon: 'delete',
        danger: true,
        confirm: {
          record: rowLabel(r, section, regionRows, variantRows),
          description: 'الحذف يحتاج إلى إجراءات قاعدة البيانات المحمية.',
          blocked: 'ميزة إدارة دورة حياة السجل غير متاحة في هذه البيئة. استخدم إيقاف العرض بدلاً من الحذف.',
        },
      });
    return actions;
  };

  return actionsFor;
}
