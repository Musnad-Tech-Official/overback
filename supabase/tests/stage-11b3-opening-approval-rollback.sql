-- Local rollback only; opening preparation must never post a journal.
reset role;
do $$begin
 if exists(select 1 from overback_private.opening_proposals) or exists(select 1 from overback_private.finance_destination_links) then raise exception 'migration invented records';end if;
 if has_function_privilege('anon','public.overback_prepare_opening(uuid,text,text,text,jsonb)','EXECUTE') or has_function_privilege('anon','public.overback_decide_opening(uuid,text,text)','EXECUTE') then raise exception 'anonymous opening access';end if;
end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare pid uuid:=gen_random_uuid(); v text; before_count text; rows jsonb;begin
 v:=public.overback_opening_preview()->>'inventory_value_yer';
 before_count:=public.overback_opening_preview()->>'journal_count';
 begin perform public.overback_prepare_opening(gen_random_uuid(),'QA evidence',v,((v::numeric)+1)::text,'[]');raise exception 'unbalanced opening accepted';exception when invalid_parameter_value then null;end;
 if public.overback_prepare_opening(pid,'QA evidence',v,v,'[]')<>pid then raise exception 'opening preparation failed';end if;
 if public.overback_prepare_opening(pid,'QA evidence',v,v,'[]')<>pid then raise exception 'opening retry failed';end if;
 begin perform public.overback_prepare_opening(pid,'QA changed evidence',v,v,'[]');raise exception 'opening edit accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_decide_opening(pid,'approved','QA approve');raise exception 'accountant approval accepted';exception when insufficient_privilege then null;end;
 rows:=public.overback_opening_proposals(0);
 if jsonb_array_length(rows)<>1 or rows->0->>'status'<>'draft' or public.overback_opening_preview()->>'journal_count'<>before_count then raise exception 'opening draft posted unexpectedly';end if;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000021"}',true);
do $$begin
 begin perform public.overback_opening_proposals(0);raise exception 'courier opening read';exception when insufficient_privilege then null;end;
 begin perform public.overback_link_finance_destination(gen_random_uuid(),gen_random_uuid());raise exception 'courier mapping write';exception when insufficient_privilege then null;end;
end$$;
reset role;

-- Stage 11B4: explicit local owner fixture, never use on live database.
reset role;
do $$begin
 if exists(select 1 from overback_private.opening_revocations) or exists(select 1 from overback_private.opening_approval_slot) then raise exception 'unexpected approval or revocation';end if;
 if has_function_privilege('anon','public.overback_revoke_opening_approval(uuid,text)','EXECUTE') or has_table_privilege('authenticated','overback_private.opening_revocations','INSERT') or has_table_privilege('authenticated','overback_private.opening_approval_slot','DELETE') then raise exception 'revocation exposed';end if;
end$$;
insert into auth.users(id,email,email_confirmed_at,is_anonymous) values('11b40000-0000-4000-8000-000000000090','opening-owner-qa@example.invalid',now(),false);
insert into auth.sessions(id,user_id) values('11b40000-0000-4000-8000-000000000091','11b40000-0000-4000-8000-000000000090');
insert into public.staff_memberships(user_id,role,active) values('11b40000-0000-4000-8000-000000000090','owner',true);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$begin
 begin perform public.overback_revoke_opening_approval(gen_random_uuid(),'QA denied');raise exception 'accountant revoked opening';exception when insufficient_privilege then null;end;
end$$;
reset role;
select set_config('qa.opening_id',(select id::text from overback_private.opening_proposals),true);
select set_config('qa.opening_journal_count',(select count(*)::text from overback_private.ledger_journals),true);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $$declare pid uuid:=current_setting('qa.opening_id')::uuid; rows jsonb;begin
 if public.overback_decide_opening(pid,'approved','QA approve')<>'approved' then raise exception 'approve failed';end if;
 if public.overback_revoke_opening_approval(pid,'QA stale stock')<>'revoked' then raise exception 'revoke failed';end if;
 if public.overback_revoke_opening_approval(pid,'QA stale stock')<>'revoked' then raise exception 'revoke retry failed';end if;
 begin perform public.overback_revoke_opening_approval(pid,'QA conflicting note');raise exception 'conflicting revoke accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_decide_opening(pid,'approved','QA approve');raise exception 'revoked proposal reactivated';exception when invalid_parameter_value then null;end;
 rows:=public.overback_opening_proposals(0);
 if rows->0->>'status'<>'revoked' or rows->0->>'revocation_note'<>'QA stale stock' then raise exception 'revocation read model mismatch';end if;
