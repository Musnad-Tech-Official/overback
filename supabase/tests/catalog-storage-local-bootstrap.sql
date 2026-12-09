-- Local SQL policy fixture only; not a Storage service integration test.
create schema storage;
create table storage.buckets(id text primary key,name text not null,public boolean not null,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid default gen_random_uuid() primary key,bucket_id text references storage.buckets(id),name text not null,metadata jsonb);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated,anon;
grant insert,select,update,delete on storage.objects to authenticated,anon;
