-- Disposable CI only. Runs after the hosted-order upgrade and transfer regressions.
reset role;
set constraints all immediate;
savepoint qa_referral;
set constraints all deferred;
insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
 ('14a10000-0000-4000-8000-000000000001','invite-a@example.invalid',now(),false),
 ('14a10000-0000-4000-8000-000000000002','invite-b@example.invalid',now(),false),
 ('14a10000-0000-4000-8000-000000000003','invite-c@example.invalid',now(),false);
insert into auth.sessions(id,user_id) values
 ('14a10000-0000-4000-8000-000000000011','14a10000-0000-4000-8000-000000000001'),
 ('14a10000-0000-4000-8000-000000000012','14a10000-0000-4000-8000-000000000002'),
 ('14a10000-0000-4000-8000-000000000013','14a10000-0000-4000-8000-000000000003');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"14a10000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false,"session_id":"14a10000-0000-4000-8000-000000000011"}',true);
do $$declare r jsonb;begin
 r:=public.overback_customer_referral(auth.uid(),'state',null);
 if r->>'code' is not null or r->>'can_claim'<>'true' then raise exception 'new referral state';end if;
 r:=public.overback_customer_referral(auth.uid(),'create',null);
 if r->>'code' is null or r is distinct from public.overback_customer_referral(auth.uid(),'create',null) then raise exception 'referral code replay';end if;
 perform set_config('qa.referral_code',r->>'code',true);
 r:=public.overback_customer_referral_v2(auth.uid(),'state',null);
 if r->>'code' !~ '^[A-F0-9]{8}
 begin perform public.overback_customer_referral_v2(auth.uid(),'claim',r->>'code');raise exception 'self referral accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_referral_summary();raise exception 'customer referral summary exposed';exception when insufficient_privilege then null;end;
 begin perform count(*) from overback_private.referral_codes;raise exception 'private referral codes exposed';exception when insufficient_privilege then null;end;
 begin perform public.overback_customer_referral('14a10000-0000-4000-8000-000000000002','state',null);raise exception 'foreign referral state';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claims','{"sub":"14a10000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false,"session_id":"14a10000-0000-4000-8000-000000000013"}',true);
select set_config('qa.other_referral_code',public.overback_customer_referral(auth.uid(),'create',null)->>'code',true);
select set_config('request.jwt.claims','{"sub":"14a10000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false,"session_id":"14a10000-0000-4000-8000-000000000012"}',true);
do $$declare r jsonb;begin
 r:=public.overback_customer_referral_v2(auth.uid(),'claim',lower(current_setting('qa.referral_short')));
 if r->>'referred'<>'true' or r->>'can_claim'<>'false' or r is distinct from public.overback_customer_referral(auth.uid(),'claim',current_setting('qa.referral_code')) then raise exception 'referral claim replay';end if;
 begin perform public.overback_customer_referral(auth.uid(),'claim',current_setting('qa.other_referral_code'));raise exception 'referral overwritten';exception when invalid_parameter_value then if sqlerrm<>'referral_already_claimed' then raise;end if;end;
end$$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$begin
 begin perform public.overback_customer_referral(auth.uid(),'claim',current_setting('qa.referral_code'));raise exception 'existing buyer accepted referral';exception when invalid_parameter_value then if sqlerrm<>'referral_first_order_required' then raise;end if;end;
end$$;
select set_config('request.jwt.claims','{"sub":"14a10000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false,"session_id":"14a10000-0000-4000-8000-000000000011"}',true);
do $$declare r jsonb;begin
 r:=public.overback_customer_referral(auth.uid(),'state',null);
 if (r->>'invited_count')::int<>1 or (r->>'delivered_count')::int<>0 then raise exception 'referral pre-delivery count';end if;
end$$;
-- Real order lifecycle by the referred user, not a forged delivered status.
select set_config('request.jwt.claims','{"sub":"14a10000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false,"session_id":"14a10000-0000-4000-8000-000000000012"}',true);
do $$declare a uuid;q jsonb;h uuid;o uuid;ls jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 insert into public.customer_addresses(area_id,recipient,phone,details) values('38000000-0000-4000-8000-000000000001','QA invite','777000000','QA invite address') returning id into a;
 q:=public.overback_checkout_quote(a,'SAR',ls);
 if (q->>'total_display')::numeric<>104 then raise exception 'referral changed price';end if;
 h:=(public.overback_reserve_checkout(gen_random_uuid(),a,'SAR',ls,q)->>'hold_id')::uuid;
 o:=public.overback_place_cod_order(h);
 perform set_config('qa.referral_order',o::text,true);
end$$;
reset role;
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid:=current_setting('qa.referral_order')::uuid;begin
 if public.overback_change_order(o,'confirm')<>'confirmed' or public.overback_prepare_order(o,'prepare',null)<>'preparing' or public.overback_prepare_order(o,'assign','12e30000-0000-4000-8000-000000000020')<>'preparing' or public.overback_prepare_order(o,'ready',null)<>'ready_for_dispatch' then raise exception 'referral order preparation';end if;
end$$;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$begin if public.overback_dispatch_order(current_setting('qa.referral_order')::uuid)<>'out_for_delivery' then raise exception 'referral dispatch';end if;end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"12e30000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"12e30000-0000-4000-8000-000000000021"}',true);
do $$begin if public.overback_record_delivery(current_setting('qa.referral_order')::uuid,'delivered','104','QA referral delivery')<>'delivered' then raise exception 'referral delivery';end if;end$$;
set constraints all immediate;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"14a10000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false,"session_id":"14a10000-0000-4000-8000-000000000011"}',true);
do $$declare r jsonb;begin
 r:=public.overback_customer_referral(auth.uid(),'state',null);
 if (r->>'invited_count')::int<>1 or (r->>'delivered_count')::int<>1 then raise exception 'referral delivered count';end if;
end$$;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $$declare r jsonb;begin
 r:=public.overback_referral_summary();
 if (r->>'codes')::int<>2 or (r->>'claims')::int<>1 or (r->>'delivered_customers')::int<>1 then raise exception 'referral report mismatch';end if;
end$$;
reset role;
do $$begin
 if has_function_privilege('anon','public.overback_customer_referral_v2(uuid,text,text)','EXECUTE') or has_function_privilege('anon','public.overback_customer_referral(uuid,text,text)','EXECUTE') or has_function_privilege('anon','public.overback_referral_summary()','EXECUTE') then raise exception 'anonymous referral RPC exposed';end if;
end$$;
rollback to savepoint qa_referral;
release savepoint qa_referral;
\echo 'Non-monetary referral attribution and delivered-order count checked'
 or r is distinct from public.overback_customer_referral_v2(auth.uid(),'create',null) then raise exception 'short alias unstable'; end if;
 perform set_config('qa.referral_short',r->>'code',true);
 if public.overback_customer_referral(auth.uid(),'state',null)->>'code'<>current_setting('qa.referral_code') then raise exception 'legacy code changed';end if;
 begin perform public.overback_customer_referral_v2('14a10000-0000-4000-8000-000000000002','state',null);raise exception 'foreign short referral state';exception when insufficient_privilege then null;end;
 begin perform public.overback_customer_referral(auth.uid(),'claim',r->>'code');raise exception 'self referral accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_referral_summary();raise exception 'customer referral summary exposed';exception when insufficient_privilege then null;end;
 begin perform count(*) from overback_private.referral_codes;raise exception 'private referral codes exposed';exception when insufficient_privilege then null;end;
 begin perform public.overback_customer_referral('14a10000-0000-4000-8000-000000000002','state',null);raise exception 'foreign referral state';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claims','{"sub":"14a10000-0000-4000-8000-000000000003","role":"authenticated","is_anonymous":false,"session_id":"14a10000-0000-4000-8000-000000000013"}',true);
select set_config('qa.other_referral_code',public.overback_customer_referral(auth.uid(),'create',null)->>'code',true);
select set_config('request.jwt.claims','{"sub":"14a10000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false,"session_id":"14a10000-0000-4000-8000-000000000012"}',true);
do $$declare r jsonb;begin
 r:=public.overback_customer_referral(auth.uid(),'claim',lower(current_setting('qa.referral_code')));
 if r->>'referred'<>'true' or r->>'can_claim'<>'false' or r is distinct from public.overback_customer_referral(auth.uid(),'claim',current_setting('qa.referral_code')) then raise exception 'referral claim replay';end if;
 begin perform public.overback_customer_referral(auth.uid(),'claim',current_setting('qa.other_referral_code'));raise exception 'referral overwritten';exception when invalid_parameter_value then if sqlerrm<>'referral_already_claimed' then raise;end if;end;
end$$;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$begin
 begin perform public.overback_customer_referral(auth.uid(),'claim',current_setting('qa.referral_code'));raise exception 'existing buyer accepted referral';exception when invalid_parameter_value then if sqlerrm<>'referral_first_order_required' then raise;end if;end;
end$$;
select set_config('request.jwt.claims','{"sub":"14a10000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false,"session_id":"14a10000-0000-4000-8000-000000000011"}',true);
do $$declare r jsonb;begin
 r:=public.overback_customer_referral(auth.uid(),'state',null);
 if (r->>'invited_count')::int<>1 or (r->>'delivered_count')::int<>0 then raise exception 'referral pre-delivery count';end if;
end$$;
-- Real order lifecycle by the referred user, not a forged delivered status.
select set_config('request.jwt.claims','{"sub":"14a10000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false,"session_id":"14a10000-0000-4000-8000-000000000012"}',true);
do $$declare a uuid;q jsonb;h uuid;o uuid;ls jsonb:='[{"variant_id":"34050000-0000-4000-8000-000000000030","quantity":1}]';begin
 insert into public.customer_addresses(area_id,recipient,phone,details) values('38000000-0000-4000-8000-000000000001','QA invite','777000000','QA invite address') returning id into a;
 q:=public.overback_checkout_quote(a,'SAR',ls);
 if (q->>'total_display')::numeric<>104 then raise exception 'referral changed price';end if;
 h:=(public.overback_reserve_checkout(gen_random_uuid(),a,'SAR',ls,q)->>'hold_id')::uuid;
 o:=public.overback_place_cod_order(h);
 perform set_config('qa.referral_order',o::text,true);
end$$;
reset role;
update public.staff_memberships set role='sales' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare o uuid:=current_setting('qa.referral_order')::uuid;begin
 if public.overback_change_order(o,'confirm')<>'confirmed' or public.overback_prepare_order(o,'prepare',null)<>'preparing' or public.overback_prepare_order(o,'assign','12e30000-0000-4000-8000-000000000020')<>'preparing' or public.overback_prepare_order(o,'ready',null)<>'ready_for_dispatch' then raise exception 'referral order preparation';end if;
end$$;
reset role;
update public.staff_memberships set role='inventory' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
do $$begin if public.overback_dispatch_order(current_setting('qa.referral_order')::uuid)<>'out_for_delivery' then raise exception 'referral dispatch';end if;end$$;
set constraints all immediate;
reset role;
set constraints all deferred;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"12e30000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"12e30000-0000-4000-8000-000000000021"}',true);
do $$begin if public.overback_record_delivery(current_setting('qa.referral_order')::uuid,'delivered','104','QA referral delivery')<>'delivered' then raise exception 'referral delivery';end if;end$$;
set constraints all immediate;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"14a10000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false,"session_id":"14a10000-0000-4000-8000-000000000011"}',true);
do $$declare r jsonb;begin
 r:=public.overback_customer_referral(auth.uid(),'state',null);
 if (r->>'invited_count')::int<>1 or (r->>'delivered_count')::int<>1 then raise exception 'referral delivered count';end if;
end$$;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $$declare r jsonb;begin
 r:=public.overback_referral_summary();
 if (r->>'codes')::int<>2 or (r->>'claims')::int<>1 or (r->>'delivered_customers')::int<>1 then raise exception 'referral report mismatch';end if;
end$$;
reset role;
do $$begin
 if has_function_privilege('anon','public.overback_customer_referral(uuid,text,text)','EXECUTE') or has_function_privilege('anon','public.overback_referral_summary()','EXECUTE') then raise exception 'anonymous referral RPC exposed';end if;
end$$;
rollback to savepoint qa_referral;
release savepoint qa_referral;
\echo 'Non-monetary referral attribution and delivered-order count checked'
