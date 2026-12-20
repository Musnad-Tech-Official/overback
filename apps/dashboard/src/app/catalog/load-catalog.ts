import { parseCustomOptions } from '../../lib/custom-option-builder';
import { serverAuth } from '../../lib/server-auth';
import {
  sectionOf,
  tables,
  validId,
  isPricingSetting,
  pricingEditSnapshot,
  priceEditSnapshot,
} from '../../lib/catalog-admin';
import { type Row, rowText, isRecord, records, rowKey } from './catalog-row';

export type CatalogParams = {
  section?: string;
  edit?: string;
  status?: string;
  page?: string;
  new?: string;
  q?: string;
  by?: string;
  active?: string;
  category?: string;
  sort?: string;
  product?: string;
  visibility?: string;
  lifecycle?: string;
  action?: string;
  archived?: string;
  variant?: string;
  workspace?: string;
  deleteCategory?: string;
  region?: string;
  copy?: string;
};
export type CatalogModel = Awaited<ReturnType<typeof loadCatalog>>;
export async function loadCatalog(client: Awaited<ReturnType<typeof serverAuth>>, params: CatalogParams) {
  const section = sectionOf(params.section),
    edit = typeof params.edit === 'string' ? params.edit : '',
    page = Math.max(0, Math.min(10000, /^\d{1,5}$/.test(params.page ?? '') ? Number(params.page) : 0));
  const lifecycleEnabled =
      section === 'products' && process.env.OVERBACK_PRODUCT_LIFECYCLE_ENABLED === 'true',
    archived = lifecycleEnabled && params.archived === '1';
  const categoryManagement =
    section === 'categories' && process.env.OVERBACK_CATEGORY_MANAGEMENT_ENABLED === 'true';
  const workspace = validId(params.workspace ?? '') ? params.workspace! : '',
    variantFilter = section === 'prices' && validId(params.variant ?? '') ? params.variant! : '';
  const create = params.new === '1' && !archived,
    term = typeof params.q === 'string' ? params.q.trim().slice(0, 100) : '';
  const stateFilter = params.active === 'true' || params.active === 'false' ? params.active : '',
    categoryFilter =
      (section === 'products' || section === 'prices') && validId(params.category ?? '')
        ? params.category!
        : '',
    sortName = params.sort === 'name',
    productFilter = section === 'variants' && validId(params.product ?? '') ? params.product! : '',
    filterCount =
      Number(!!stateFilter) + Number(!!categoryFilter) + Number(sortName) + Number(!!productFilter);
  const codeSearch = (section === 'products' || section === 'variants') && params.by === 'code',
    smartSearch = (section === 'products' || section === 'variants') && !codeSearch,
    regionFilter =
      (section === 'prices' || section === 'delivery') && validId(params.region ?? '') ? params.region! : '';
  const orderKey =
    sortName && ['products', 'categories', 'variants', 'regions', 'delivery'].includes(section)
      ? 'name_ar'
      : section === 'currencies'
        ? 'code'
        : section === 'rates'
          ? 'region_id'
          : section === 'prices'
            ? 'variant_id'
            : categoryManagement
              ? 'sort_order'
              : 'id';
  // Cast the exact PostgreSQL decimal before JSON serialization; JS numbers lose precision.
  const projection: string =
    section === 'rates'
      ? 'region_id,currency_code,yer_per_unit:yer_per_unit::text,rate_id,effective_at'
      : '*';
  let listing = client.from(tables[section]).select(projection).order(orderKey);
  if (term && !codeSearch && !smartSearch && ['categories', 'regions', 'delivery'].includes(section))
    listing = listing.ilike('name_ar', '%' + term.replace(/[%_\\]/g, '') + '%');
  if (stateFilter && section !== 'rates')
    listing = listing.eq(section === 'currencies' ? 'enabled' : 'active', stateFilter === 'true');
  if (lifecycleEnabled)
    listing = archived ? listing.not('archived_at', 'is', null) : listing.is('archived_at', null);
  if (categoryFilter && section === 'products') listing = listing.eq('category_id', categoryFilter);
  if (productFilter) listing = listing.eq('product_id', productFilter);
  if (variantFilter) listing = listing.eq('variant_id', variantFilter);
  if (regionFilter) listing = listing.eq('region_id', regionFilter);
  if ((sortName && orderKey === 'name_ar') || orderKey === 'sort_order') listing = listing.order('id');
  if (section === 'rates') listing = listing.order('currency_code');
  if (section === 'prices') listing = listing.order('region_id');
  const initialPricing =
    lifecycleEnabled &&
    create &&
    !edit &&
    process.env.OVERBACK_PRODUCT_OPTION_BUILDER_ENABLED === 'true' &&
    process.env.OVERBACK_PRODUCT_PRICE_MATRIX_ENABLED === 'true';
  const needsRegion = section === 'rates' || section === 'prices' || section === 'delivery' || initialPricing,
    needsCategory = section === 'products' || section === 'prices',
    needsProduct = section === 'variants',
    needsVariant = section === 'prices';
  const empty = { data: [], error: null };
  // SKU and barcode have unique indexed constraints; exact lookups preserve leading zeroes.
  const lookup =
    !(section === 'products' && (create || !!edit)) &&
    (codeSearch || smartSearch) &&
    term &&
    /^[A-Za-z0-9_-]{1,64}$/.test(term)
      ? await Promise.all([
          client.from('catalog_variants').select('id,product_id').eq('sku', term).limit(1),
          client.from('catalog_variants').select('id,product_id').eq('barcode', term).limit(1),
        ])
      : [];
  const lookupError = lookup.some((result) => !!result.error);
  const matchedIds = [
    ...new Set(
      lookup
        .flatMap((result) =>
          (result.data ?? [])
            .filter(isRecord)
            .map((row) => rowText(row, section === 'products' ? 'product_id' : 'id')),
        )
        .filter(validId),
    ),
  ];
  if (codeSearch && term && matchedIds.length && !lookupError) listing = listing.in('id', matchedIds);
  if (smartSearch && term) {
    const safe = term.replace(/[%_\\",()]/g, '').trim();
    if (matchedIds.length && safe)
      listing = listing.or('id.in.(' + matchedIds.join(',') + '),name_ar.ilike."%' + safe + '%"');
    else if (matchedIds.length) listing = listing.in('id', matchedIds);
    else if (safe) listing = listing.ilike('name_ar', '%' + safe + '%');
    else listing = listing.limit(0);
  }
  let priceSearchFailed = false,
    priceIds: string[] | null = null;
  if (section === 'prices' && term) {
    const safe = term.replace(/[%_\\]/g, '').trim();
    if (!safe) priceIds = [];
    else {
      const [productMatches, ...matches] = await Promise.all([
        client
          .from('catalog_products')
          .select('id')
          .ilike('name_ar', '%' + safe + '%')
          .limit(201),
        client
          .from('catalog_variants')
          .select('id')
          .ilike('name_ar', '%' + safe + '%')
          .limit(201),
        client.from('catalog_variants').select('id').eq('sku', term).limit(1),
        client.from('catalog_variants').select('id').eq('barcode', term).limit(1),
      ]);
      if (productMatches.data?.length && !productMatches.error && productMatches.data.length <= 200)
        matches.push(
          await client
            .from('catalog_variants')
            .select('id')
            .in(
              'product_id',
              productMatches.data.map((x) => x.id),
            )
            .limit(201),
        );
      priceSearchFailed =
        !!productMatches.error ||
        matches.some((x) => !!x.error) ||
        (productMatches.data?.length ?? 0) > 200 ||
        matches.some((x) => (x.data?.length ?? 0) > 200);
      priceIds = [
        ...new Set(matches.flatMap((x) => (x.data ?? []).map((r) => String(r.id))).filter(validId)),
      ];
    }
  }
  if (section === 'prices' && categoryFilter) {
    const productsInCategory = await client
      .from('catalog_products')
      .select('id')
      .eq('category_id', categoryFilter)
      .limit(201);
    if (productsInCategory.error || (productsInCategory.data?.length ?? 0) > 200) priceSearchFailed = true;
    const ids = (productsInCategory.data ?? []).map((r) => String(r.id)).filter(validId);
    if (!ids.length) priceIds = [];
    else {
      const scoped = await client.from('catalog_variants').select('id').in('product_id', ids).limit(201);
      if (scoped.error || (scoped.data?.length ?? 0) > 200) priceSearchFailed = true;
      const allowed = new Set((scoped.data ?? []).map((r) => String(r.id)).filter(validId));
      priceIds = priceIds === null ? [...allowed] : priceIds.filter((id) => allowed.has(id));
    }
  }
  if (priceIds?.length && !priceSearchFailed) listing = listing.in('variant_id', priceIds);

  // Metrics do not depend on the list or its search/filter results. Start them together.
  const metricsTask =
    lifecycleEnabled && !create && !edit
      ? Promise.all([
          client
            .from('catalog_products')
            .select('id', { count: 'exact', head: true })
            .is('archived_at', null)
            .eq('active', true),
          client
            .from('catalog_products')
            .select('id', { count: 'exact', head: true })
            .is('archived_at', null)
            .eq('active', false),
          client
            .from('catalog_products')
            .select('id', { count: 'exact', head: true })
            .not('archived_at', 'is', null),
        ])
      : Promise.resolve([]);
  const productEditorOnly = section === 'products' && (create || !!edit);
  // Product editor loads its selected record in parallel with category/region lookups.
  const directProduct =
    productEditorOnly && validId(edit)
      ? client.from('catalog_products').select(projection).eq('id', edit).maybeSingle()
      : null;
  const copyProduct =
    section === 'products' && create && !edit && validId(params.copy ?? '')
      ? client.from('catalog_products').select('*').eq('id', params.copy!).maybeSingle()
      : null;
  const [list, regions, categories, products, variants, metrics, productEditResult, duplicateSource] =
    await Promise.all([
      productEditorOnly ||
      (codeSearch && term && (!matchedIds.length || lookupError)) ||
      (smartSearch && !!term && !term.replace(/[%_\\",()]/g, '').trim()) ||
      (priceIds !== null && (!priceIds.length || priceSearchFailed))
        ? Promise.resolve(empty)
        : listing.range(page * 50, page * 50 + 50),
      needsRegion
        ? initialPricing
          ? client
              .from('pricing_regions')
              .select('id,name_ar,active')
              .eq('active', true)
              .order('name_ar')
              .limit(201)
          : client.from('pricing_regions').select('id,name_ar,active').order('name_ar').limit(1000)
        : Promise.resolve(empty),
      needsCategory
        ? client.from('catalog_categories').select('id,name_ar,active').order('name_ar').limit(1000)
        : Promise.resolve(empty),
      needsProduct
        ? productFilter
          ? client.from('catalog_products').select('id,name_ar,active').eq('id', productFilter)
          : client.from('catalog_products').select('id,name_ar,active').order('name_ar').limit(1000)
        : Promise.resolve(empty),
      needsVariant && (create || variantFilter || edit)
        ? variantFilter || (edit && validId(edit.split(':')[0] ?? ''))
          ? client
              .from('catalog_variants')
              .select('id,name_ar,sku,active,product_id,catalog_products(name_ar)')
              .eq('id', variantFilter || edit.split(':')[0]!)
          : client
              .from('catalog_variants')
              .select('id,name_ar,sku,active,product_id,catalog_products(name_ar)')
              .order('sku')
              .limit(1000)
        : Promise.resolve(empty),
      metricsTask,
      directProduct,
      copyProduct,
    ]);
  let failed =
    (!productEditorOnly && lookupError) ||
    priceSearchFailed ||
    !!productEditResult?.error ||
    [list, regions, categories, products, variants].some((r) => !!r.error);
  const rows = records(list.data).slice(0, 50),
    regionRows = (regions.data ?? []).filter(isRecord),
    categoryRows = (categories.data ?? []).filter(isRecord),
    productRows = (products.data ?? []).filter(isRecord);
  let variantRows: Row[] = records(variants.data);
  if (section === 'prices') {
    const missing = [...new Set(rows.map((r) => rowText(r, 'variant_id')).filter(validId))].filter(
      (id) => !variantRows.some((v) => v.id === id),
    );
    if (missing.length) {
      const related = await client
        .from('catalog_variants')
        .select('id,name_ar,sku,active,product_id,catalog_products(name_ar)')
        .in('id', missing);
      if (!related.error) variantRows = [...variantRows, ...records(related.data)];
      else failed = true;
    }
  }
  const [lastCategoryOrder, categorySummary] = await Promise.all([
    section === 'categories' && create
      ? client
          .from('catalog_categories')
          .select('sort_order')
          .order('sort_order', { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve(null),
    categoryManagement && rows.length
      ? client.rpc('overback_category_summary', { p_ids: rows.map((r) => rowText(r, 'id')) })
      : Promise.resolve(null),
  ]);
  const categoryUsage = new Map(
    (Array.isArray(categorySummary?.data) ? categorySummary.data.filter(isRecord) : []).map((r) => [
      rowText(r, 'id'),
      r,
    ]),
  );
  const usage = (r: Row) => {
    const info = categoryUsage.get(rowText(r, 'id'));
    return info
      ? rowText(info, 'product_count') + ' منتج · ' + rowText(info, 'active_count') + ' نشط'
      : 'غير متاح';
  };
  const categoryCanDelete = (r: Row) =>
    categoryManagement &&
    r.active === false &&
    categoryUsage.get(rowText(r, 'id'))?.has_dependencies === false;
  const categoryDeleteTarget =
    categoryManagement && params.deleteCategory
      ? rows.find((r) => rowText(r, 'id') === params.deleteCategory && categoryCanDelete(r))
      : undefined;
  const summariesEnabled = lifecycleEnabled && process.env.OVERBACK_PRODUCT_SUMMARY_ENABLED === 'true';
  const counts = metrics.map((m) => (!m.error && typeof m.count === 'number' ? m.count : null));
  const total =
    counts.length === 3 && counts.every((n) => n !== null)
      ? counts.reduce<number>((sum, n) => sum + (n ?? 0), 0)
      : null;
  const summaryResult =
    summariesEnabled && rows.length && !productEditorOnly
      ? await client.rpc('overback_catalog_product_summary', { p_ids: rows.map((r) => rowText(r, 'id')) })
      : null;
  const summaries = new Map(
    (Array.isArray(summaryResult?.data) ? summaryResult.data.filter(isRecord) : []).map((r) => [
      rowText(r, 'id'),
      r,
    ]),
  );
  const summaryPrice = (r: Row) => {
    const data = summaries.get(rowText(r, 'id')),
      lo = rowText(data, 'price_min'),
      hi = rowText(data, 'price_max');
    if (!data) return '—';
    if (!lo) return data.price_min === null ? 'غير مسعّر' : '—';
    return (
      Number(lo).toLocaleString('en-US') +
      (hi !== lo ? ' – ' + Number(hi).toLocaleString('en-US') : '') +
      ' ر.ي'
    );
  };
  const summaryStock = (r: Row) => {
    const data = summaries.get(rowText(r, 'id'));
    const amount = rowText(data, 'available');
    return /^\d+$/.test(amount) ? BigInt(amount).toLocaleString('en-US') : '—';
  };
  let existing = isRecord(productEditResult?.data)
    ? productEditResult.data
    : rows.find((r) => rowKey(r, section) === edit);
  if (edit && !existing && !failed && !productEditorOnly) {
    let q = client.from(tables[section]).select(projection);
    const [first, second] = edit.split(':');
    if (section === 'currencies' && ['YER', 'SAR', 'USD'].includes(edit)) q = q.eq('code', edit);
    else if (section === 'rates' && validId(first ?? '') && ['SAR', 'USD'].includes(second ?? ''))
      q = q.eq('region_id', first).eq('currency_code', second);
    else if (section === 'prices' && validId(first ?? '') && validId(second ?? ''))
      q = q.eq('variant_id', first).eq('region_id', second);
    else if (!['currencies', 'rates', 'prices'].includes(section) && validId(edit)) q = q.eq('id', edit);
    else q = q.limit(0);
    const { data, error } = await q.maybeSingle();
    if (error) failed = true;
    const record: unknown = data;
    if (isRecord(record)) existing = record;
  }
  const duplicateRow = isRecord(duplicateSource?.data) ? duplicateSource.data : undefined,
    formSource = existing ?? duplicateRow;
  const existingCustom =
    section === 'variants' &&
    existing &&
    Array.isArray(existing.custom_attributes) &&
    existing.custom_attributes.length
      ? parseCustomOptions([existing.custom_attributes])?.[0]
      : undefined;
  const editing = !!existing,
    settingSnapshot = existing && isPricingSetting(section) ? pricingEditSnapshot(section, existing) : null,
    priceSnapshot = existing && section === 'prices' ? priceEditSnapshot(existing) : null,
    canForm =
      !archived &&
      !existing?.archived_at &&
      !failed &&
      !lastCategoryOrder?.error &&
      (create || editing) &&
      (!edit || editing) &&
      (section !== 'currencies' || editing) &&
      (!editing || !isPricingSetting(section) || !!settingSnapshot) &&
      (!editing || section !== 'prices' || !!priceSnapshot);
  const listHref = '/catalog?section=' + section,
    searchable = ['products', 'categories', 'variants', 'regions', 'delivery', 'prices'].includes(section),
    pageHref = (n: number) =>
      listHref +
      '&page=' +
      n +
      (term ? '&q=' + encodeURIComponent(term) : '') +
      (codeSearch ? '&by=code' : '') +
      (stateFilter ? '&active=' + stateFilter : '') +
      (categoryFilter ? '&category=' + categoryFilter : '') +
      (sortName ? '&sort=name' : '') +
      (productFilter ? '&product=' + productFilter : '') +
      (archived ? '&archived=1' : '') +
      (variantFilter ? '&variant=' + variantFilter : '') +
      (regionFilter ? '&region=' + regionFilter : '') +
      (workspace ? '&workspace=' + workspace : '');
  const statusHref = (active: string, archive = false) =>
    listHref +
    (term ? '&q=' + encodeURIComponent(term) : '') +
    (codeSearch ? '&by=code' : '') +
    (categoryFilter ? '&category=' + categoryFilter : '') +
    (sortName ? '&sort=name' : '') +
    (active ? '&active=' + active : '') +
    (archive ? '&archived=1' : '') +
    (regionFilter ? '&region=' + regionFilter : '') +
    (workspace ? '&workspace=' + workspace : '');
  const lifecycleRequested =
    lifecycleEnabled &&
    validId(params.lifecycle ?? '') &&
    ['publish', 'unpublish', 'archive', 'restore', 'delete'].includes(params.action ?? '');
  let lifecycleTarget = lifecycleRequested
    ? rows.find((r) => rowKey(r, section) === params.lifecycle)
    : undefined;
  if (lifecycleRequested && !lifecycleTarget) {
    const found = await client
      .from('catalog_products')
      .select('id,name_ar,active,archived_at')
      .eq('id', params.lifecycle!)
      .maybeSingle();
    if (!found.error && isRecord(found.data)) lifecycleTarget = found.data;
  }
  const visibilitySupported =
    !lifecycleEnabled &&
    ['products', 'categories', 'variants', 'regions', 'delivery', 'prices'].includes(section);
  const visibilityTarget =
    visibilitySupported && typeof params.visibility === 'string'
      ? rows.find((r) => rowKey(r, section) === params.visibility && typeof r.active === 'boolean')
      : undefined;
  const recordHref = (r: Row) =>
    section === 'products' && lifecycleEnabled
      ? '/catalog/products/' + rowText(r, 'id')
      : pageHref(page) + '&edit=' + encodeURIComponent(rowKey(r, section));
  const fullEditor = section === 'products' && canForm;
  return {
    params,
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
    initialPricing,
    list,
    categorySummary,
    metrics,
    duplicateSource,
    failed,
    priceSearchFailed,
    rows,
    regionRows,
    categoryRows,
    productRows,
    variantRows,
    lastCategoryOrder,
    categoryUsage,
    usage,
    categoryCanDelete,
    categoryDeleteTarget,
    summariesEnabled,
    counts,
    total,
    summaryResult,
    summaries,
    summaryPrice,
    summaryStock,
    existing,
    formSource,
    existingCustom,
    editing,
    settingSnapshot,
    priceSnapshot,
    canForm,
    listHref,
    searchable,
    pageHref,
    statusHref,
    lifecycleTarget,
    visibilitySupported,
    visibilityTarget,
    recordHref,
    fullEditor,
  };
}
