-- Internal ledger tests only, never seed actual business records.
reset role;
do $$declare j uuid;rev uuid; actor uuid:='34050000-0000-4000-8000-000000000090';src uuid:=gen_random_uuid();lines jsonb:='[{"account":"1200","debit":"123.456789","credit":"0"},{"account":"2100","debit":"0","credit":"123.456789"}]';begin
 if exists(select 1 from overback_private.ledger_journals) then raise exception 'migration invented opening transactions';end if;
 begin perform overback_private.post_journal('qa_unbalanced',gen_random_uuid(),'QA unbalanced',actor,'[{"account":"1200","debit":"1","credit":"0"},{"account":"2100","debit":"0","credit":"2"}]');raise exception 'unbalanced accepted';exception when invalid_parameter_value then null;end;
 j:=overback_private.post_journal('qa_purchase',src,'QA purchase',actor,lines);
 if j is distinct from overback_private.post_journal('qa_purchase',src,'QA purchase',actor,lines) then raise exception 'duplicate source';end if;
 begin perform overback_private.post_journal('qa_purchase',src,'QA changed',actor,lines);raise exception 'conflicting source';exception when invalid_parameter_value then null;end;
 begin update overback_private.ledger_lines set debit_yer=2 where journal_id=j and line_no=1;raise exception 'posted line editable';exception when object_not_in_prerequisite_state then null;end;
 begin delete from overback_private.ledger_journals where id=j;raise exception 'posted journal deletable';exception when object_not_in_prerequisite_state then null;end;
 begin perform overback_private.post_journal('qa_bad_reversal',gen_random_uuid(),'QA bad reversal',actor,lines,j);raise exception 'invalid reversal accepted';exception when invalid_parameter_value then null;end;
 rev:=overback_private.post_journal('qa_reversal',gen_random_uuid(),'QA reversing entry',actor,'[{"account":"1200","debit":"0","credit":"123.456789"},{"account":"2100","debit":"123.456789","credit":"0"}]',j);
 if rev=j or (select count(*) from overback_private.ledger_journals)<>2 then raise exception 'reversal mismatch';end if;
 if exists(select 1 from overback_private.ledger_lines group by account_code having sum(debit_yer)<>sum(credit_yer)) then raise exception 'reversal did not restore account balance';end if;
end$$;
-- Force deferred assertions before the surrounding CI transaction rolls back.
set constraints all immediate;
set constraints all deferred;
do $$begin
 begin
  insert into overback_private.ledger_journals(source_type,source_id,description,actor_id,line_count,total_yer) values('qa_incomplete',gen_random_uuid(),'QA incomplete','34050000-0000-4000-8000-000000000090',2,1);
  set constraints all immediate;
  raise exception 'incomplete journal passed constraint';
 exception when check_violation then null;end;
end$$;
set constraints all deferred;
update public.staff_memberships set role='accountant' where user_id='34050000-0000-4000-8000-000000000090';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$declare result jsonb;begin
 result:=public.overback_trial_balance();
 if result->>'journal_count'<>'2' or result->>'currency'<>'YER' or jsonb_array_length(result->'accounts')<>12 then raise exception 'trial balance mismatch';end if;
 begin perform count(*) from overback_private.ledger_journals;raise exception 'direct ledger read';exception when insufficient_privilege then null;end;
 begin perform overback_private.post_journal('qa_forbidden',gen_random_uuid(),'QA forbidden',auth.uid(),'[]');raise exception 'arbitrary client posting';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"38000000-0000-4000-8000-000000000020","role":"authenticated","is_anonymous":false,"session_id":"38000000-0000-4000-8000-000000000021"}',true);
do $$begin
 begin perform public.overback_trial_balance();raise exception 'courier finance access';exception when insufficient_privilege then null;end;
end$$;
reset role;
