-- Public logos only. The receipt bucket remains private.
alter table public.payment_destinations add column logo_path text
 check(logo_path is null or logo_path ~ '^payment-logos/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](webp|jpg|png)$');
grant insert(logo_path),update(logo_path) on public.payment_destinations to authenticated;
create policy payment_logo_staff_insert on storage.objects for insert to authenticated with check (
 bucket_id='catalog-media' and (select overback_private.payment_manager())
 and name ~ '^payment-logos/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](webp|jpg|png)$'
);
create function overback_private.validate_payment_logo()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if new.logo_path is not null and not exists(select 1 from storage.objects o where o.bucket_id='catalog-media' and o.name=new.logo_path) then
  raise exception 'payment_logo_missing' using errcode='23514';
 end if;
 return new;
end $fn$;
revoke all on function overback_private.validate_payment_logo() from public,anon,authenticated;
create trigger payment_logo_exists before insert or update of logo_path on public.payment_destinations for each row execute function overback_private.validate_payment_logo();
create function overback_private.snapshot_payment_logo()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare p text;
begin
 select logo_path into p from public.payment_destinations where id=new.destination_id;
 new.destination_snapshot:=new.destination_snapshot-'logo_path';
 if p is not null then new.destination_snapshot:=new.destination_snapshot||jsonb_build_object('logo_path',p);end if;
 return new;
end $fn$;
revoke all on function overback_private.snapshot_payment_logo() from public,anon,authenticated;
create trigger order_transfer_logo_snapshot before insert on public.order_transfers for each row execute function overback_private.snapshot_payment_logo();
