-- Public marketing/catalog media only; never use this bucket for receipts or personal documents.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('catalog-media','catalog-media',true,1048576,array['image/webp','image/jpeg','image/png']);
create policy catalog_media_staff_insert on storage.objects for insert to authenticated with check (
 bucket_id='catalog-media' and (select overback_private.catalog_manager())
 and name ~ '^(products|categories|banners)/[0-9a-f-]{36}\.(webp|jpg|png)$'
);
-- Immutable object paths, no client list, overwrite or delete grant.
alter table public.catalog_categories add column image_url text check(image_url is null or (char_length(image_url)<=2048 and image_url ~ '^https://[^[:space:]@]+(/[^[:space:]]*)?$'));
grant insert(image_url),update(image_url) on public.catalog_categories to authenticated;
