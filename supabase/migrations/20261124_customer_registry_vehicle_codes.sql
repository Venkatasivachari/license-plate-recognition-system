-- Create stable customer registry IDs for all owners and unique serials for vehicles.
-- Run after 20261123_repair_customer_registry_links.sql. Safe to rerun.

begin;

create sequence if not exists public.customer_registry_code_seq;
create or replace function public.next_customer_registry_code()
returns text
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  sequence_number bigint;
begin
  sequence_number := nextval('public.customer_registry_code_seq');
  return 'CUST-' || lpad(sequence_number::text, greatest(5, length(sequence_number::text)), '0');
end;
$$;

create table if not exists public.customer_registry (
  id uuid primary key default gen_random_uuid(),
  identity_key text not null unique,
  auth_user_id uuid unique references auth.users(id) on delete set null,
  customer_code text not null unique default public.next_customer_registry_code(),
  display_name text not null,
  email text,
  phone text,
  house_no text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.customer_registry enable row level security;
revoke all on public.customer_registry from anon, authenticated;
grant select, insert, update on public.customer_registry to service_role;
create index if not exists idx_customer_registry_email on public.customer_registry(email);
revoke all on function public.next_customer_registry_code() from public, anon, authenticated;
grant execute on function public.next_customer_registry_code() to service_role;

insert into public.customer_registry (
  identity_key, auth_user_id, customer_code, display_name, email, phone, house_no
)
select
  'auth:' || customer.id::text,
  customer.id,
  customer.customer_code,
  customer.display_name,
  lower(nullif(btrim(customer.email), '')),
  customer.phone,
  nullif(btrim(customer.house_no), '')
from public.customers as customer
on conflict (identity_key) do update
set auth_user_id = excluded.auth_user_id,
    customer_code = excluded.customer_code,
    display_name = excluded.display_name,
    email = coalesce(excluded.email, public.customer_registry.email),
    phone = coalesce(excluded.phone, public.customer_registry.phone),
    house_no = coalesce(excluded.house_no, public.customer_registry.house_no),
    updated_at = now();

select setval(
  'public.customer_registry_code_seq',
  greatest(coalesce(max(code_number), 0), 1),
  coalesce(max(code_number), 0) > 0
)
from (
  select substring(customer_code from '^CUST-([0-9]+)$')::bigint as code_number
  from public.customer_registry
  union all
  select substring(customer_code from '^CUST-([0-9]+)$')::bigint as code_number
  from public.customers
) as known_customer_codes;

with candidate_rows as (
  select
    case
      when nullif(btrim(vehicle.owner_email), '') is not null then
        'email:' || encode(digest('email|' || lower(btrim(vehicle.owner_email)), 'sha256'), 'hex')
      when nullif(regexp_replace(coalesce(vehicle.owner_phone, ''), '[^0-9]', '', 'g'), '') is not null
        and nullif(btrim(vehicle.owner_name), '') is not null then
        'contact:' || encode(
          digest(
            'contact|' || lower(btrim(vehicle.owner_name)) || '|' ||
            regexp_replace(vehicle.owner_phone, '[^0-9]', '', 'g'),
            'sha256'
          ),
          'hex'
        )
      else 'vehicle:' || regexp_replace(upper(vehicle.plate_number), '[^A-Z0-9]', '', 'g')
    end as identity_key,
    nullif(btrim(vehicle.owner_name), '') as display_name,
    lower(nullif(btrim(vehicle.owner_email), '')) as email,
    nullif(btrim(vehicle.owner_phone), '') as phone,
    nullif(btrim(vehicle.house_no), '') as house_no
  from public.vehicles as vehicle
  where vehicle.customer_id is null
),
registry_customers as (
  select
    identity_key,
    coalesce(min(display_name), 'Unknown') as display_name,
    min(email) as email,
    min(phone) as phone,
    case
      when count(distinct house_no) = 1 then min(house_no)
      else null
    end as house_no
  from candidate_rows
  group by identity_key
)
insert into public.customer_registry (identity_key, display_name, email, phone, house_no)
select identity_key, display_name, email, phone, house_no
from registry_customers
on conflict (identity_key) do nothing;

create sequence if not exists public.vehicle_code_seq;
create or replace function public.next_vehicle_code()
returns text
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  sequence_number bigint;
begin
  sequence_number := nextval('public.vehicle_code_seq');
  return 'VEH-' || lpad(sequence_number::text, greatest(5, length(sequence_number::text)), '0');
end;
$$;

alter table public.vehicles add column if not exists vehicle_code text;
alter table public.vehicles add column if not exists registry_customer_id uuid;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.vehicles'::regclass
      and conname = 'vehicles_registry_customer_id_fkey'
  ) then
    alter table public.vehicles
      add constraint vehicles_registry_customer_id_fkey
      foreign key (registry_customer_id)
      references public.customer_registry(id)
      on delete restrict;
  end if;
