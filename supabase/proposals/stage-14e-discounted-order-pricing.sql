-- Private monetary contract for a future discounted checkout. No order creation,
-- redemption, journal, stock or payment writes. No customer RPC exposure.
-- Build from the server base quote and its own promotion calculation, never a client net amount.
create function overback_private.discounted_order_pricing(p_campaign uuid,p_base jsonb,p_code text,p_at timestamptz)
returns jsonb language plpgsql stable security invoker set search_path='' as $fn$
declare p jsonb; factor numeric; rate numeric; pd numeric; dd numeric; py numeric; dy numeric; item jsonb; d jsonb; qty integer; net_display numeric; net_yer numeric; rows jsonb:='[]'; display_total numeric; accounting_total numeric; accounting_delivery numeric;
begin
 p:=overback_private.plan_promotion(p_campaign,p_base,p_code,p_at);
 factor:=(p->>'minor_factor')::numeric;rate:=(p_base->>'yer_per_unit')::numeric;
 pd:=(p_base->>'products_display')::numeric*factor-(p->>'products_discount_display_minor')::numeric;
 dd:=(p_base->>'delivery_display')::numeric*factor-(p->>'delivery_discount_display_minor')::numeric;
 py:=(p_base->>'products_yer')::numeric-(p->>'products_discount_yer')::numeric;
 dy:=(p_base->>'delivery_yer')::numeric-(p->>'delivery_discount_yer')::numeric;
 if py+dy<=0 or pd+dd<=0 then raise exception 'promotion_zero_total_unsupported' using errcode='22023';end if;
 -- Current refund/accounting contracts require a positive monetary value per
 -- merchandise unit. Explicitly reject free units until that lifecycle is supported.
 for item in select value from jsonb_array_elements(p_base->'lines') order by value->>'variant_id' loop
  select value into strict d from jsonb_array_elements(p->'line_discounts') where value->>'variant_id'=item->>'variant_id';
  qty:=(item->>'quantity')::integer;
  net_display:=(item->>'unit_display')::numeric*qty*factor-(d->>'discount_display_minor')::numeric;
  net_yer:=(item->>'unit_yer')::numeric*qty-(d->>'discount_yer')::numeric;
  if net_display<qty or net_yer<qty then raise exception 'promotion_free_unit_unsupported' using errcode='22023';end if;
  rows:=rows||jsonb_build_array(jsonb_build_object(
   'variant_id',item->>'variant_id','quantity',qty,
   'gross_yer',trunc((item->>'unit_yer')::numeric*qty)::text,
   'gross_display_minor',trunc((item->>'unit_display')::numeric*qty*factor)::text,
   'discount_yer',trunc((d->>'discount_yer')::numeric)::text,
   'discount_display_minor',trunc((d->>'discount_display_minor')::numeric)::text,
   'net_yer',trunc(net_yer)::text,'net_display_minor',trunc(net_display)::text));
 end loop;
 if (select sum((v->>'net_display_minor')::numeric) from jsonb_array_elements(rows) v) is distinct from pd
 or (select sum((v->>'net_yer')::numeric) from jsonb_array_elements(rows) v) is distinct from py then raise exception 'promotion_net_mismatch' using errcode='23514';end if;
 display_total:=(pd+dd)/factor;
 -- Match existing delivery journal convention: displayed settlement converted at
 -- frozen FX, with delivery rounded first; catalogue YER is a distinct amount.
 accounting_total:=round(display_total*rate,6);
 accounting_delivery:=round(dd/factor*rate,6);
 if accounting_total<=0 or accounting_total-accounting_delivery<0 or accounting_delivery<0 then raise exception 'promotion_accounting_mismatch' using errcode='23514';end if;
 return jsonb_build_object('version',1,'simulation_only',true,'campaign_id',p_campaign,'currency',p_base->>'currency','minor_factor',factor,'rate_id',p_base->'rate_id','yer_per_unit',p_base->>'yer_per_unit',
 'products_yer',trunc(py)::text,'delivery_yer',trunc(dy)::text,'total_yer',trunc(py+dy)::text,
 'products_display_minor',trunc(pd)::text,'delivery_display_minor',trunc(dd)::text,'total_display_minor',trunc(pd+dd)::text,
 'accounting_total_yer',accounting_total::text,'accounting_products_yer',(accounting_total-accounting_delivery)::text,'accounting_delivery_yer',accounting_delivery::text,'lines',rows);
end $fn$;
revoke all on function overback_private.discounted_order_pricing(uuid,jsonb,text,timestamptz) from public,anon,authenticated;

