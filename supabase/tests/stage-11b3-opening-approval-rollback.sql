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