end$$;
reset role;
do $$begin
 if exists(select 1 from overback_private.opening_approval_slot) or not exists(select 1 from overback_private.opening_decisions where proposal_id=current_setting('qa.opening_id')::uuid and decision='approved') or not exists(select 1 from overback_private.opening_revocations where proposal_id=current_setting('qa.opening_id')::uuid) then raise exception 'audit or slot mismatch';end if;
end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare next_id uuid:=gen_random_uuid(); v text;begin
 v:=public.overback_opening_preview()->>'inventory_value_yer';
 if public.overback_prepare_opening(next_id,'QA replacement evidence',v,v,'[]')<>next_id then raise exception 'replacement draft failed';end if;
 perform set_config('qa.replacement_id',next_id::text,true);
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $$begin
 if public.overback_decide_opening(current_setting('qa.replacement_id')::uuid,'approved','QA replacement approved')<>'approved' then raise exception 'replacement approval failed';end if;
end$$;
reset role;
do $$begin
 if not exists(select 1 from overback_private.opening_approval_slot where proposal_id=current_setting('qa.replacement_id')::uuid) or (select count(*)::text from overback_private.ledger_journals)<>current_setting('qa.opening_journal_count') then raise exception 'replacement slot or journal mismatch';end if;
end$$;

-- Positive mapping coverage, including aliases across pricing regions and incompatible accounts.
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); d1 uuid; d2 uuid; d3 uuid; cash_id uuid;begin
 perform public.overback_register_finance_subaccount(a,'wallet','QA mapping wallet','qa-map-wallet','YER',null);
 perform public.overback_register_finance_subaccount(b,'wallet','QA other wallet','qa-map-other','YER',null);
 select id into cash_id from jsonb_to_recordset(public.overback_finance_subaccounts(0)) as x(id uuid,identity_key text) where identity_key='qa-cash';
 if cash_id is null then raise exception 'missing cash fixture';end if;
 insert into public.payment_destinations(kind,provider,beneficiary,account_number,currency_code,region_id,active)
 values('wallet','QA mapping provider','QA merchant','QA-MAP-001','YER','34050000-0000-4000-8000-000000000001',true) returning id into d1;
 insert into public.payment_destinations(kind,provider,beneficiary,account_number,currency_code,region_id,active)
 values('wallet',' qa MAPPING provider ','QA merchant','qa-map-001','YER','34050000-0000-4000-8000-000000000002',false) returning id into d2;
 insert into public.payment_destinations(kind,provider,beneficiary,account_number,currency_code,active)
 values('wallet','QA mapping provider','QA merchant','QA-MAP-002','YER',true) returning id into d3;
 begin perform public.overback_link_finance_destination(d1,cash_id);raise exception 'incompatible kind accepted';exception when invalid_parameter_value then null;end;
 if public.overback_link_finance_destination(d1,a) is distinct from a or public.overback_link_finance_destination(d1,a) is distinct from a then raise exception 'mapping retry mismatch';end if;
 begin perform public.overback_link_finance_destination(d1,b);raise exception 'mapping reassignment accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_link_finance_destination(d2,b);raise exception 'regional alias mapped to different account';exception when invalid_parameter_value then null;end;
 if public.overback_link_finance_destination(d2,a) is distinct from a then raise exception 'same physical alias denied';end if;
 begin perform public.overback_link_finance_destination(d3,a);raise exception 'distinct physical account merged';exception when invalid_parameter_value then null;end;
 if public.overback_link_finance_destination(d3,b) is distinct from b then raise exception 'distinct mapping denied';end if;
 begin perform count(*) from overback_private.finance_destination_links;raise exception 'direct mapping read allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
do $$begin
 if (select count(*) from overback_private.finance_destination_links)<>3 then raise exception 'mapping cardinality mismatch';end if;
end$$;
