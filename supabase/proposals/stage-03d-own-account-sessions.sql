-- Candidate: own session inventory only. No raw IP, user agent, tokens or mutation of managed Auth tables.
create function overback_private.own_account_sessions(p_actor uuid,p_page integer)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare actor uuid:=auth.uid();sid text:=auth.jwt()->>'session_id';
begin
 if actor is null or p_actor is distinct from actor or coalesce(auth.jwt()->>'is_anonymous','false')<>'false' or not exists(
 select 1 from auth.sessions s join auth.users u on u.id=s.user_id where s.user_id=actor and s.id::text=sid and (s.not_after is null or s.not_after>now()) and not u.is_anonymous and (u.banned_until is null or u.banned_until<=now())
 ) then raise exception 'account_sessions_access' using errcode='42501';end if;
 if p_page is null or p_page not between 0 and 1000 then raise exception 'invalid_session_page' using errcode='22023';end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.current desc,q.updated_at desc nulls last,q.id) from (
 select s.id,(s.id::text=sid) as current,s.created_at,s.updated_at,
 case when s.user_agent ilike '%Android%' then 'android' when s.user_agent ilike '%iPhone%' or s.user_agent ilike '%iPad%' then 'ios' when s.user_agent ilike '%Windows%' then 'windows' when s.user_agent ilike '%Macintosh%' or s.user_agent ilike '%Mac OS%' then 'mac' when s.user_agent ilike '%Linux%' then 'linux' else 'unknown' end as platform
 from auth.sessions s where s.user_id=actor and (s.not_after is null or s.not_after>now())
 order by (s.id::text=sid) desc,s.updated_at desc nulls last,s.id limit 21 offset p_page*20
 )q),'[]'::jsonb);
end $fn$;
revoke all on function overback_private.own_account_sessions(uuid,integer) from public,anon,authenticated;
grant execute on function overback_private.own_account_sessions(uuid,integer) to authenticated;
create function public.overback_own_account_sessions(p_actor uuid,p_page integer)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.own_account_sessions(p_actor,p_page) $fn$;
revoke all on function public.overback_own_account_sessions(uuid,integer) from public,anon,authenticated;
grant execute on function public.overback_own_account_sessions(uuid,integer) to authenticated;
