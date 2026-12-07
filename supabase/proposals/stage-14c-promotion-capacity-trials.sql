-- Shadow capacity only: no production activation, no public RPC, no redemption.
-- A promotion trial can be associated with one existing unconverted checkout hold.
create table overback_private.promotion_capacity_trials(
 hold_id uuid primary key references overback_private.checkout_holds(id) on delete restrict,
 campaign_id uuid not null references public.promotion_campaigns(id) on delete restrict,
 customer_id uuid not null references auth.users(id) on delete restrict,
 code_snapshot text,
 plan jsonb not null check(jsonb_typeof(plan)='object' and plan->>'simulation_only'='true'),
 created_at timestamptz not null,
 expires_at timestamptz not null check(expires_at>created_at)
);
alter table overback_private.promotion_capacity_trials enable row level security;
revoke all on overback_private.promotion_capacity_trials from public,anon,authenticated;
create index promotion_capacity_campaign_idx on overback_private.promotion_capacity_trials(campaign_id,customer_id,expires_at);

create function overback_private.trial_promotion_capacity(p_customer uuid,p_hold uuid,p_campaign uuid,p_code text)
returns jsonb language plpgsql volatile security invoker set search_path='' as $fn$
declare h overback_private.checkout_holds%rowtype; c public.promotion_campaigns%rowtype;
 old_trial overback_private.promotion_capacity_trials%rowtype; at_time timestamptz; until_at timestamptz;
 total_uses bigint; own_uses bigint; planned jsonb;
begin
 if current_setting('transaction_isolation')<>'read committed' then raise exception 'promotion_requires_read_committed' using errcode='25000';end if;
 if p_customer is null or p_hold is null or p_campaign is null or (p_code is not null and p_code !~ '^[A-Z0-9][A-Z0-9_-]{2,31}$') then raise exception 'invalid_promotion_trial' using errcode='22023';end if;
 -- Same customer mutex as checkout, then hold row, then campaign row.
 perform pg_advisory_xact_lock(hashtextextended(p_customer::text,847201));
 select * into h from overback_private.checkout_holds where id=p_hold and user_id=p_customer for update;
 if not found or h.released_at is not null or h.converted_at is not null or h.expires_at<=clock_timestamp() then raise exception 'hold_unavailable' using errcode='22023';end if;
 select * into c from public.promotion_campaigns where id=p_campaign for update;
 if not found then raise exception 'promotion_unavailable' using errcode='22023';end if;
 at_time:=clock_timestamp();
 if h.expires_at<=at_time then raise exception 'hold_unavailable' using errcode='22023';end if;
 select * into old_trial from overback_private.promotion_capacity_trials where hold_id=p_hold;
 if found then
  if old_trial.campaign_id<>p_campaign or old_trial.code_snapshot is distinct from p_code or old_trial.customer_id<>p_customer or old_trial.expires_at<=at_time then raise exception 'promotion_trial_conflict' using errcode='22023';end if;
  return old_trial.plan;
 end if;
 planned:=overback_private.plan_promotion(p_campaign,h.quote,p_code,at_time);
 until_at:=least(h.expires_at,c.ends_at);
 if until_at<=at_time then raise exception 'promotion_unavailable' using errcode='22023';end if;
 -- Campaign row lock serializes capacity checks among all customers. The count
 -- intentionally tracks temporary shadow capacity only; no completed orders are counted.
 select count(*),count(*) filter(where t.customer_id=p_customer) into total_uses,own_uses
 from overback_private.promotion_capacity_trials t join overback_private.checkout_holds held on held.id=t.hold_id
 where t.campaign_id=p_campaign and t.expires_at>at_time and held.expires_at>at_time and held.released_at is null and held.converted_at is null;
 if (c.max_uses is not null and total_uses>=c.max_uses) or (c.max_per_customer is not null and own_uses>=c.max_per_customer) then raise exception 'promotion_capacity_exhausted' using errcode='22023';end if;
 planned:=planned||jsonb_build_object('trial_expires_at',until_at);
 insert into overback_private.promotion_capacity_trials(hold_id,campaign_id,customer_id,code_snapshot,plan,created_at,expires_at)
 values(p_hold,p_campaign,p_customer,p_code,planned,at_time,until_at);
 return planned;
end $fn$;
revoke all on function overback_private.trial_promotion_capacity(uuid,uuid,uuid,text) from public,anon,authenticated;
