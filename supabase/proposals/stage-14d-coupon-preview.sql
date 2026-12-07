-- Explicitly approved preview only. Never authorizes a discounted reservation/order.
alter table public.promotion_campaigns add column preview_enabled boolean not null default false,
 add column preview_approved_by uuid,
 add column preview_approved_at timestamptz,
 add constraint promotion_preview_approval_check check(
 (not preview_enabled and preview_approved_by is null and preview_approved_at is null)
 or (preview_enabled and not archived and code is not null and preview_approved_by is not null and preview_approved_at is not null));
-- Existing column-level write grants do not include these new fields.
create function overback_private.invalidate_campaign_preview()
returns trigger language plpgsql security invoker set search_path='' as $fn$
begin
 if (to_jsonb(new)-array['preview_enabled','preview_approved_by','preview_approved_at']) is distinct from
    (to_jsonb(old)-array['preview_enabled','preview_approved_by','preview_approved_at']) then
  new.preview_enabled:=false;new.preview_approved_by:=null;new.preview_approved_at:=null;
 end if;
 return new;
end $fn$;
revoke all on function overback_private.invalidate_campaign_preview() from public,anon,authenticated;
create trigger invalidate_campaign_preview before update on public.promotion_campaigns
for each row execute function overback_private.invalidate_campaign_preview();
create function overback_private.set_coupon_preview(p_campaign uuid,p_enabled boolean,p_expected jsonb)
returns boolean language plpgsql security definer set search_path='' as $fn$
declare c public.promotion_campaigns%rowtype;
begin
 if not overback_private.catalog_manager() then raise exception 'promotion_access_denied' using errcode='42501';end if;
 if p_campaign is null or p_enabled is null or jsonb_typeof(p_expected) is distinct from 'object' or octet_length(p_expected::text)>10000 then raise exception 'invalid_campaign' using errcode='22023';end if;
 select * into c from public.promotion_campaigns where id=p_campaign for update;
 if not found then raise exception 'campaign_unavailable' using errcode='22023';end if;
 -- Require staff to approve the exact draft displayed, not an edited or stale draft.
 if (to_jsonb(c)-array['preview_enabled','preview_approved_by','preview_approved_at']) is distinct from p_expected then raise exception 'campaign_changed' using errcode='40001';end if;
 if p_enabled and (c.archived or c.code is null or c.ends_at<=clock_timestamp()) then raise exception 'campaign_unavailable' using errcode='22023';end if;
 if c.preview_enabled=p_enabled then return p_enabled;end if;
 update public.promotion_campaigns set preview_enabled=p_enabled,preview_approved_by=case when p_enabled then auth.uid() else null end,preview_approved_at=case when p_enabled then clock_timestamp() else null end where id=p_campaign;
 return p_enabled;
end $fn$;
create function public.overback_set_coupon_preview(p_campaign uuid,p_enabled boolean,p_expected jsonb)
returns boolean language sql security invoker set search_path='' as $fn$ select overback_private.set_coupon_preview(p_campaign,p_enabled,p_expected) $fn$;
-- Authoritative quote from the current user's own address, live catalog, stock and currency.
-- No capacity reservation, order, ledger mutation, discount activation or customer PII projection.
create function overback_private.checkout_coupon_preview(p_address uuid,p_currency text,p_lines jsonb,p_code text)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare c public.promotion_campaigns%rowtype;q jsonb;p jsonb; t timestamptz:=statement_timestamp();
begin
 if not overback_private.checkout_customer() then raise exception 'checkout_access_denied' using errcode='42501';end if;
 if p_code is null or p_code !~ '^[A-Z0-9][A-Z0-9_-]{2,31}$' then raise exception 'coupon_unavailable' using errcode='22023';end if;
 select * into c from public.promotion_campaigns where code=p_code and preview_enabled and not archived and starts_at<=t and ends_at>t;
 if not found then raise exception 'coupon_unavailable' using errcode='22023';end if;
 q:=overback_private.checkout_quote(p_address,p_currency,p_lines);
 p:=overback_private.plan_promotion(c.id,q,p_code,t);
 return jsonb_build_object('base_quote',q,'preview',p);
end $fn$;
create function public.overback_checkout_coupon_preview(p_address uuid,p_currency text,p_lines jsonb,p_code text)
returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.checkout_coupon_preview(p_address,p_currency,p_lines,p_code) $fn$;
revoke all on function overback_private.set_coupon_preview(uuid,boolean,jsonb),public.overback_set_coupon_preview(uuid,boolean,jsonb),overback_private.checkout_coupon_preview(uuid,text,jsonb,text),public.overback_checkout_coupon_preview(uuid,text,jsonb,text) from public,anon,authenticated;
grant execute on function overback_private.set_coupon_preview(uuid,boolean,jsonb),public.overback_set_coupon_preview(uuid,boolean,jsonb),overback_private.checkout_coupon_preview(uuid,text,jsonb,text),public.overback_checkout_coupon_preview(uuid,text,jsonb,text) to authenticated;
