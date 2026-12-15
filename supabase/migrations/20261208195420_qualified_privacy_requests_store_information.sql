-- Request/review only. Does not erase identity or financial records.
create table overback_private.account_deletion_requests(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 state text not null default 'requested' check(state in ('requested','reviewing','cancelled')),
 requested_at timestamptz not null default now(),
 reviewed_at timestamptz,
 reviewed_by uuid,
 cancelled_at timestamptz,
 check((reviewed_at is null)=(reviewed_by is null)),
 check((state='cancelled')=(cancelled_at is not null)),
 check(state<>'reviewing' or reviewed_at is not null)
);
alter table overback_private.account_deletion_requests enable row level security;
revoke all on overback_private.account_deletion_requests from public,anon,authenticated;
create unique index account_deletion_one_open on overback_private.account_deletion_requests(user_id) where state in ('requested','reviewing');
create index account_deletion_own on overback_private.account_deletion_requests(user_id,requested_at desc,id);
create index account_deletion_queue on overback_private.account_deletion_requests(requested_at,id) where state in ('requested','reviewing');
create function overback_private.account_deletion(p_action text,p_expected_actor uuid,p_request uuid,p_page integer)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); r overback_private.account_deletion_requests%rowtype;
begin
 if actor is null or p_expected_actor is distinct from actor or coalesce(auth.jwt()->>'is_anonymous','false')<>'false' or not exists(
  select 1 from auth.sessions s join auth.users u on u.id=s.user_id
  where s.user_id=actor and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now())
  and u.email_confirmed_at is not null and not u.is_anonymous and (u.banned_until is null or u.banned_until<=now())
 ) then raise exception 'account_deletion_access' using errcode='42501';end if;
 if p_action in ('state','request','cancel') then
  if p_action<>'state' then
   lock table public.staff_memberships in share mode;
   perform pg_advisory_xact_lock(hashtextextended('overback_account_deletion:'||actor::text,0));
  end if;
  if exists(select 1 from public.staff_memberships where user_id=actor) or exists(select 1 from overback_private.staff_applications where user_id=actor and status in ('pending','approved')) then
   return jsonb_build_object('state','staff','id',null,'requested_at',null);
  end if;
  if p_action='request' then
   if not exists(select 1 from overback_private.account_deletion_requests where user_id=actor and state in ('requested','reviewing')) and
    (select count(*) from overback_private.account_deletion_requests where user_id=actor and requested_at>now()-interval '24 hours')>=5 then
    raise exception 'account_deletion_request_limit' using errcode='22023';
   end if;
   insert into overback_private.account_deletion_requests(user_id) values(actor)
   on conflict(user_id) where state in ('requested','reviewing') do nothing;
  elsif p_action='cancel' then
   if p_request is null then raise exception 'invalid_request' using errcode='22023';end if;
   update overback_private.account_deletion_requests set state='cancelled',cancelled_at=now()
    where id=p_request and user_id=actor and state in ('requested','reviewing');
   if not found and not exists(select 1 from overback_private.account_deletion_requests where id=p_request and user_id=actor and state='cancelled') then
    raise exception 'request_not_available' using errcode='22023';
   end if;
  end if;
  select * into r from overback_private.account_deletion_requests where user_id=actor order by (state in ('requested','reviewing')) desc,requested_at desc,id desc limit 1;
  return jsonb_build_object('state',coalesce(r.state,'none'),'id',r.id,'requested_at',r.requested_at);
 end if;
 perform 1 from public.staff_memberships where user_id=actor and active and role='owner' for share;
 if not found then raise exception 'account_deletion_access' using errcode='42501';end if;
 if p_action='list' then
  if p_page is null or p_page not between 0 and 1000 then raise exception 'invalid_page' using errcode='22023';end if;
  return coalesce((select jsonb_agg(to_jsonb(q) order by q.requested_at,q.id) from (
   select d.id,d.user_id,d.state,d.requested_at,u.email,
    exists(select 1 from public.customer_orders o where o.customer_id=d.user_id) as has_orders,
    exists(select 1 from overback_private.checkout_holds h where h.user_id=d.user_id) as has_holds,
    (exists(select 1 from public.staff_memberships m where m.user_id=d.user_id) or exists(select 1 from overback_private.staff_applications a where a.user_id=d.user_id and a.status in ('pending','approved'))) as staff_account
   from overback_private.account_deletion_requests d join auth.users u on u.id=d.user_id
   where d.state in ('requested','reviewing') order by d.requested_at,d.id limit 21 offset p_page*20
  )q),'[]'::jsonb);
 end if;
 if p_action is distinct from 'review' or p_request is null then raise exception 'invalid_action' using errcode='22023';end if;
 select * into r from overback_private.account_deletion_requests where id=p_request for update;
 if not found or r.state='cancelled' then raise exception 'request_not_available' using errcode='22023';end if;
 if r.state='requested' then update overback_private.account_deletion_requests set state='reviewing',reviewed_at=now(),reviewed_by=actor where id=r.id;end if;
 return jsonb_build_object('state','reviewing');
end $fn$;
revoke all on function overback_private.account_deletion(text,uuid,uuid,integer) from public,anon,authenticated;
grant execute on function overback_private.account_deletion(text,uuid,uuid,integer) to authenticated;
create function public.overback_account_deletion(p_action text,p_expected_actor uuid,p_request uuid default null,p_page integer default 0)
returns jsonb language sql security invoker set search_path='' as $fn$ select overback_private.account_deletion(p_action,p_expected_actor,p_request,p_page) $fn$;
revoke all on function public.overback_account_deletion(text,uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.overback_account_deletion(text,uuid,uuid,integer) to authenticated;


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
