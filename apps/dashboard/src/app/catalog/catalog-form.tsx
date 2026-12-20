import { Select } from '../../components/ui/select';
import { Textarea } from '../../components/ui/textarea';
import Link from '../../components/ui/pending-link';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { GeneratedCodeField } from '../../components/ui/generated-code-field';
import { generateRecordCode } from '../../lib/record-code';
import { RouteDialog } from '../../components/route-dialog';
import { ProductEditorPanel } from '../../components/catalog-page-header';
import { CatalogEditorForm } from '../../components/catalog-editor-form';
import { CatalogFieldSelect, BooleanField, PriceVariantSelect } from '../../components/catalog-field-select';
import { VariantColorField } from '../../components/variant-color-field';
import { VariantOptionFields } from './variant-option-fields';
import { ProductSpecifications } from './product-specifications';
import { OptionFields } from './products/[id]/option-builder';
import { MediaField } from '../../components/media-field';
import { Notice } from '../../components/ui/notice';
import { sectionLabels, validId, type Section } from '../../lib/catalog-admin';
import { saveCatalog } from './actions';
import { type Row, rowText, optionText, productName } from './catalog-row';
import { type CatalogModel } from './load-catalog';

export function CatalogForm({ model }: { model: CatalogModel }) {
  const {
    section,
    edit,
    page,
    lifecycleEnabled,
    workspace,
    variantFilter,
    productFilter,
    regionFilter,
    initialPricing,
    duplicateSource,
    regionRows,
    categoryRows,
    productRows,
    variantRows,
    lastCategoryOrder,
    existing,
    formSource,
    existingCustom,
    editing,
    settingSnapshot,
    priceSnapshot,
    canForm,
    pageHref,
    fullEditor,
  } = model;
  const field = (
    key: string,
    label: string,
    maxLength: number,
    props: {
      type?: string;
      required?: boolean;
      placeholder?: string;
      dir?: 'ltr' | 'rtl';
      defaultValue?: string;
      inputMode?: 'numeric' | 'decimal';
    } = {},
  ) => (
    <label key={key}>
      {label}
      <Input
        name={key}
        maxLength={maxLength}
        required={props.required !== false}
        type={props.type ?? 'text'}
        inputMode={props.inputMode}
        dir={props.dir}
        placeholder={props.placeholder}
        defaultValue={rowText(formSource, key) || props.defaultValue || ''}
      />
    </label>
  );
  const choice = (key: string, label: string, options: Row[], immutable = false) => (
    <label key={key}>
      {label}
      {immutable && editing ? (
        <>
          <Input
            readOnly
            value={optionText(options.find((r) => r.id === existing?.[key]) ?? {}) || rowText(existing, key)}
          />
          <input type="hidden" name={key} value={rowText(existing, key)} />
        </>
      ) : (
        <CatalogFieldSelect
          name={key}
          label={label}
          initial={
            rowText(formSource, key) ||
            (key === 'product_id'
              ? productFilter
              : key === 'variant_id'
                ? variantFilter
                : key === 'region_id'
                  ? regionFilter
                  : '')
          }
          required
          options={options.map((r) => ({
            value: rowText(r, 'id'),
            label:
              [productName(r), optionText(r)].filter(Boolean).join(' / ') +
              (r.active === false ? ' (غير نشط)' : ''),
          }))}
        />
      )}
    </label>
  );
  const currencyChoice =
    section === 'currencies' || (section === 'rates' && editing) ? (
      <>
        <input
          type="hidden"
          name="currency_code"
          value={rowText(existing, section === 'currencies' ? 'code' : 'currency_code')}
        />
        <label>
          العملة
          <Input readOnly value={rowText(existing, section === 'currencies' ? 'code' : 'currency_code')} />
        </label>
      </>
    ) : (
      <label>
        العملة
        <Select name="currency_code" required>
          <option value="SAR">SAR — ريال سعودي</option>
          <option value="USD">USD — دولار أمريكي</option>
        </Select>
      </label>
    );

  const closeFormHref = workspace ? '/catalog/products/' + workspace : pageHref(page);
  const EditorFrame = fullEditor ? ProductEditorPanel : RouteDialog;
  return (
    <>
      {canForm && (
        <EditorFrame
          key={section + edit}
          title={
            fullEditor
              ? editing
                ? 'تعديل ' + rowText(existing, 'name_ar')
                : 'إضافة منتج جديد'
              : (editing ? 'تعديل ' : 'إضافة ') +
                ((
                  { categories: 'تصنيف', variants: 'خيار', prices: 'سعر بيع', products: 'منتج' } as Partial<
                    Record<Section, string>
                  >
                )[section] ?? sectionLabels[section])
          }
          closeHref={closeFormHref}
        >
          <CatalogEditorForm
            action={saveCatalog}
            key={section + edit}
            editingProduct={fullEditor && editing}
            optionsHref={
              editing && section === 'products'
                ? '/catalog?section=variants&product=' + rowText(existing, 'id')
                : undefined
            }
            pricesHref={
              editing && section === 'products'
                ? lifecycleEnabled
                    ? '/catalog/products/' + rowText(existing, 'id') + '#options'
                    : '/catalog?section=prices&q=' + encodeURIComponent(rowText(existing, 'name_ar'))
                : undefined
            }
            wizard={
              fullEditor &&
              !editing &&
              lifecycleEnabled &&
              process.env.OVERBACK_PRODUCT_OPTION_BUILDER_ENABLED === 'true'
            }
            closeHref={closeFormHref}
            submitLabel={
              lifecycleEnabled && !editing
                ? 'حفظ المسودة والمتابعة'
                : editing
                  ? 'حفظ التغييرات'
                  : section === 'categories'
                    ? 'إضافة التصنيف'
                    : 'حفظ السجل'
            }
          >
            {settingSnapshot && (
              <input type="hidden" name="expected_setting" value={JSON.stringify(settingSnapshot)} />
            )}{' '}
            {priceSnapshot && (
              <input type="hidden" name="expected_price" value={JSON.stringify(priceSnapshot)} />
            )}
            <input type="hidden" name="section" value={section} />
            <input type="hidden" name="return_product" value={productFilter} />
            <input type="hidden" name="return_workspace" value={workspace} />
            <input type="hidden" name="edit" value={String(editing)} />
            {existing?.id != null && <input type="hidden" name="id" value={rowText(existing, 'id')} />}
            <div className="ob-form-fields">
              {section === 'regions' && (
                <>
                  {!editing && (
                    <GeneratedCodeField
                      name="code"
                      label="رمز المنطقة"
                      kind="region"
                      initial={generateRecordCode('region')}
                      maxLength={40}
                    />
                  )}
                  {field('name_ar', 'اسم منطقة التسعير', 100)}
                </>
              )}
              {section === 'currencies' && currencyChoice}
              {section === 'rates' && (
                <>
                  {choice('region_id', 'منطقة التسعير', regionRows, true)}
                  {currencyChoice}
                  {field('yer_per_unit', 'ريال يمني مقابل وحدة أجنبية واحدة', 24, {
                    dir: 'ltr',
                    placeholder: '0.00',
                  })}
                </>
              )}
              {section === 'categories' && (
                <>
                  {field('name_ar', 'اسم التصنيف', 100)}
                  <input
                    type="hidden"
                    name="sort_order"
                    value={
                      editing
                        ? rowText(existing, 'sort_order')
                        : String(Math.min(100000, Number(lastCategoryOrder?.data?.sort_order ?? -1) + 1))
                    }
                  />
                  <MediaField
                    name="image_url"
                    label="صورة التصنيف"
                    folder="categories"
                    initial={rowText(existing, 'image_url')}
                  />
                  {process.env.OVERBACK_COMPARISON_ENABLED === 'true' && (
                    <BooleanField
                      name="comparison_enabled"
                      label="السماح بمقارنة المنتجات"
                      description="للتصنيفات ذات المواصفات القابلة للمقارنة."
                      initial={existing?.comparison_enabled === true}
                    />
                  )}
                </>
              )}
              {duplicateSource?.error && <Notice error>تعذر تحميل بيانات المنتج المراد نسخه.</Notice>}
              {section === 'products' && (
                <div className="ob-product-basics sm:col-span-2 grid gap-3">
                  <div className="ob-product-details grid gap-3">
                    <h3 className="sm:col-span-2 font-bold">المعلومات الأساسية</h3>
                    {field('name_ar', 'اسم المنتج', 180)}
                    {choice('category_id', 'التصنيف', categoryRows)}
                    {process.env.OVERBACK_SEARCH_V2_ENABLED === 'true' &&
                      field('brand_name', 'العلامة التجارية (اختياري)', 100, {
                        required: false,
                        placeholder: 'مثال: Samsung',
                      })}
                    <label className="sm:col-span-2">
                      الوصف
                      <Textarea
                        name="description"
                        maxLength={4000}
                        defaultValue={rowText(formSource, 'description')}
                        placeholder="وصف مختصر للمنتج"
                      />
                    </label>
                  </div>
                  <div className="ob-product-media grid gap-2">
                    <MediaField
                      name="gallery_urls"
                      label="صور المنتج"
                      folder="products"
                      multiple
                      primaryInitial={rowText(formSource, 'image_url')}
                      initial={
                        Array.isArray(formSource?.gallery_urls) ? formSource.gallery_urls.join('\n') : ''
                      }
                    />
                  </div>
                  <div className="ob-product-specs grid gap-2">
                    <ProductSpecifications
                      initial={
                        Array.isArray(formSource?.specifications)
                          ? formSource.specifications.filter((v): v is string => typeof v === 'string')
                          : []
                      }
                    />
                  </div>
                </div>
              )}
              {section === 'variants' && (
                <>
                  {choice('product_id', 'المنتج', productRows, true)}
                  {existingCustom ? (
                    <div className="sm:col-span-2 grid gap-2">
                      <h3 className="font-bold">خصائص الخيار المخصصة</h3>
                      {existingCustom.map((pair) => (
                        <label key={pair.name}>
                          {pair.name}
                          <Input readOnly value={pair.value} />
                        </label>
                      ))}
                      <input type="hidden" name="name_ar" value={rowText(existing, 'name_ar')} />
                      <Notice>
                        يمكن تصحيح القيم في صفحة إدارة المنتج إذا كان الخيار غير مرتبط بسعر أو مخزون أو طلب
                        سابق.
                      </Notice>
                      {process.env.OVERBACK_PRODUCT_LIFECYCLE_ENABLED === 'true' && (
                        <Button asChild size="sm" variant="outline">
                          <Link
                            href={
                              '/catalog/products/' +
                              rowText(existing, 'product_id') +
                              '#option-' +
                              rowText(existing, 'id')
                            }
                          >
                            إدارة خصائص الخيار
                          </Link>
                        </Button>
                      )}
                    </div>
                  ) : process.env.OVERBACK_VARIANT_ATTRIBUTES_ENABLED === 'true' ? (
                    <VariantOptionFields
                      initialName={rowText(existing, 'name_ar')}
                      initialValues={{
                        color_ar: rowText(existing, 'color_ar'),
                        size_ar: rowText(existing, 'size_ar'),
                        capacity_ar: rowText(existing, 'capacity_ar'),
                        material_ar: rowText(existing, 'material_ar'),
                      }}
                      editing={editing}
                    />
                  ) : (
                    field('name_ar', 'اسم الخيار الظاهر للعميل', 120, {
                      defaultValue: 'قياسي',
                      placeholder: 'مثلاً: أسود / L',
                    })
                  )}
                  {editing ? (
                    field('sku', 'SKU — رمز المخزون', 64, { dir: 'ltr' })
                  ) : (
                    <GeneratedCodeField
                      name="sku"
                      label="SKU — رمز المخزون"
                      kind="sku"
                      initial={generateRecordCode('sku')}
                      maxLength={64}
                    />
                  )}
                  {field('barcode', 'الباركود (اختياري)', 64, { required: false, dir: 'ltr' })}
                  {process.env.OVERBACK_VARIANT_PRESENTATION_ENABLED === 'true' && (
                    <>
                      <MediaField
                        name="variant_image_url"
                        label="صورة خاصة بالمتغير"
                        folder="products"
                        initial={rowText(existing, 'image_url')}
                      />
                      <VariantColorField initial={rowText(existing, 'color_hex')} />
                    </>
                  )}
                </>
              )}
              {section === 'delivery' && (
                <>
                  {choice('region_id', 'منطقة التسعير', regionRows, true)}
                  {field('name_ar', 'اسم منطقة التوصيل', 100)}
                  {field('fee_yer', 'رسوم التوصيل بالريال اليمني', 12, {
                    dir: 'ltr',
                    inputMode: 'numeric',
                    placeholder: '0',
                  })}
                  <p className="text-xs text-muted-foreground sm:col-span-2">
                    أدخل صفرًا للتوصيل المجاني. تُحسب الرسوم حسب منطقة العميل عند إنشاء الطلب.
                  </p>
                </>
              )}
              {section === 'prices' && (
                <>
                  {editing ? (
                    <>
                      <label>
                        المنتج
                        <Input
                          readOnly
                          value={productName(variantRows.find((v) => v.id === existing?.variant_id)) || '—'}
                        />
                      </label>
                      {choice('variant_id', 'خيار المنتج', variantRows, true)}
                    </>
                  ) : (
                    <PriceVariantSelect
                      options={variantRows.map((v) => ({
                        id: rowText(v, 'id'),
                        productId: rowText(v, 'product_id'),
                        productName: productName(v) || 'منتج ' + rowText(v, 'product_id').slice(0, 8),
                        label: optionText(v) + (v.active === false ? ' (غير نشط)' : ''),
                      }))}
                      initial={variantFilter}
                    />
                  )}
                  {choice('region_id', 'منطقة التسعير', regionRows, true)}
                  {field('price_yer', 'سعر البيع بالريال اليمني', 12, {
                    dir: 'ltr',
                    placeholder: '0',
                    inputMode: 'numeric',
                  })}
                </>
              )}
              {lifecycleEnabled &&
                !editing &&
                process.env.OVERBACK_PRODUCT_OPTION_BUILDER_ENABLED === 'true' && (
                  <div className="ob-product-options sm:col-span-2 grid gap-3">
                    <h3 data-option-stage className="font-bold">
                      نوع المنتج وخيارات البيع
                    </h3>
                    <OptionFields
                      empty
                      existing={[]}
                      initial
                      customEnabled={process.env.OVERBACK_CUSTOM_OPTIONS_ENABLED === 'true'}
                      regions={
                        initialPricing && regionRows.length <= 200
                          ? regionRows
                              .filter((r) => r.active === true && validId(rowText(r, 'id')))
                              .map((r) => ({ id: rowText(r, 'id'), name: rowText(r, 'name_ar') }))
                          : undefined
                      }
                    />
                    {initialPricing && regionRows.length > 200 && (
                      <Notice>عدد مناطق التسعير يتجاوز الحد الآمن؛ جهّز الأسعار بعد حفظ المنتج.</Notice>
                    )}
                  </div>
                )}
              {lifecycleEnabled ? (
                <>
                  <input type="hidden" name="active" value={String(existing?.active === true)} />
                  <div className="ob-product-publish-note sm:col-span-2 text-sm text-[var(--muted)]">
                    يُحفظ المنتج الجديد كمسودة. استخدم قائمة الإجراءات للنشر بعد إعداد الخيارات والأسعار.
                  </div>
                </>
              ) : (
                section !== 'rates' && (
                  <BooleanField
                    name="active"
                    label={section === 'categories' ? 'إظهار التصنيف في المتجر' : 'الحالة النشطة'}
                    initial={
                      section === 'currencies' ? existing?.enabled === true : existing?.active === true
                    }
                    disabled={section === 'currencies' && existing?.code === 'YER'}
                  />
                )
              )}
            </div>
          </CatalogEditorForm>
        </EditorFrame>
      )}
    </>
  );
}
