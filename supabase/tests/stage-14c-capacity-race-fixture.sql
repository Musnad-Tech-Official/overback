-- Only after successful reservation race in disposable overback_qa.
-- Release the original race hold; synthetic shadow holds deliberately have no stock allocations.
update overback_private.checkout_holds set released_at=clock_timestamp() where released_at is null;
insert into public.promotion_campaigns(id,title,code,kind,amount,starts_at,ends_at,max_uses,max_per_customer)
values('41400000-0000-4000-8000-000000000001','QA concurrent one use','QARACE','percentage',10,clock_timestamp()-interval '1 minute',clock_timestamp()+interval '1 hour',1,1);
insert into overback_private.checkout_holds(id,user_id,request_id,quote,request_lines,expires_at)
select case when user_id='38000000-0000-4000-8000-000000000010' then '41400000-0000-4000-8000-000000000011'::uuid else '41400000-0000-4000-8000-000000000012'::uuid end,user_id,gen_random_uuid(),quote,lines,clock_timestamp()+interval '15 minutes'
from public.qa_checkout_race;
do $test$ begin
 if (select count(*) from overback_private.checkout_holds where id in ('41400000-0000-4000-8000-000000000011','41400000-0000-4000-8000-000000000012'))<>2 then raise exception 'missing shadow holds';end if;
end $test$;