-- Deterministic cumulative allocation of exact minor units. A line need not have
-- an integral net unit price; every unit gets floor(net/qty) or one minor unit more.
-- Prefix differences conserve the frozen net even across multiple partial slices.
create function overback_private.discounted_line_slice(p_net numeric,p_quantity integer,p_previous integer,p_return integer)
returns numeric language plpgsql immutable security invoker set search_path='' as $fn$
begin
 if p_net is null or p_net not between 1 and 999999999999999999 or p_net<>trunc(p_net)
 or p_quantity is null or p_quantity not between 1 and 99 or p_net<p_quantity
 or p_previous is null or p_previous not between 0 and p_quantity
 or p_return is null or p_return not between 1 and p_quantity-p_previous then raise exception 'invalid_discounted_return_quantity' using errcode='22023';end if;
 return div(p_net*(p_previous+p_return),p_quantity)-div(p_net*p_previous,p_quantity);
end $fn$;
revoke all on function overback_private.discounted_line_slice(numeric,integer,integer,integer) from public,anon,authenticated;

-- Compute a one-return-per-order preview using a trusted frozen pricing snapshot.
-- Current stage 13 supports one return case per order. No actual return or journal.
-- Full merchandise returns may include only the original net delivery charge.
create function overback_private.discounted_refund_pricing(p_snapshot jsonb,p_lines jsonb,p_delivery boolean)
returns jsonb language plpgsql immutable security invoker set search_path='' as $fn$
declare item jsonb;l jsonb;v uuid;seen uuid[]:='{}';qty integer;factor numeric;rate numeric;net_display numeric:=0;net_yer numeric:=0;whole boolean; delivery_minor numeric:=0;delivery_yer numeric:=0;amount numeric;accounted numeric;
begin
 if jsonb_typeof(p_snapshot) is distinct from 'object' or p_snapshot->>'version' is distinct from '1' or p_snapshot->>'simulation_only' is distinct from 'true'
 or jsonb_typeof(p_snapshot->'lines') is distinct from 'array' or jsonb_typeof(p_lines) is distinct from 'array' or p_delivery is null then raise exception 'invalid_discounted_refund' using errcode='22023';end if;
 if jsonb_array_length(p_lines) not between 1 and 30 or octet_length(p_lines::text)>10000 then raise exception 'invalid_discounted_refund' using errcode='22023';end if;
 factor:=(p_snapshot->>'minor_factor')::numeric;rate:=(p_snapshot->>'yer_per_unit')::numeric;
 if factor is null or factor not in (1,100) or rate is null or rate<=0 then raise exception 'invalid_discounted_refund' using errcode='22023';end if;
 whole:=jsonb_array_length(p_lines)=jsonb_array_length(p_snapshot->'lines');
 for item in select value from jsonb_array_elements(p_lines) loop
  if jsonb_typeof(item) is distinct from 'object' or not (item ?& array['variant_id','quantity']) or (select count(*) from jsonb_object_keys(item))<>2 or coalesce(item->>'quantity','') !~ '^[1-9][0-9]?$' then raise exception 'invalid_discounted_refund_line' using errcode='22023';end if;
  v:=(item->>'variant_id')::uuid;qty:=(item->>'quantity')::integer;
  if v is null or v=any(seen) then raise exception 'invalid_discounted_refund_line' using errcode='22023';end if;
  seen:=array_append(seen,v);
  select value into l from jsonb_array_elements(p_snapshot->'lines') where value->>'variant_id'=v::text;
  if not found then raise exception 'invalid_discounted_refund_line' using errcode='22023';end if;
  whole:=whole and qty=(l->>'quantity')::integer;
  net_display:=net_display+overback_private.discounted_line_slice((l->>'net_display_minor')::numeric,(l->>'quantity')::integer,0,qty);
  net_yer:=net_yer+overback_private.discounted_line_slice((l->>'net_yer')::numeric,(l->>'quantity')::integer,0,qty);
 end loop;
 if p_delivery and not whole then raise exception 'partial_delivery_refund_unsupported' using errcode='22023';end if;
 if p_delivery then delivery_minor:=(p_snapshot->>'delivery_display_minor')::numeric;delivery_yer:=(p_snapshot->>'delivery_yer')::numeric;end if;
 amount:=(net_display+delivery_minor)/factor;accounted:=round(amount*rate,6);
 if amount<=0 or accounted<=0 or net_display+delivery_minor>(p_snapshot->>'total_display_minor')::numeric or net_yer+delivery_yer>(p_snapshot->>'total_yer')::numeric or accounted>(p_snapshot->>'accounting_total_yer')::numeric then raise exception 'discounted_refund_exceeds_payment' using errcode='22023';end if;
 -- Full product-only refund may round one micro-YER differently from allocated
 -- product revenue. Fail closed pending explicit rounding policy, never over-refund.
 if not p_delivery and accounted>(p_snapshot->>'accounting_products_yer')::numeric then raise exception 'discounted_refund_rounding_unsupported' using errcode='22023';end if;
 return jsonb_build_object('simulation_only',true,'full_merchandise',whole,'includes_delivery',p_delivery,
 'refund_display_minor',trunc(net_display+delivery_minor)::text,'refund_catalog_yer',trunc(net_yer+delivery_yer)::text,'refund_accounting_yer',accounted::text);
end $fn$;
revoke all on function overback_private.discounted_refund_pricing(jsonb,jsonb,boolean) from public,anon,authenticated;
