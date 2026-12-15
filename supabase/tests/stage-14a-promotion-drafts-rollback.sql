set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
insert into public.promotion_campaigns(title,code,kind,amount,starts_at,ends_at,max_uses,max_per_customer)
 values('QA percentage','QA10','percentage',10,now(),now()+interval '1 day',5,1),
 ('QA delivery',null,'free_delivery',0,now(),now()+interval '1 day',null,null);
do $test$ begin
 if (select count(*) from public.promotion_campaigns)<>2 then raise exception 'staff draft read failed';end if;
 begin insert into public.promotion_campaigns(title,code,kind,amount,starts_at,ends_at) values('duplicate','QA10','percentage',10,now(),now()+interval '1 day');raise exception 'duplicate code accepted';exception when unique_violation then null;end;
 begin insert into public.promotion_campaigns(title,kind,amount,starts_at,ends_at) values('invalid','percentage',101,now(),now()+interval '1 day');raise exception 'invalid percent accepted';exception when check_violation then null;end;
 begin insert into public.promotion_campaigns(title,kind,amount,starts_at,ends_at) values('invalid','fixed_yer',1.5,now(),now()+interval '1 day');raise exception 'fraction accepted';exception when check_violation then null;end;
 begin insert into public.promotion_campaigns(title,kind,amount,starts_at,ends_at) values('invalid','free_delivery',0,now(),now());raise exception 'invalid dates accepted';exception when check_violation then null;end;
 update public.promotion_campaigns set archived=true where code='QA10';if not found then raise exception 'archive failed';end if;
 update public.promotion_campaigns set archived=false where code='QA10';if found then raise exception 'archive reversal allowed';end if;
end $test$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $test$ begin
 if (select count(*) from public.promotion_campaigns)<>0 then raise exception 'customer code leak';end if;
 begin insert into public.promotion_campaigns(title,kind,amount,starts_at,ends_at) values('invalid','free_delivery',0,now(),now()+interval '1 day');raise exception 'customer write allowed';exception when insufficient_privilege then null;end;
 update public.promotion_campaigns set archived=false;if found then raise exception 'customer update allowed';end if;
 begin perform overback_private.promotion_discount_yer('percentage',10,101,2);raise exception 'internal function exposed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
set local role anon;
do $test$ begin
 begin perform 1 from public.promotion_campaigns;raise exception 'anon read allowed';exception when insufficient_privilege then null;end;
end $test$;
reset role;
do $test$ begin
 if overback_private.promotion_discount_yer('percentage',10,109,20)<>10 or overback_private.promotion_discount_yer('fixed_yer',500,100,20)<>100 or overback_private.promotion_discount_yer('free_delivery',0,100,20)<>20 then raise exception 'incorrect discount';end if;
 begin perform overback_private.promotion_discount_yer('percentage',101,100,20);raise exception 'invalid calculation accepted';exception when invalid_parameter_value then null;end;
end $test$;
