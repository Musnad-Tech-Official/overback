-- Local-only 11C2 rollback tests. The preceding inventory fixture installed the local cutover.
reset role;
create temporary table qa_transfer_accounting(currency_code text primary key,destination_id uuid not null,account_id uuid not null,order_id uuid);
grant select,update on qa_transfer_accounting to authenticated;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $$declare cur text; a uuid; d uuid;begin
 foreach cur in array array['YER','SAR'] loop
  a:=gen_random_uuid();
  insert into public.payment_destinations(kind,provider,beneficiary,account_number,currency_code,active) values('wallet','QA 11C2','QA merchant','QA-11C2-'||cur,cur,true) returning id into d;
  perform public.overback_register_finance_subaccount(a,'wallet','QA transfer '||cur,'qa-11c2-'||cur,cur,null);
  insert into qa_transfer_accounting values(cur,d,a,null);
 end loop;
end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare a uuid; q jsonb; r jsonb; o uuid; d uuid; lines jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 select id into strict a from public.customer_addresses where active;
 select destination_id into strict d from qa_transfer_accounting where currency_code='YER';
 q:=public.overback_checkout_quote(a,'YER',lines);
 r:=public.overback_reserve_checkout(gen_random_uuid(),a,'YER',lines,q);
 o:=public.overback_place_transfer_order((r->>'hold_id')::uuid,d);
 insert into storage.objects(bucket_id,name) values('payment-receipts',o::text||'/receipt');
 perform public.overback_submit_transfer(o,'QA-11C2-YER');
 update qa_transfer_accounting set order_id=o where currency_code='YER';
end$$;
reset role;
do $$begin
 if exists(select 1 from overback_private.ledger_journals where source_type='verified_transfer') then raise exception 'proof created journal';end if;
end$$;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
set local role authenticated;
do $$declare o uuid; amt text;begin
 select order_id into strict o from qa_transfer_accounting where currency_code='YER';
 select expected_amount::text into strict amt from public.order_transfers where order_id=o;
 begin perform public.overback_review_transfer(o,'verify','QA-11C2-YER',amt,'QA received funds');raise exception 'unmapped transfer accepted';exception when invalid_parameter_value then if sqlerrm<>'transfer_finance_account_required' then raise;end if;end;
 if not exists(select 1 from public.order_transfers where order_id=o and status='submitted' and verified_amount is null) then raise exception 'failed review left changes';end if;
end$$;
reset role;
do $$declare f record;begin
 for f in select * from qa_transfer_accounting loop
  perform public.overback_link_finance_destination(f.destination_id,f.account_id);
  perform overback_private.change_finance_account_state(gen_random_uuid(),f.account_id,'active','QA activate transfer account');
 end loop;
end$$;
set local role authenticated;
do $$declare o uuid;amt text;begin
 select order_id into strict o from qa_transfer_accounting where currency_code='YER';
 select expected_amount::text into strict amt from public.order_transfers where order_id=o;
 if public.overback_review_transfer(o,'verify','QA-11C2-YER',amt,'QA received funds')<>'verified' or public.overback_review_transfer(o,'verify','QA-11C2-YER',amt,'QA received funds')<>'verified' then raise exception 'verified transfer replay';end if;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$declare a uuid;q jsonb;r jsonb;o uuid;d uuid;lines jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 select id into strict a from public.customer_addresses where active;
 select destination_id into strict d from qa_transfer_accounting where currency_code='SAR';
 q:=public.overback_checkout_quote(a,'SAR',lines);
 r:=public.overback_reserve_checkout(gen_random_uuid(),a,'SAR',lines,q);
 o:=public.overback_place_transfer_order((r->>'hold_id')::uuid,d);
 insert into storage.objects(bucket_id,name) values('payment-receipts',o::text||'/receipt');
 perform public.overback_submit_transfer(o,'QA-11C2-SAR');
 update qa_transfer_accounting set order_id=o where currency_code='SAR';
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid;amt text;begin
 select order_id into strict o from qa_transfer_accounting where currency_code='SAR';
 select expected_amount::text into strict amt from public.order_transfers where order_id=o;
 if public.overback_review_transfer(o,'verify','QA-11C2-SAR',amt,'QA actual SAR receipt')<>'verified' then raise exception 'foreign verification failed';end if;
end$$;
reset role;
do $$declare f record;begin
 if (select count(*) from overback_private.ledger_journals where source_type='verified_transfer')<>2 then raise exception 'transfer posting count';end if;
 for f in select * from qa_transfer_accounting loop
  if not exists(select 1 from overback_private.ledger_journals j join overback_private.finance_subledger_lines s on s.journal_id=j.id join overback_private.ledger_lines l on l.journal_id=j.id and l.line_no=s.line_no join public.order_transfers t on t.order_id=j.source_id join public.customer_orders o on o.id=t.order_id join overback_private.ledger_lines c on c.journal_id=j.id and c.line_no=2
  where j.source_type='verified_transfer' and j.source_id=f.order_id and s.subaccount_id=f.account_id and s.currency_code=f.currency_code and s.original_amount=t.verified_amount and s.amount_yer=round(t.verified_amount*(o.quote->>'yer_per_unit')::numeric,6) and l.account_code='1110' and l.debit_yer=s.amount_yer and c.account_code='2200' and c.credit_yer=s.amount_yer and s.rate_id is not distinct from (o.quote->>'rate_id')::uuid) then raise exception 'transfer journal mismatch %',f.currency_code;end if;
 end loop;
 if has_function_privilege('authenticated','overback_private.post_verified_transfer_accounting()','EXECUTE') then raise exception 'client posting exposed';end if;
end$$;
set constraints all immediate;
set constraints all deferred;
reset role;
