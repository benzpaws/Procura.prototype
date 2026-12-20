-- Run ONCE. Copy the returned worker_secret into private Google Apps Script
-- Script Properties. Never commit the generated secret or a service-role key.
with s as (select encode(extensions.gen_random_bytes(32),'hex') as secret),
 upserted as (
 insert into procura_private.mail_config(id,secret_hash)
 select true,extensions.digest(secret,'sha256') from s
 on conflict(id) do update set secret_hash=excluded.secret_hash returning id
 )
select s.secret as worker_secret from s cross join upserted;
