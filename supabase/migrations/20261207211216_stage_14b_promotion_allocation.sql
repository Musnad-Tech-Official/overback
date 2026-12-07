-- Candidate only: no client grants, no order/hold/ledger mutation, no activation.
-- Exact integer largest-remainder split, stable tie break by variant UUID.
create function overback_private.allocate_promotion_minor(p_weights jsonb,p_discount numeric)
returns jsonb language plpgsql immutable security invoker set search_path='' as $fn$
declare total numeric; result jsonb;
begin
 if jsonb_typeof(p_weights) is distinct from 'array' or p_discount is null or not (p_discount between 0 and 999999999999999999) or p_discount<>trunc(p_discount) then raise exception 'invalid_allocation' using errcode='22023';end if;
 if jsonb_array_length(p_weights) not between 1 and 30 or octet_length(p_weights::text)>10000 then raise exception 'invalid_allocation' using errcode='22023';end if;
 if exists(select 1 from jsonb_array_elements(p_weights) x where jsonb_typeof(x) is distinct from 'object' or coalesce(x->>'id','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or coalesce(x->>'weight','') !~ '^[0-9]{1,18}$') then raise exception 'invalid_allocation' using errcode='22023';end if;
 if (select count(distinct x->>'id') from jsonb_array_elements(p_weights) x)<>jsonb_array_length(p_weights) then raise exception 'duplicate_allocation' using errcode='22023';end if;
 select sum((x->>'weight')::numeric) into total from jsonb_array_elements(p_weights) x;
 if p_discount>total then raise exception 'discount_exceeds_total' using errcode='22023';end if;
 with weights as (select x->>'id' as id,(x->>'weight')::numeric as weight from jsonb_array_elements(p_weights) x),
 fractions as (select id,weight,case when total=0 then 0 else div(weight*p_discount,total) end as base,case when total=0 then 0 else mod(weight*p_discount,total) end as rem from weights),
 ranked as (select *,row_number() over(order by rem desc,id asc) as rn,sum(base) over() as assigned from fractions)
 select jsonb_agg(jsonb_build_object('id',id,'discount',(base+case when rn<=p_discount-assigned then 1 else 0 end)::text) order by id) into result from ranked;
 return result;
end $fn$;
revoke all on function overback_private.allocate_promotion_minor(jsonb,numeric) from public,anon,authenticated;

-- Simulation of a single draft against a server-generated base quote.
-- Nothing from this result is accepted by existing reserve_checkout/order RPCs.
create function overback_private.plan_promotion(p_campaign uuid,p_quote jsonb,p_code text,p_at timestamptz)
returns jsonb language plpgsql stable security invoker set search_path='' as $fn$
declare c public.promotion_campaigns%rowtype; cur text; factor numeric; rate numeric;
 products numeric; delivery numeric; pd numeric; dd numeric; line_yer jsonb; line_display jsonb; sy numeric; sd numeric;
 dy numeric; ddy numeric; dm numeric; ddm numeric; ay jsonb; ad jsonb; allocations jsonb;
begin
 select * into c from public.promotion_campaigns where id=p_campaign;
 if not found or c.archived or p_at is null or not isfinite(p_at) or p_at<c.starts_at or p_at>=c.ends_at or c.code is distinct from p_code then raise exception 'promotion_unavailable' using errcode='22023';end if;
 if jsonb_typeof(p_quote) is distinct from 'object' or jsonb_typeof(p_quote->'lines') is distinct from 'array' or p_quote->>'reserved' is distinct from 'false' then raise exception 'invalid_base_quote' using errcode='22023';end if;
 if jsonb_array_length(p_quote->'lines') not between 1 and 30 or octet_length(p_quote::text)>20000 then raise exception 'invalid_base_quote' using errcode='22023';end if;
 if c.region_id is not null and c.region_id::text is distinct from p_quote->>'region_id' then raise exception 'promotion_unavailable' using errcode='22023';end if;
 cur:=p_quote->>'currency';if cur is null or cur not in ('YER','SAR','USD') then raise exception 'invalid_base_quote' using errcode='22023';end if;
 factor:=case when cur='YER' then 1 else 100 end;
 rate:=(p_quote->>'yer_per_unit')::numeric;
 products:=(p_quote->>'products_yer')::numeric;delivery:=(p_quote->>'delivery_yer')::numeric;
 pd:=(p_quote->>'products_display')::numeric*factor;dd:=(p_quote->>'delivery_display')::numeric*factor;
 if rate is null or not (rate>0 and rate<=999999999999) or (cur='YER' and rate<>1) or products is null or delivery is null or pd is null or dd is null
 or not (pd between 0 and 999999999999999999) or not (dd between 0 and 999999999999999999) or pd<>trunc(pd) or dd<>trunc(dd)
 or (p_quote->>'total_yer')::numeric is distinct from products+delivery or (p_quote->>'total_display')::numeric*factor is distinct from pd+dd
 or (cur='YER' and (pd<>products or dd<>delivery)) then raise exception 'invalid_base_quote' using errcode='22023';end if;
 if products<c.minimum_yer then raise exception 'promotion_unavailable' using errcode='22023';end if;
 if exists(select 1 from jsonb_array_elements(p_quote->'lines') x where jsonb_typeof(x) is distinct from 'object' or coalesce(x->>'quantity','') !~ '^[1-9][0-9]?$' or coalesce(x->>'unit_yer','') !~ '^[0-9]{1,16}$' or coalesce(x->>'unit_display','') !~ '^[0-9]{1,16}([.][0-9]{1,2})?$') then raise exception 'invalid_base_quote' using errcode='22023';end if;
 select jsonb_agg(jsonb_build_object('id',x->>'variant_id','weight',trunc((x->>'unit_yer')::numeric*(x->>'quantity')::numeric)::text)),
 jsonb_agg(jsonb_build_object('id',x->>'variant_id','weight',trunc((x->>'unit_display')::numeric*(x->>'quantity')::numeric*factor)::text)),
 sum((x->>'unit_yer')::numeric*(x->>'quantity')::numeric),sum((x->>'unit_display')::numeric*(x->>'quantity')::numeric*factor)
 into line_yer,line_display,sy,sd from jsonb_array_elements(p_quote->'lines') x;
 if sy is distinct from products or sd is distinct from pd then raise exception 'invalid_base_quote' using errcode='22023';end if;
 dy:=case when c.kind='free_delivery' then 0 else overback_private.promotion_discount_yer(c.kind,c.amount,products,delivery) end;
 ddy:=case when c.kind='free_delivery' then overback_private.promotion_discount_yer(c.kind,c.amount,products,delivery) else 0 end;
 -- Full product discounts must zero the displayed total despite per-unit FX rounding.
 dm:=case when dy=products then pd else least(pd,round(dy/rate*factor)) end;
 ddm:=case when c.kind='free_delivery' then dd else 0 end;
 ay:=overback_private.allocate_promotion_minor(line_yer,dy);
 ad:=overback_private.allocate_promotion_minor(line_display,dm);
 select jsonb_agg(jsonb_build_object('variant_id',y->>'id','discount_yer',y->>'discount','discount_display_minor',d->>'discount') order by y->>'id')
 into allocations from jsonb_array_elements(ay) y join jsonb_array_elements(ad) d on y->>'id'=d->>'id';
 return jsonb_build_object('simulation_only',true,'campaign_id',c.id,'campaign_kind',c.kind,'campaign_amount',c.amount::text,'currency',cur,'minor_factor',factor,
 'products_discount_yer',dy::text,'delivery_discount_yer',ddy::text,'products_discount_display_minor',dm::text,'delivery_discount_display_minor',ddm::text,
 'net_total_yer',(products+delivery-dy-ddy)::text,'net_total_display_minor',(pd+dd-dm-ddm)::text,'line_discounts',allocations);
end $fn$;
revoke all on function overback_private.plan_promotion(uuid,jsonb,text,timestamptz) from public,anon,authenticated;
