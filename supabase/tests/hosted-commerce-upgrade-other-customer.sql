-- Local rollback-only fixture; matches the identity used by both transfer lifecycle tests.
reset role;
insert into auth.users(id,email,email_confirmed_at,is_anonymous) values('13b00000-0000-4000-8000-000000000020','returns-other-qa@example.invalid',now(),false);
insert into auth.sessions(id,user_id) values('13b00000-0000-4000-8000-000000000021','13b00000-0000-4000-8000-000000000020');
