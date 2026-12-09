-- Candidate: only a Boolean about the caller's own password; no hash is returned.
create function overback_private.own_password_capability(p_actor uuid)
returns boolean language plpgsql stable security definer set search_path='' as $fn$
declare result boolean;
begin
 if p_actor is distinct from auth.uid() or p_actor is null or coalesce(auth.jwt()->>'is_anonymous','false')<>'false' then raise exception 'password_capability_access' using errcode='42501';end if;
 select coalesce(u.encrypted_password,'')<>'' into result from auth.users u join auth.sessions s on s.user_id=u.id
 where u.id=p_actor and not u.is_anonymous and (u.banned_until is null or u.banned_until<=now()) and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now());
 if not found then raise exception 'password_capability_access' using errcode='42501';end if;
 return result;
end $fn$;
create function public.overback_own_password_capability(p_actor uuid) returns boolean language sql stable security invoker set search_path='' as $fn$ select overback_private.own_password_capability(p_actor) $fn$;
revoke all on function overback_private.own_password_capability(uuid),public.overback_own_password_capability(uuid) from public,anon,authenticated;
grant execute on function overback_private.own_password_capability(uuid),public.overback_own_password_capability(uuid) to authenticated;
