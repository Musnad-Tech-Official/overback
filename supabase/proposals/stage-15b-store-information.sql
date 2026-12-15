-- Store-managed plain-text information pages. No default legal or commercial promises.
create table overback_private.store_page_revisions(
 id uuid primary key default gen_random_uuid(),
 slug text not null check(slug in ('about','privacy','terms','returns','delivery')),
 title text not null check(char_length(btrim(title)) between 1 and 100),
 body text not null check(char_length(btrim(body)) between 1 and 12000),
 author_id uuid not null references auth.users(id),
 created_at timestamptz not null default clock_timestamp(),
 unique(slug,id)
);
create table overback_private.store_page_drafts(
 slug text primary key,
 revision_id uuid not null,
 foreign key(slug,revision_id) references overback_private.store_page_revisions(slug,id)
);
create table public.store_information_pages(
 slug text primary key check(slug in ('about','privacy','terms','returns','delivery')),
 revision_id uuid not null,
 title text not null check(char_length(btrim(title)) between 1 and 100),
 body text not null check(char_length(btrim(body)) between 1 and 12000),
 published_at timestamptz not null default clock_timestamp(),
 foreign key(slug,revision_id) references overback_private.store_page_revisions(slug,id)
);
create table overback_private.store_page_publication_events(
 id uuid primary key default gen_random_uuid(),
 slug text not null,
 revision_id uuid not null,
 action text not null check(action in ('publish','unpublish')),
 actor_id uuid not null references auth.users(id),
 created_at timestamptz not null default clock_timestamp(),
 foreign key(slug,revision_id) references overback_private.store_page_revisions(slug,id)
);
alter table overback_private.store_page_revisions enable row level security;
alter table overback_private.store_page_drafts enable row level security;
alter table overback_private.store_page_publication_events enable row level security;
alter table public.store_information_pages enable row level security;
revoke all on overback_private.store_page_revisions,overback_private.store_page_drafts,overback_private.store_page_publication_events,public.store_information_pages from public,anon,authenticated;
grant select on public.store_information_pages to anon,authenticated;
create policy published_information_read on public.store_information_pages for select to anon,authenticated using(true);
create trigger store_page_revisions_immutable before update or delete on overback_private.store_page_revisions for each row execute function overback_private.ledger_immutable();
create trigger store_page_events_immutable before update or delete on overback_private.store_page_publication_events for each row execute function overback_private.ledger_immutable();

create function overback_private.manage_store_information(p_actor uuid,p_action text,p_slug text,p_draft uuid,p_public uuid,p_title text,p_body text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare a uuid:=auth.uid();d uuid;v uuid;r overback_private.store_page_revisions%rowtype;
begin
 if a is distinct from p_actor or not overback_private.checkout_customer() or not exists(select 1 from public.staff_memberships where user_id=a and active and role in ('owner','admin')) then
  raise exception 'store_information_access_denied' using errcode='42501';
 end if;
 if p_action is null or p_action not in ('list','save','publish','unpublish') then raise exception 'store_information_invalid_action' using errcode='22023';end if;
 if p_action<>'list' then
  if p_slug is null or p_slug not in ('about','privacy','terms','returns','delivery') then raise exception 'store_information_invalid_page' using errcode='22023';end if;
  perform pg_advisory_xact_lock(hashtextextended('overback_store_page:'||p_slug,0));
  select revision_id into d from overback_private.store_page_drafts where slug=p_slug;
  select revision_id into v from public.store_information_pages where slug=p_slug;
  if d is distinct from p_draft or v is distinct from p_public then raise exception 'store_information_stale' using errcode='22023';end if;
  if p_action='save' then
   if p_title is null or p_body is null or char_length(btrim(p_title)) not between 1 and 100 or char_length(btrim(p_body)) not between 1 and 12000 then raise exception 'store_information_invalid_content' using errcode='22023';end if;
   insert into overback_private.store_page_revisions(slug,title,body,author_id) values(p_slug,btrim(p_title),btrim(p_body),a) returning * into r;
   insert into overback_private.store_page_drafts(slug,revision_id) values(p_slug,r.id) on conflict(slug) do update set revision_id=excluded.revision_id;
  elsif p_action='publish' then
   if d is null then raise exception 'store_information_missing_draft' using errcode='22023';end if;
   if d is distinct from v then
    select * into strict r from overback_private.store_page_revisions where id=d and slug=p_slug;
    insert into public.store_information_pages(slug,revision_id,title,body) values(p_slug,d,r.title,r.body)
    on conflict(slug) do update set revision_id=excluded.revision_id,title=excluded.title,body=excluded.body,published_at=clock_timestamp();
    insert into overback_private.store_page_publication_events(slug,revision_id,action,actor_id) values(p_slug,d,'publish',a);
   end if;
  elsif v is not null then
   delete from public.store_information_pages where slug=p_slug;
   insert into overback_private.store_page_publication_events(slug,revision_id,action,actor_id) values(p_slug,v,'unpublish',a);
  end if;
 end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.slug) from (
  select draft.slug,revision.id draft_revision,revision.title,revision.body,revision.created_at updated_at,published.revision_id published_revision,published.published_at
  from overback_private.store_page_drafts draft join overback_private.store_page_revisions revision on revision.id=draft.revision_id
  left join public.store_information_pages published on published.slug=draft.slug
 )q),'[]'::jsonb);
end $fn$;
revoke all on function overback_private.manage_store_information(uuid,text,text,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function overback_private.manage_store_information(uuid,text,text,uuid,uuid,text,text) to authenticated;
create function public.overback_manage_store_information(p_actor uuid,p_action text,p_slug text default null,p_draft uuid default null,p_public uuid default null,p_title text default null,p_body text default null)
returns jsonb language sql security invoker set search_path='' as $fn$ select overback_private.manage_store_information(p_actor,p_action,p_slug,p_draft,p_public,p_title,p_body) $fn$;
revoke all on function public.overback_manage_store_information(uuid,text,text,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.overback_manage_store_information(uuid,text,text,uuid,uuid,text,text) to authenticated;
