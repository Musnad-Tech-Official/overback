-- Additive optional attributes. Existing variant names, SKU, stock and prices untouched.
alter table public.catalog_variants
 add column color_ar text check(color_ar is null or char_length(btrim(color_ar)) between 1 and 80),
 add column size_ar text check(size_ar is null or char_length(btrim(size_ar)) between 1 and 80),
 add column capacity_ar text check(capacity_ar is null or char_length(btrim(capacity_ar)) between 1 and 80),
 add column material_ar text check(material_ar is null or char_length(btrim(material_ar)) between 1 and 80);
grant insert(color_ar,size_ar,capacity_ar,material_ar),update(color_ar,size_ar,capacity_ar,material_ar) on public.catalog_variants to authenticated;
-- Existing catalog_staff_insert/update and catalog_variant_public policies continue to apply.
