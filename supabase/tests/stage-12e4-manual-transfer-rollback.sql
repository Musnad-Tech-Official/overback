-- Local policy and accounting fixture, not actual uploaded bytes.
reset role;
set constraints all deferred;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $$declare a uuid:='12e40000-0000-4000-8000-000000000010';d uuid:='12e40000-0000-4000-8000-000000000011';begin
 insert into public.payment_destinations(id,kind,provider,beneficiary,account_number,currency_code,active) values(d,'wallet','QA wallet','QA merchant','QA-12E4','SAR',false);
 perform public.overback_register_finance_subaccount(a,'wallet','QA manual wallet','qa-manual-wallet','SAR',null);
 perform public.overback_link_finance_destination(d,a);
 perform public.overback_change_finance_account_state(gen_random_uuid(),a,'active','QA activate wallet');
 update public.payment_destinations set active=true where id=d;
 insert into public.payment_destinations(id,kind,provider,beneficiary,account_number,currency_code,active) values('12e40000-0000-4000-8000-000000000012','wallet','QA unlinked','QA merchant','QA-12E4-UNLINKED','SAR',false);
 begin update public.payment_destinations set active=true where id='12e40000-0000-4000-8000-000000000012';raise exception 'unlinked destination activation allowed';exception when invalid_parameter_value then if sqlerrm<>'active_destination_requires_account' then raise;end if;end;
end$$;
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare k uuid:='12e40000-0000-4000-8000-000000000001';d uuid:='12e40000-0000-4000-8000-000000000011';a uuid:='38000000-0000-4000-8000-000000000001';q jsonb;lines jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 if not exists(select 1 from jsonb_array_elements(public.overback_manual_transfer_destinations((select region_id from public.delivery_areas where id=a),'SAR')) x where x->>'id'=d::text) or exists(select 1 from jsonb_array_elements(public.overback_manual_transfer_destinations((select region_id from public.delivery_areas where id=a),'SAR')) x where x->>'id'='12e40000-0000-4000-8000-000000000012') then raise exception 'manual destination list mismatch';end if;
 q:=public.overback_manual_order_quote(k,a,'SAR',lines);
 if public.overback_place_manual_transfer(k,'phone',a,'QA recipient','777000000','QA delivery address','SAR',lines,q,d) is distinct from k or public.overback_place_manual_transfer(k,'phone',a,'QA recipient','777000000','QA delivery address','SAR',lines,q,d) is distinct from k then raise exception 'manual transfer replay';end if;
 begin perform public.overback_place_manual_order(k,'phone',a,'QA recipient','777000000','QA delivery address','SAR',lines,q);raise exception 'COD conflict accepted';exception when invalid_parameter_value then if sqlerrm<>'manual_order_request_conflict' then raise;end if;end;
 begin perform public.overback_submit_manual_transfer(k,'QA-12E4');raise exception 'missing screenshot accepted';exception when invalid_parameter_value then if sqlerrm<>'receipt_missing' then raise;end if;end;
 begin insert into storage.objects(bucket_id,name) values('payment-receipts','other/receipt');raise exception 'arbitrary staff upload accepted';exception when insufficient_privilege then null;end;
 insert into storage.objects(bucket_id,name) values('payment-receipts',k::text||'/receipt');
 if not public.overback_manual_receipt_present(k) then raise exception 'receipt presence failed';end if;
 if public.overback_submit_manual_transfer(k,'QA-12E4')<>'submitted' or public.overback_submit_manual_transfer(k,'QA-12E4')<>'submitted' then raise exception 'manual submit retry';end if;
 begin perform public.overback_review_transfer(k,'verify','QA-12E4','104','QA sales');raise exception 'sales approval accepted';exception when insufficient_privilege then null;end;
 begin perform public.overback_change_order(k,'confirm');raise exception 'unverified manual order confirmed';exception when invalid_parameter_value then null;end;
end$$;
reset role;
do $$begin if exists(select 1 from overback_private.ledger_journals where source_id='12e40000-0000-4000-8000-000000000001') then raise exception 'proof posted revenue';end if;end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$begin
 begin perform public.overback_manual_transfer_destinations(null,'SAR');raise exception 'customer destination options allowed';exception when insufficient_privilege then null;end;
 begin perform public.overback_manual_receipt_present('12e40000-0000-4000-8000-000000000001');raise exception 'customer receipt access';exception when insufficient_privilege then null;end;
 begin perform public.overback_submit_manual_transfer('12e40000-0000-4000-8000-000000000001','QA-12E4');raise exception 'customer submission';exception when insufficient_privilege then null;end;
end$$;
reset role;
update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare k uuid:='12e40000-0000-4000-8000-000000000001';begin
 if public.overback_review_transfer(k,'verify','QA-12E4','104','QA actual received')<>'verified' or public.overback_review_transfer(k,'verify','QA-12E4','104','QA actual received')<>'verified' then raise exception 'manual verification replay';end if;
end$$;
set constraints all immediate;
reset role;
do $$begin
 if (select count(*) from overback_private.ledger_journals where source_id='12e40000-0000-4000-8000-000000000001' and source_type='verified_transfer')<>1 then raise exception 'manual transfer journal mismatch';end if;
 if not exists(select 1 from overback_private.finance_subledger_lines s join overback_private.ledger_journals j on j.id=s.journal_id where j.source_id='12e40000-0000-4000-8000-000000000001' and s.subaccount_id='12e40000-0000-4000-8000-000000000010' and s.original_amount=104 and s.amount_yer=13000) then raise exception 'manual transfer account mismatch';end if;
end$$;
