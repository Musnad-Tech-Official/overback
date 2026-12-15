-- Restore an archived campaign to an unapproved draft only.
-- Preserve historical usage/holds/redemptions. Never reactivate preview or live approvals.
create function overback_private.restore_promotion_draft(p_campaign uuid,p_expected jsonb)
returns text language plpgsql volatile security definer set search_path='' as $fn$
declare c public.promotion_campaigns%rowtype;
begin
 if not overback_private.catalog_manager() then raise exception 'promotion_access_denied' using errcode='42501';end if;
 if p_campaign is null or jsonb_typeof(p_expected) is distinct from 'object' or octet_length(p_expected::text)>10000 then raise exception 'invalid_campaign' using errcode='22023';end if;
 select * into c from public.promotion_campaigns where id=p_campaign for update;
 if not found then return 'missing';end if;
 if not c.archived then return 'stale';end if;
 if to_jsonb(c) is distinct from p_expected then return 'stale';end if;
 update public.promotion_campaigns set archived=false,preview_enabled=false,preview_approved_by=null,preview_approved_at=null where id=c.id;
 return 'restored';
end $fn$;
create function public.overback_restore_promotion_draft(p_campaign uuid,p_expected jsonb)
returns text language sql volatile security invoker set search_path='' as $fn$
 select overback_private.restore_promotion_draft(p_campaign,p_expected)
$fn$;
revoke all on function overback_private.restore_promotion_draft(uuid,jsonb),public.overback_restore_promotion_draft(uuid,jsonb) from public,anon,authenticated;
grant execute on function overback_private.restore_promotion_draft(uuid,jsonb),public.overback_restore_promotion_draft(uuid,jsonb) to authenticated;