end;
$$;

with current_codes as (
  select coalesce(max(substring(vehicle_code from '^VEH-([0-9]+)$')::bigint), 0) as last_number
  from public.vehicles
),
unassigned_vehicles as (
  select
    id,
    row_number() over (order by created_at, id) as sequence_offset
  from public.vehicles
  where vehicle_code is null
)
update public.vehicles as vehicle
set vehicle_code = 'VEH-' || lpad(
  (current_codes.last_number + unassigned_vehicles.sequence_offset)::text,
  greatest(5, length((current_codes.last_number + unassigned_vehicles.sequence_offset)::text)),
  '0'
)
from unassigned_vehicles
cross join current_codes
where vehicle.id = unassigned_vehicles.id;

update public.vehicles as vehicle
set registry_customer_id = registry.id
from public.customer_registry as registry
where vehicle.registry_customer_id is null
  and registry.identity_key = case
    when vehicle.customer_id is not null then 'auth:' || vehicle.customer_id::text
    when nullif(btrim(vehicle.owner_email), '') is not null then
      'email:' || encode(digest('email|' || lower(btrim(vehicle.owner_email)), 'sha256'), 'hex')
    when nullif(regexp_replace(coalesce(vehicle.owner_phone, ''), '[^0-9]', '', 'g'), '') is not null
      and nullif(btrim(vehicle.owner_name), '') is not null then
      'contact:' || encode(
        digest(
          'contact|' || lower(btrim(vehicle.owner_name)) || '|' ||
          regexp_replace(vehicle.owner_phone, '[^0-9]', '', 'g'),
          'sha256'
        ),
        'hex'
      )
    else 'vehicle:' || regexp_replace(upper(vehicle.plate_number), '[^A-Z0-9]', '', 'g')
  end;

update public.vehicles as vehicle
set customer_code = registry.customer_code,
    house_no = coalesce(nullif(btrim(vehicle.house_no), ''), registry.house_no)
from public.customer_registry as registry
where vehicle.registry_customer_id = registry.id;

do $$
begin
  if exists (select 1 from public.vehicles where registry_customer_id is null) then
    raise exception 'Customer registry backfill did not map every vehicle.';
  end if;
  if exists (select 1 from public.vehicles where vehicle_code is null) then
    raise exception 'Vehicle serial backfill did not assign every vehicle.';
  end if;
end;
$$;

alter table public.vehicles alter column registry_customer_id set not null;
alter table public.vehicles alter column customer_code set not null;
alter table public.vehicles alter column vehicle_code set default public.next_vehicle_code();
alter table public.vehicles alter column vehicle_code set not null;
create unique index if not exists idx_vehicles_vehicle_code on public.vehicles(vehicle_code);
create index if not exists idx_vehicles_registry_customer_id on public.vehicles(registry_customer_id);

select setval(
  'public.vehicle_code_seq',
  greatest(coalesce(max(sequence_number), 0), 1),
  coalesce(max(sequence_number), 0) > 0
)
from (
  select substring(vehicle_code from '^VEH-([0-9]+)$')::bigint as sequence_number
  from public.vehicles
) as known_vehicle_codes;

revoke all on function public.next_vehicle_code() from public, anon, authenticated;
grant execute on function public.next_vehicle_code() to service_role;

commit;
