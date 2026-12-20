-- Run AFTER you have created and confirmed your owner account in Supabase Auth.
-- Check the matching user first; this is the only account allowed admin access.
select id,email,email_confirmed_at from auth.users where lower(email)='brandwisepro@gmail.com';
insert into procura_private.admins(user_id)
select id from auth.users where lower(email)='brandwisepro@gmail.com' and email_confirmed_at is not null
on conflict do nothing;
-- Expect exactly one row. If zero, confirm the owner's account and run again.
select a.user_id,u.email from procura_private.admins a join auth.users u on u.id=a.user_id;
