-- Candidate after store information migration. Only explicitly saved public contact details.
create table public.store_public_preferences(
 singleton boolean primary key default true check(singleton),
 revision uuid not null default gen_random_uuid(),
 page_order text[] not null default array['about','terms','privacy','returns','delivery'] check(cardinality(page_order)=5 and page_order @> array['about','privacy','terms','returns','delivery'] and page_order <@ array['about','privacy','terms','returns','delivery'] and array_position(page_order,null) is null),
 contact_email text check(contact_email is null or (char_length(contact_email)<=254 and contact_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')),
 contact_phone text check(contact_phone is null or contact_phone ~ '^[+][1-9][0-9]{6,14}$'),
 updated_at timestamptz not null default clock_timestamp()
);
insert into public.store_public_preferences(singleton) values(true);
alter table public.store_public_preferences enable row level security;
revoke all on public.store_public_preferences from public,anon,authenticated;
grant select on public.store_public_preferences to anon,authenticated;
create policy store_public_preferences_read on public.store_public_preferences for select to anon,authenticated using(singleton);
create function overback_private.save_store_public_preferences(p_actor uuid,p_revision uuid,p_order text[],p_email text,p_phone text)
returns uuid language plpgsql security definer set search_path='' as $fn$
declare updated uuid;
begin
 if auth.uid() is null or auth.uid() is distinct from p_actor or not overback_private.checkout_customer() or not exists(select 1 from public.staff_memberships where user_id=auth.uid() and active and role in ('owner','admin')) then raise exception 'store_information_access_denied' using errcode='42501';end if;
 update public.store_public_preferences set page_order=p_order,contact_email=nullif(btrim(p_email),''),contact_phone=nullif(btrim(p_phone),''),revision=gen_random_uuid(),updated_at=clock_timestamp()
 where singleton and revision=p_revision returning revision into updated;
 if not found then raise exception 'store_information_stale' using errcode='22023';end if;
 return updated;
end $fn$;
create function public.overback_save_store_public_preferences(p_actor uuid,p_revision uuid,p_order text[],p_email text,p_phone text)
returns uuid language sql security invoker set search_path='' as $fn$ select overback_private.save_store_public_preferences(p_actor,p_revision,p_order,p_email,p_phone) $fn$;
revoke all on function overback_private.save_store_public_preferences(uuid,uuid,text[],text,text),public.overback_save_store_public_preferences(uuid,uuid,text[],text,text) from public,anon,authenticated;
grant execute on function overback_private.save_store_public_preferences(uuid,uuid,text[],text,text),public.overback_save_store_public_preferences(uuid,uuid,text[],text,text) to authenticated;
