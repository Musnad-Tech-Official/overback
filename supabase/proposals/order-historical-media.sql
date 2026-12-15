-- Candidate only. Configure the exact project public Storage origin in the
-- deployment transaction after qualification. No remote URL fetch or historical backfill.
create table overback_private.order_media_config(
 singleton boolean primary key default true check(singleton),
 public_origin text not null check(public_origin ~ '^https://[a-z0-9.-]+$')
);
alter table overback_private.order_media_config enable row level security;
revoke all on overback_private.order_media_config from public,anon,authenticated;
alter table public.customer_order_lines add column historical_image_path text
 check(historical_image_path is null or historical_image_path ~ '^products/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg|png)$');
-- Keep object identity private, not an externally supplied or mutable image URL.
create table overback_private.order_media_retention(
 order_id uuid not null,variant_id uuid not null,object_id uuid not null,
 object_path text not null, captured_at timestamptz not null default clock_timestamp(),
 primary key(order_id,variant_id),
 foreign key(order_id,variant_id) references public.customer_order_lines(order_id,variant_id) on delete restrict
);
alter table overback_private.order_media_retention enable row level security;
revoke all on overback_private.order_media_retention from public,anon,authenticated;
create index order_media_retention_path_idx on overback_private.order_media_retention(object_path);
create function overback_private.capture_order_image_path()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare origin text;url text;path text;prefix text;
begin
 new.historical_image_path:=null;
 select public_origin into origin from overback_private.order_media_config where singleton;
 if origin is null then return new;end if;
 select p.image_url into url from public.catalog_variants v join public.catalog_products p on p.id=v.product_id where v.id=new.variant_id;
 prefix:=origin||'/storage/v1/object/public/catalog-media/';
 if url is null or left(url,length(prefix))<>prefix then return new;end if;
 path:=substr(url,length(prefix)+1);
 if path ~ '^products/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg|png)$'
 and exists(select 1 from storage.objects s where s.bucket_id='catalog-media' and s.name=path)
 then new.historical_image_path:=path;end if;
 return new;
end $fn$;
create function overback_private.retain_order_image()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare object_id uuid;
begin
 if new.historical_image_path is null then return new;end if;
 select s.id into strict object_id from storage.objects s where s.bucket_id='catalog-media' and s.name=new.historical_image_path;
 insert into overback_private.order_media_retention(order_id,variant_id,object_id,object_path)
 values(new.order_id,new.variant_id,object_id,new.historical_image_path);
 return new;
end $fn$;
create function overback_private.prevent_order_image_change()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if new.historical_image_path is distinct from old.historical_image_path then raise exception 'order_image_immutable' using errcode='22023';end if;
 return new;
end $fn$;
create trigger capture_order_image_path before insert on public.customer_order_lines for each row execute function overback_private.capture_order_image_path();
create trigger retain_order_image after insert on public.customer_order_lines for each row execute function overback_private.retain_order_image();
create trigger prevent_order_image_change before update on public.customer_order_lines for each row execute function overback_private.prevent_order_image_change();
revoke all on function overback_private.capture_order_image_path(),overback_private.retain_order_image(),overback_private.prevent_order_image_change() from public,anon,authenticated;
-- Privileged cleanup must exclude every path in order_media_retention, as well
-- as current catalog references. No client cleanup and no SQL storage deletion.
-- Existing order RLS controls access to historical_image_path.
