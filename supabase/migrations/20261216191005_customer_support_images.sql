-- Candidate: private, immutable, one image per existing customer message.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('support-images','support-images',false,2097152,array['image/jpeg','image/png','image/webp']);
create function overback_private.support_image_access(p_name text,p_write boolean)
returns boolean language plpgsql stable security definer set search_path='' as $fn$
declare t uuid;m uuid;
begin
 if not overback_private.checkout_customer() or p_name is null or p_name !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/image$' then return false;end if;
 begin t:=split_part(p_name,'/',1)::uuid;m:=split_part(p_name,'/',2)::uuid;exception when invalid_text_representation then return false;end;
 return exists(select 1 from overback_private.support_tickets s join overback_private.support_messages x on x.ticket_id=s.id where s.id=t and x.id=m and x.sender='customer'
 and (case when p_write then s.customer_id=auth.uid() and x.actor_id=auth.uid() and s.state='open' else s.customer_id=auth.uid() or overback_private.support_staff() end));
end $fn$;
revoke all on function overback_private.support_image_access(text,boolean) from public,anon,authenticated;
grant execute on function overback_private.support_image_access(text,boolean) to authenticated;
create policy support_image_insert on storage.objects for insert to authenticated with check(bucket_id='support-images' and overback_private.support_image_access(name,true));
create policy support_image_read on storage.objects for select to authenticated using(bucket_id='support-images' and overback_private.support_image_access(name,false));
create function overback_private.support_image_ids(p_ticket uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not overback_private.checkout_customer() or not exists(select 1 from overback_private.support_tickets t where t.id=p_ticket and (t.customer_id=auth.uid() or overback_private.support_staff())) then raise exception 'support_access_denied' using errcode='42501';end if;
 return coalesce((select jsonb_agg(m.id order by m.created_at,m.id) from overback_private.support_messages m join storage.objects o on o.bucket_id='support-images' and o.name=p_ticket::text||'/'||m.id::text||'/image' where m.ticket_id=p_ticket and m.sender='customer'),'[]'::jsonb);
end $fn$;
create function public.overback_support_image_ids(p_ticket uuid) returns jsonb language sql stable security invoker set search_path='' as $fn$ select overback_private.support_image_ids(p_ticket) $fn$;
revoke all on function overback_private.support_image_ids(uuid),public.overback_support_image_ids(uuid) from public,anon,authenticated;
grant execute on function overback_private.support_image_ids(uuid),public.overback_support_image_ids(uuid) to authenticated;
