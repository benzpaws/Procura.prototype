-- Run ONCE in a NEW Supabase project (SQL Editor). No real-money services.
begin;
create schema if not exists procura_private;
revoke all on schema procura_private from public, anon, authenticated;
create extension if not exists pgcrypto with schema extensions;
create table procura_private.admins(user_id uuid primary key references auth.users(id) on delete cascade);
create table procura_private.mail_config(id boolean primary key default true check(id),secret_hash bytea not null);
create table public.procura_settings(id boolean primary key default true check(id), config jsonb not null);
insert into public.procura_settings values(true,'{"brand":"Procura","announcement":"","accepting":true,"categories":["Vehicles","Watches & jewellery","Electronics","Machinery & equipment","Business supplies","Industrial & wholesale","Home & lifestyle","Other legal goods"],"plans":[{"name":"Pay as you go","price":0,"limit":0},{"name":"Starter","price":99,"limit":3},{"name":"Business","price":199,"limit":10},{"name":"Enterprise","price":500,"limit":30}],"fees":[10,7,5,3],"minimumFee":25}');
create table public.procura_profiles(user_id uuid primary key references auth.users(id) on delete cascade,email text not null,name text not null,kind text not null default 'Individual' check(kind in ('Individual','Business')),company text not null default '',destination text not null default '',plan text not null default 'Pay as you go' check(plan in ('Pay as you go','Starter','Business','Enterprise')),created_at timestamptz not null default now());
create table public.procura_requests(id text primary key,owner_id uuid not null references auth.users(id) on delete restrict,data jsonb not null,created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create index procura_requests_owner on public.procura_requests(owner_id,created_at desc);
create table public.procura_suppliers(id uuid primary key default gen_random_uuid(),data jsonb not null);
create table procura_private.mail_queue(request_id text primary key references public.procura_requests(id) on delete cascade,payload jsonb not null, state text not null default 'pending' check(state in ('pending','sending','sent','failed')),attempts int not null default 0,lease uuid,lease_until timestamptz,available_at timestamptz not null default now(),last_error text,sent_at timestamptz);
alter table public.procura_settings enable row level security;
alter table public.procura_profiles enable row level security;
alter table public.procura_requests enable row level security;
alter table public.procura_suppliers enable row level security;
revoke all on public.procura_settings,public.procura_profiles,public.procura_requests,public.procura_suppliers from anon,authenticated,public;
grant select on public.procura_settings to anon,authenticated;
grant select on public.procura_profiles,public.procura_requests,public.procura_suppliers to authenticated;
create function public.procura_is_owner() returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from procura_private.admins where user_id=auth.uid())$$;
create function public.procura_is_admin() returns boolean language sql stable security definer set search_path='' as $$select public.procura_is_owner() and coalesce(auth.jwt()->>'aal','aal1')='aal2'$$;
revoke all on function public.procura_is_owner(),public.procura_is_admin() from public,anon,authenticated;
grant execute on function public.procura_is_owner(),public.procura_is_admin() to authenticated;
create policy settings_read on public.procura_settings for select to anon,authenticated using(true);
create policy profiles_read on public.procura_profiles for select to authenticated using(user_id=auth.uid() or public.procura_is_admin());
create policy requests_read on public.procura_requests for select to authenticated using((owner_id=auth.uid() and not public.procura_is_owner()) or public.procura_is_admin());
create policy suppliers_read on public.procura_suppliers for select to authenticated using(public.procura_is_admin());
-- Helpers, not exposed as RPC.
create function procura_private.text_field(p jsonb,k text,n int,required boolean default false) returns text language plpgsql immutable set search_path='' as $$declare v text:=trim(coalesce(p->>k,''));begin if length(v)>n or (required and v='') then raise exception 'Invalid field: %',k;end if;return v;end$$;
create function procura_private.amount(p jsonb,k text,low numeric default 0,high numeric default 1000000000) returns numeric language plpgsql immutable set search_path='' as $$declare v numeric;begin if coalesce(p->>k,'')!~'^[0-9]+(\.[0-9]{1,2})?$' then raise exception 'Invalid amount: %',k;end if;v:=(p->>k)::numeric;if v<low or v>high then raise exception 'Invalid amount: %',k;end if;return v;end$$;
create function procura_private.event(label text,actor text) returns jsonb language sql stable set search_path='' as $$select jsonb_build_object('at',now(),'label',label,'actor',actor)$$;
create function procura_private.require_user() returns uuid language plpgsql stable security definer set search_path='' as $$begin if auth.uid() is null or not exists(select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null) then raise exception 'Confirmed email sign-in required';end if;return auth.uid();end$$;
create function public.procura_profile(p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path='' as $$declare u uuid:=procura_private.require_user();r public.procura_profiles;e text;begin
 select email into e from auth.users where id=u;
 insert into public.procura_profiles(user_id,email,name) values(u,e,split_part(e,'@',1)) on conflict(user_id) do nothing;
 if p<>'{}'::jsonb then
 if coalesce(p->>'kind','') not in ('Individual','Business') then raise exception 'Invalid account type';end if;
 update public.procura_profiles set name=procura_private.text_field(p,'name',80,true),kind=p->>'kind',company=procura_private.text_field(p,'company',100),destination=procura_private.text_field(p,'destination',150) where user_id=u;end if;
 select * into r from public.procura_profiles where user_id=u;return to_jsonb(r);
end$$;
create function public.procura_set_plan(p_plan text,p_customer uuid default null) returns void language plpgsql security definer set search_path='' as $$declare u uuid:=procura_private.require_user();begin
 if p_plan is null or p_plan not in ('Pay as you go','Starter','Business','Enterprise') then raise exception 'Invalid plan';end if;
 if p_customer is not null then if not public.procura_is_admin() then raise exception 'Admin MFA required';end if;u:=p_customer;
 elsif public.procura_is_owner() then raise exception 'Use customer management';end if;
 update public.procura_profiles set plan=p_plan where user_id=u;
end$$;
create function public.procura_create_request(p jsonb) returns text language plpgsql security definer set search_path='' as $$
declare u uuid:=procura_private.require_user();c jsonb;pr public.procura_profiles;v_id text:='PR-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,16));d jsonb;cat text;ft text;lim int;q numeric;deadline text;link text;
begin
 if public.procura_is_owner() then raise exception 'Use a separate buyer account for requests';end if;
 select config into c from public.procura_settings st where st.id;
 if not (c->>'accepting')::boolean then raise exception 'New requests are paused';end if;
 select * into pr from public.procura_profiles where user_id=u for update;
 if not found then raise exception 'Complete your profile first';end if;
 cat:=procura_private.text_field(p,'category',100,true);if not (c->'categories' ? cat) then raise exception 'Invalid category';end if;
 ft:=p->>'feeType';if ft is null or ft not in ('Subscription','One-time') then raise exception 'Invalid service';end if;
 if ft='Subscription' then
 select (x->>'limit')::int into lim from jsonb_array_elements(c->'plans') x where x->>'name'=pr.plan;
 if coalesce(lim,0)<=0 or (select count(*) from public.procura_requests r where r.owner_id=u and r.data->>'feeType'='Subscription' and r.data->>'status' not in ('Cancelled','Completed'))>=lim then raise exception 'Subscription request limit reached';end if;
 end if;
 q:=procura_private.amount(p,'quantity',1,1000000);if q<>trunc(q) then raise exception 'Quantity must be whole';end if;
 deadline:=procura_private.text_field(p,'deadline',10);if deadline<>'' then perform deadline::date;end if;
 link:=procura_private.text_field(p,'link',500);if link<>'' and link!~*'^https?://' then raise exception 'Invalid reference URL';end if;
 d:=jsonb_build_object('id',v_id,'title',procura_private.text_field(p,'title',120,true),'category',cat,'quantity',q,'budget',procura_private.amount(p,'budget'),'destination',procura_private.text_field(p,'destination',150,true),'details',procura_private.text_field(p,'details',2000,true),'deadline',deadline,'link',link,'feeType',ft,'buyerName',pr.name,'buyerEmail',pr.email,'buyerType',pr.kind,'status','Submitted','created',now(),'updated',now(),'quotes','[]'::jsonb,'selectedQuote',null,'payment',null,'tracking',null,'events',jsonb_build_array(procura_private.event('Request submitted','Buyer')),'messages','[]'::jsonb);
 insert into public.procura_requests values(v_id,u,d,now(),now());
 insert into procura_private.mail_queue(request_id,payload) values(v_id,d - 'quotes' - 'events' - 'messages' - 'payment' - 'tracking');
 return v_id;
end$$;
create function public.procura_request_action(p_id text,p_action text,p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=procura_private.require_user();r public.procura_requests;d jsonb;s text;admin boolean:=public.procura_is_admin();actor text;event_label text;q jsonb;amount_fee numeric;pv numeric;sh numeric;oth numeric;url text;newstatus text;
begin
 if public.procura_is_owner() and not admin then raise exception 'Admin MFA required';end if;
 select * into r from public.procura_requests where id=p_id for update;
 if not found or (not admin and r.owner_id<>u) then raise exception 'Request not found';end if;
 d:=r.data;s:=d->>'status';newstatus:=s;actor:=case when admin then 'Operations' else 'Buyer' end;
 if p_action='message' then
  d:=jsonb_set(d,'{messages}',(d->'messages')||jsonb_build_array(jsonb_build_object('actor',actor,'text',procura_private.text_field(p,'message',1500,true),'at',now())));
  event_label:='Message added';
 elsif p_action='source' and admin and s='Submitted' then newstatus:='Sourcing';event_label:='Sourcing started';
 elsif p_action='quote' and admin and s in ('Submitted','Sourcing','Quotes ready') then
  if jsonb_array_length(d->'quotes')>=20 then raise exception 'Quote limit reached';end if;
  pv:=procura_private.amount(p,'price',.01);sh:=procura_private.amount(p,'shipping');oth:=procura_private.amount(p,'other');amount_fee:=case when d->>'feeType'='One-time' then procura_private.amount(p,'fee') else 0 end;
  q:=jsonb_build_object('id',gen_random_uuid(),'supplier',procura_private.text_field(p,'supplier',120,true),'price',pv,'shipping',sh,'other',oth,'fee',amount_fee,'eta',procura_private.text_field(p,'eta',100,true),'notes',procura_private.text_field(p,'notes',1500,true));
  d:=jsonb_set(d,'{quotes}',(d->'quotes')||jsonb_build_array(q));newstatus:='Quotes ready';event_label:='Quotation added: '||(q->>'supplier');
 elsif p_action='approve' and not admin and s='Quotes ready' then
  select x into q from jsonb_array_elements(d->'quotes') x where x->>'id'=p->>'quoteId';if q is null then raise exception 'Quotation not found';end if;
  d:=jsonb_set(d,'{selectedQuote}',q->'id');newstatus:='Awaiting payment';event_label:='Accepted quotation from '||(q->>'supplier');
 elsif p_action='pay' and not admin and s='Awaiting payment' then
  select x into q from jsonb_array_elements(d->'quotes') x where x->>'id'=d->>'selectedQuote';if q is null then raise exception 'No accepted quotation';end if;
  pv:=(q->>'price')::numeric;sh:=(q->>'shipping')::numeric;oth:=(q->>'other')::numeric;amount_fee:=(q->>'fee')::numeric;
  d:=jsonb_set(d,'{payment}',jsonb_build_object('id','DEMO-'||gen_random_uuid()::text,'product',pv,'shipping',sh,'other',oth,'fee',amount_fee,'total',pv+sh+oth+amount_fee,'state','Held (simulated)','paidAt',now()));
  newstatus:='Funds held (demo)';event_label:='Simulated payment held — no money moved';
 elsif p_action='dispatch' and admin and s='Funds held (demo)' then
  url:=procura_private.text_field(p,'url',500);if url<>'' and url!~*'^https?://' then raise exception 'Invalid tracking URL';end if;
  q:=jsonb_build_object('carrier',procura_private.text_field(p,'carrier',120,true),'number',procura_private.text_field(p,'number',120,true),'eta',procura_private.text_field(p,'eta',30),'url',url);
  d:=jsonb_set(d,'{tracking}',q);newstatus:='In transit';event_label:='Shipment dispatched by '||(q->>'carrier');
 elsif p_action='delivered' and admin and s='In transit' then newstatus:='Delivered';event_label:='Delivery reported by operations';
 elsif p_action='release' and not admin and s='Delivered' then
  d:=jsonb_set(d,'{payment}',(d->'payment')||jsonb_build_object('state','Released (simulated)','completedAt',now()));newstatus:='Completed';event_label:='Buyer confirmed delivery; demo funds released';
 elsif p_action='cancel' and s in ('Submitted','Sourcing','Quotes ready','Awaiting payment') then newstatus:='Cancelled';event_label:='Request cancelled before payment';
 elsif p_action='dispute' and not admin and s in ('Funds held (demo)','In transit','Delivered') then
  d:=jsonb_set(d,'{payment,state}',to_jsonb('Frozen (simulated)'::text));d:=d||jsonb_build_object('dispute',procura_private.text_field(p,'reason',1500,true));newstatus:='Disputed';event_label:='Dispute raised; simulated funds frozen';
 elsif p_action='refund' and admin and s='Disputed' then
  d:=jsonb_set(d,'{payment}',(d->'payment')||jsonb_build_object('state','Refunded (simulated)','completedAt',now()));newstatus:='Cancelled';event_label:='Demo dispute resolved by simulated refund';
 else raise exception 'Action not permitted at this stage';end if;
 d:=d||jsonb_build_object('status',newstatus,'updated',now(),'events',jsonb_build_array(procura_private.event(event_label,actor))||(d->'events'));
 update public.procura_requests set data=d,updated_at=now() where id=p_id;return d;
end$$;
create function public.procura_save_supplier(p jsonb) returns void language plpgsql security definer set search_path='' as $$declare d jsonb;sid uuid;begin
 if not public.procura_is_admin() then raise exception 'Admin MFA required';end if;
 d:=jsonb_build_object('name',procura_private.text_field(p,'name',120,true),'category',procura_private.text_field(p,'category',100,true),'country',procura_private.text_field(p,'country',100,true),'contact',procura_private.text_field(p,'contact',150),'notes',procura_private.text_field(p,'notes',1000));
 if coalesce(p->>'id','')='' then insert into public.procura_suppliers(data) values(d);else sid:=(p->>'id')::uuid;update public.procura_suppliers set data=d where id=sid;if not found then raise exception 'Supplier not found';end if;end if;
end$$;
create function public.procura_update_settings(p jsonb) returns void language plpgsql security definer set search_path='' as $$declare c jsonb;cats jsonb;plans jsonb;fees jsonb;item jsonb;nm text;seen text[]:='{}';newplans jsonb:='[]';f jsonb;newfees jsonb:='[]';i int:=0;begin
 if not public.procura_is_admin() then raise exception 'Admin MFA required';end if;
 cats:=p->'categories';plans:=p->'plans';fees:=p->'fees';
 if jsonb_typeof(cats) is distinct from 'array' or jsonb_array_length(cats) not between 1 and 40 or jsonb_typeof(plans) is distinct from 'array' or jsonb_array_length(plans)<>4 or jsonb_typeof(fees) is distinct from 'array' or jsonb_array_length(fees)<>4 or jsonb_typeof(p->'accepting') is distinct from 'boolean' then raise exception 'Invalid settings';end if;
 for item in select * from jsonb_array_elements(cats) loop if jsonb_typeof(item)<>'string' or length(trim(item#>>'{}')) not between 1 and 100 then raise exception 'Invalid category';end if;end loop;
 for item in select * from jsonb_array_elements(plans) loop nm:=item->>'name';if nm is null or nm not in ('Pay as you go','Starter','Business','Enterprise') or nm=any(seen) then raise exception 'Invalid plan';end if;seen:=array_append(seen,nm);
 newplans:=newplans||jsonb_build_array(jsonb_build_object('name',nm,'price',case when nm='Pay as you go' then 0 else procura_private.amount(item,'price',0,100000) end,'limit',case when nm='Pay as you go' then 0 else trunc(procura_private.amount(item,'limit',1,1000)) end));end loop;
 for f in select * from jsonb_array_elements(fees) loop newfees:=newfees||jsonb_build_array(procura_private.amount(jsonb_build_object('fee',f),'fee',0,100));end loop;
 c:=jsonb_build_object('brand',procura_private.text_field(p,'brand',40,true),'announcement',procura_private.text_field(p,'announcement',300),'accepting',p->'accepting','categories',cats,'plans',newplans,'fees',newfees,'minimumFee',procura_private.amount(p,'minimumFee',0,10000));
 update public.procura_settings set config=c where id;
end$$;
-- Mail polling: narrowly scoped, secret-protected, no service-role key in Google.
create function procura_private.verify_mail(p_secret text) returns void language plpgsql stable security definer set search_path='' as $$begin
 if length(coalesce(p_secret,''))<32 or not exists(select 1 from procura_private.mail_config where id and secret_hash=extensions.digest(p_secret,'sha256')) then raise exception 'Unauthorized mail worker';end if;
end$$;
create function public.procura_claim_mail(p_secret text) returns jsonb language plpgsql security definer set search_path='' as $$declare jobs jsonb;begin
 perform procura_private.verify_mail(p_secret);
 with picked as (select request_id from procura_private.mail_queue where ((state in ('pending','failed') and available_at<=now()) or (state='sending' and lease_until<now())) and attempts<8 order by available_at limit 10 for update skip locked), updated as (
 update procura_private.mail_queue q set state='sending',attempts=q.attempts+1,lease=gen_random_uuid(),lease_until=now()+interval '15 minutes' from picked p where q.request_id=p.request_id returning q.request_id,q.payload,q.lease)
 select coalesce(jsonb_agg(to_jsonb(updated)),'[]') into jobs from updated;return jobs;
end$$;
create function public.procura_finish_mail(p_secret text,p_id text,p_lease uuid,p_success boolean,p_error text default '') returns void language plpgsql security definer set search_path='' as $$begin
 perform procura_private.verify_mail(p_secret);
 update procura_private.mail_queue set state=case when p_success then 'sent' else 'failed' end,sent_at=case when p_success then now() else null end,last_error=case when p_success then null else left(coalesce(p_error,''),500) end,available_at=now()+interval '5 minutes',lease=null,lease_until=null where request_id=p_id and state='sending' and lease=p_lease;
 if not found then raise exception 'Lease expired or unknown';end if;
end$$;
create function public.procura_mail_status() returns jsonb language plpgsql security definer set search_path='' as $$declare x jsonb;begin if not public.procura_is_admin() then raise exception 'Admin MFA required';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',request_id,'state',state,'attempts',attempts,'sentAt',sent_at,'error',last_error) order by available_at desc),'[]') into x from procura_private.mail_queue;return x;end$$;
create function public.procura_retry_mail(p_id text) returns void language plpgsql security definer set search_path='' as $$begin if not public.procura_is_admin() then raise exception 'Admin MFA required';end if;
 update procura_private.mail_queue set state='pending',attempts=0,available_at=now(),last_error=null,lease=null,lease_until=null where request_id=p_id and (state='failed' or (state='sending' and lease_until<now()));if not found then raise exception 'Only failed or expired notifications may be retried';end if;end$$;
-- Explicit execute grants; nothing grants broad write access.
revoke all on function public.procura_profile(jsonb),public.procura_set_plan(text,uuid),public.procura_create_request(jsonb),public.procura_request_action(text,text,jsonb),public.procura_save_supplier(jsonb),public.procura_update_settings(jsonb),public.procura_mail_status(),public.procura_retry_mail(text),public.procura_claim_mail(text),public.procura_finish_mail(text,text,uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.procura_profile(jsonb),public.procura_set_plan(text,uuid),public.procura_create_request(jsonb),public.procura_request_action(text,text,jsonb),public.procura_save_supplier(jsonb),public.procura_update_settings(jsonb),public.procura_mail_status(),public.procura_retry_mail(text) to authenticated;
grant execute on function public.procura_claim_mail(text),public.procura_finish_mail(text,text,uuid,boolean,text) to anon;
revoke all on all functions in schema procura_private from public,anon,authenticated;
commit;
