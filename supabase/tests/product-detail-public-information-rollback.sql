-- Isolated replay only: no real customers or policy edits.
savepoint product_public_information;
reset role;
do $test$
declare p constant uuid:='34050000-0000-4000-8000-000000000020'; c constant uuid:='34050000-0000-4000-8000-000000000010'; info jsonb;
begin
 insert into overback_private.return_policies(product_id,category_id,allowed,days,refund_delivery,updated_by)
 values(null,c,true,7,false,'34050000-0000-4000-8000-000000000090')
 on conflict(category_id) do update set allowed=true,days=7,refund_delivery=false;
 delete from overback_private.return_policies where product_id=p;
 info:=public.overback_product_public_information(p);
 if info->'return_policy' is distinct from '{"allowed":true,"days":7,"refund_delivery":false}'::jsonb then raise exception 'category policy fallback';end if;
 insert into overback_private.return_policies(product_id,category_id,allowed,days,refund_delivery,updated_by)
 values(p,null,false,0,false,'34050000-0000-4000-8000-000000000090');
 info:=public.overback_product_public_information(p);
 if info->'return_policy' is distinct from '{"allowed":false,"days":0,"refund_delivery":false}'::jsonb then raise exception 'product policy must override category';end if;
 if jsonb_array_length(info->'ratings')<>5 then raise exception 'missing rating buckets';end if;
 if (select sum((x->>'count')::bigint) from jsonb_array_elements(info->'ratings') x)<>(public.overback_product_review_summary(p)->>'count')::bigint then raise exception 'public review totals differ';end if;
 if public.overback_product_public_information('34050000-0000-4000-8000-000000000021') is not null then raise exception 'hidden category leaked';end if;
end $test$;
set local role anon;
do $test$ begin
 if public.overback_product_public_information('34050000-0000-4000-8000-000000000020') is null then raise exception 'public product facts denied';end if;
 begin perform count(*) from overback_private.return_policies;raise exception 'private policy access';exception when insufficient_privilege then null;end;
 begin perform count(*) from overback_private.product_reviews;raise exception 'private review access';exception when insufficient_privilege then null;end;
end $test$;
reset role;
rollback to savepoint product_public_information;
release savepoint product_public_information;
