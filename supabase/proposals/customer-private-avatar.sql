-- Candidate only: private single avatar per verified customer.
-- The exact key prevents arbitrary names and unbounded object creation.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('customer-avatars','customer-avatars',false,2097152,array['image/jpeg','image/png','image/webp']);
create policy customer_avatar_read on storage.objects for select to authenticated
using(bucket_id='customer-avatars' and (select overback_private.checkout_customer()) and name=(select auth.uid())::text||'/avatar');
create policy customer_avatar_insert on storage.objects for insert to authenticated
with check(bucket_id='customer-avatars' and (select overback_private.checkout_customer()) and name=(select auth.uid())::text||'/avatar');
create policy customer_avatar_update on storage.objects for update to authenticated
using(bucket_id='customer-avatars' and (select overback_private.checkout_customer()) and name=(select auth.uid())::text||'/avatar')
with check(bucket_id='customer-avatars' and (select overback_private.checkout_customer()) and name=(select auth.uid())::text||'/avatar');
create policy customer_avatar_delete on storage.objects for delete to authenticated
using(bucket_id='customer-avatars' and (select overback_private.checkout_customer()) and name=(select auth.uid())::text||'/avatar');
