-- Run after stage 11B9 fixtures; all changes rolled back in disposable QA.
reset role;
savepoint payment_delete_qa;
do $$begin
 if has_table_privilege('authenticated','public.payment_destinations','DELETE') or has_table_privilege('authenticated','overback_private.payment_destination_deletions','SELECT') or has_function_privilege('anon','public.overback_delete_unused_payment_destination(uuid)','EXECUTE') then raise exception 'payment deletion exposed';end if;
end$$;
insert into public.payment_destinations(id,kind,provider,beneficiary,account_number,currency_code,active) values('09de0000-0000-4000-8000-000000000001','bank','QA unused deletion','QA merchant','QA-DEL-001','YER',false);
insert into public.payment_destinations(id,kind,provider,beneficiary,account_number,currency_code,active,logo_path) values('09de0000-0000-4000-8000-000000000002','bank','QA active deletion','QA merchant','QA-DEL-002','YER',true,'payment-logos/00000000-0000-4000-8000-000000000001.webp');
-- Existing linked and historical transfer fixtures must never be deleted.
update public.payment_destinations set active=false where id in (select destination_id from public.order_transfers);
select set_config('qa.delete_transfer',(select destination_id::text from public.order_transfers limit 1),true);
select set_config('qa.delete_link',(select l.destination_id::text from overback_private.finance_destination_links l join public.payment_destinations d on d.id=l.destination_id where not d.active limit 1),true);
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000010","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000011"}',true);
do $$begin
 begin perform public.overback_delete_unused_payment_destination('09de0000-0000-4000-8000-000000000001');raise exception 'customer deleted destination';exception when insufficient_privilege then null;end;
end$$;
reset role;
update public.staff_memberships set role='accountant',active=true where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare d uuid:='09de0000-0000-4000-8000-000000000001';begin
 if public.overback_delete_unused_payment_destination('09de0000-0000-4000-8000-000000000002') is distinct from 'active' then raise exception 'active destination deleted';end if;
 if public.overback_delete_unused_payment_destination(current_setting('qa.delete_transfer')::uuid) is distinct from 'referenced' then raise exception 'transfer history not protected';end if;
 if public.overback_delete_unused_payment_destination(current_setting('qa.delete_link')::uuid) is distinct from 'referenced' then raise exception 'finance link not protected';end if;
 if public.overback_delete_unused_payment_destination(d)<>'deleted' or public.overback_delete_unused_payment_destination(d)<>'deleted' then raise exception 'unused delete or replay failed';end if;
 if exists(select 1 from public.payment_destinations where id=d) then raise exception 'destination still present';end if;
 if public.overback_delete_unused_payment_destination('09de0000-0000-4000-8000-000000000099')<>'missing' then raise exception 'missing result mismatch';end if;
end$$;
reset role;
do $$begin
 if (select count(*) from overback_private.payment_destination_deletions where destination_id='09de0000-0000-4000-8000-000000000001' and actor_id='34050000-0000-4000-8000-000000000090')<>1 then raise exception 'audit/replay mismatch';end if;
end$$;
rollback to savepoint payment_delete_qa;
release savepoint payment_delete_qa;
