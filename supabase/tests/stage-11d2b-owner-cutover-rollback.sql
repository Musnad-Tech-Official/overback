-- Clean isolated fixture: public facade denial and exact replay.
reset role;
set local role anon;
do $$begin
 begin perform public.overback_enable_accounting(null);raise exception 'anonymous activation allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"34050000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"34050000-0000-4000-8000-000000000091"}',true);
do $$begin
 begin perform public.overback_enable_accounting(current_setting('qa.cutover_p')::uuid);raise exception 'accountant activation allowed';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claims','{"sub":"11b40000-0000-4000-8000-000000000090","role":"authenticated","is_anonymous":false,"session_id":"11b40000-0000-4000-8000-000000000091"}',true);
do $$declare p uuid:=current_setting('qa.cutover_p')::uuid;begin
 if not public.overback_enable_accounting(p) or not public.overback_enable_accounting(p) then raise exception 'owner activation replay failed';end if;
 begin perform public.overback_enable_accounting(gen_random_uuid());raise exception 'activation conflict accepted';exception when invalid_parameter_value then null;end;
 begin perform overback_private.enable_accounting(p);raise exception 'raw activation exposed';exception when insufficient_privilege then null;end;
end$$;
reset role;
