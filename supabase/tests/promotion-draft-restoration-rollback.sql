-- Existing stage-14a fixture QA10 is archived. No commercial data is touched.
reset role;
savepoint promotion_restore_qa;
update public.staff_memberships set role='admin',active=true where user_id='34050000-0000-4000-8000-000000000090';
select set_config('qa.restore_campaign',(select id::text from public.promotion_campaigns where code='QA10'),true);
select set_config('qa.restore_expected',(select to_jsonb(c)::text from public.promotion_campaigns c where code='QA10'),true);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$begin
 begin perform public.overback_restore_promotion_draft(current_setting('qa.restore_campaign')::uuid,current_setting('qa.restore_expected')::jsonb);raise exception 'customer restored campaign';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare c uuid:=current_setting('qa.restore_campaign')::uuid;e jsonb:=current_setting('qa.restore_expected')::jsonb;begin
 if public.overback_restore_promotion_draft(c,'{}') is distinct from 'stale' then raise exception 'stale restore accepted';end if;
 if public.overback_restore_promotion_draft(c,e) is distinct from 'restored' then raise exception 'restore failed';end if;
 if not exists(select 1 from public.promotion_campaigns where id=c and not archived and not preview_enabled and preview_approved_by is null and preview_approved_at is null) then raise exception 'restored draft not safe';end if;
 if public.overback_restore_promotion_draft(c,e) is distinct from 'stale' then raise exception 'duplicate restore unexpectedly succeeded';end if;
end$$;
reset role;
do $$begin
 if has_function_privilege('anon','public.overback_restore_promotion_draft(uuid,jsonb)','EXECUTE') then raise exception 'anonymous restore exposed';end if;
end$$;
rollback to savepoint promotion_restore_qa;
release savepoint promotion_restore_qa;
