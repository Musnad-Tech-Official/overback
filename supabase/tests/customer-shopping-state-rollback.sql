-- Run in an isolated transaction after checkout_customer() and candidate proposal.
insert into auth.users(id,email,email_confirmed_at,is_anonymous) values
 ('88000000-0000-4000-8000-000000000001','shopping-a@example.invalid',now(),false),
 ('88000000-0000-4000-8000-000000000002','shopping-b@example.invalid',now(),false);
insert into auth.sessions(id,user_id) values
 ('88000000-0000-4000-8000-000000000011','88000000-0000-4000-8000-000000000001'),
 ('88000000-0000-4000-8000-000000000012','88000000-0000-4000-8000-000000000002');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"88000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false,"session_id":"88000000-0000-4000-8000-000000000011"}',true);
do $test$ declare actor uuid:='88000000-0000-4000-8000-000000000001'; r jsonb; op1 uuid:='88000000-0000-4000-8000-000000000021';op2 uuid:='88000000-0000-4000-8000-000000000022';v uuid:='88000000-0000-4000-8000-000000000031';lines jsonb;begin
 lines:=jsonb_build_array(jsonb_build_object('variantId',v,'quantity',2));
 if public.overback_shopping_state(actor)->'revision'<>'null'::jsonb then raise exception 'initial revision';end if;
 r:=public.overback_save_shopping_state(actor,null,op1,lines,jsonb_build_array(v));
 if r->>'status'<>'applied' or r->'state'->'cart'<>lines then raise exception 'save failed';end if;
 if public.overback_save_shopping_state(actor,null,op1,lines,jsonb_build_array(v))->>'status'<>'applied' then raise exception 'replay failed';end if;
 if public.overback_save_shopping_state(actor,null,op2,'[]','[]')->>'status'<>'conflict' then raise exception 'stale overwrite';end if;
 begin perform public.overback_save_shopping_state(actor,op1,op2,lines||lines,'[]');raise exception 'duplicate accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_save_shopping_state(actor,op1,op2,jsonb_build_array(jsonb_build_object('variantId',v,'quantity',100)),'[]');raise exception 'quantity accepted';exception when invalid_parameter_value then null;end;
 begin perform public.overback_save_shopping_state(actor,null,op1,'[]','[]');raise exception 'operation reuse accepted';exception when invalid_parameter_value then null;end;
 begin perform count(*) from overback_private.customer_shopping_state;raise exception 'direct read allowed';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claims','{"sub":"88000000-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":false,"session_id":"88000000-0000-4000-8000-000000000012"}',true);
 begin perform public.overback_shopping_state(actor);raise exception 'switched session read allowed';exception when insufficient_privilege then null;end;
 begin perform public.overback_save_shopping_state(actor,null,op2,'[]','[]');raise exception 'switched session write allowed';exception when insufficient_privilege then null;end;
 actor:='88000000-0000-4000-8000-000000000002';
 if public.overback_shopping_state(actor)->'cart'<>'[]'::jsonb then raise exception 'cross-account leak';end if;
 if public.overback_save_shopping_state(actor,op1,op2,'[]','[]')->>'status'<>'conflict' then raise exception 'foreign revision accepted';end if;
 perform set_config('request.jwt.claims','{"sub":"88000000-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":false,"session_id":"88000000-0000-4000-8000-000000000011"}',true);
 actor:='88000000-0000-4000-8000-000000000001';
 if public.overback_save_shopping_state(actor,op1,op2,'[]','[]')->>'status'<>'applied' then raise exception 'clear failed';end if;
 if public.overback_shopping_state(actor)->'cart'<>'[]'::jsonb then raise exception 'clear not persisted';end if;
end $test$;
reset role;
set local role anon;
do $test$ declare actor uuid:='88000000-0000-4000-8000-000000000001';begin
 begin perform public.overback_shopping_state(actor);raise exception 'guest read';exception when insufficient_privilege then null;end;
 begin perform public.overback_save_shopping_state(actor,null,gen_random_uuid(),'[]','[]');raise exception 'guest write';exception when insufficient_privilege then null;end;
end $test$;
reset role;
