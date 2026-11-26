-- Repair customer IDs and site values for vehicles registered before the
-- backend began checking customer-profile insert failures.
-- Run after schema.sql and the earlier migrations. Safe to rerun.

begin;

with ranked_codes as (
  select
    id,
    row_number() over (partition by customer_code order by created_at, id) as duplicate_rank
  from public.customers
),
last_sequence as (
  select coalesce(max(substring(customer_code from '^CUST-([0-9]+)$')::bigint), 0) as sequence_value
  from public.customers
),
replacement_codes as (
  select
    ranked_codes.id,
    last_sequence.sequence_value + row_number() over (order by ranked_codes.id) as sequence_number
  from ranked_codes
  cross join last_sequence
  where ranked_codes.duplicate_rank > 1
)
update public.customers as customer
set customer_code = 'CUST-' || lpad(replacement_codes.sequence_number::text, greatest(5, length(replacement_codes.sequence_number::text)), '0'),
    updated_at = now()
from replacement_codes
where customer.id = replacement_codes.id;

with missing_customers as (
  select
    vehicle.customer_id as id,
    coalesce(max(nullif(btrim(profile.display_name), '')), max(nullif(btrim(vehicle.owner_name), '')), 'Unknown') as display_name,
    max(nullif(btrim(vehicle.owner_email), '')) as email,
    max(nullif(btrim(vehicle.owner_phone), '')) as phone,
    max(nullif(btrim(vehicle.house_no), '')) as house_no
  from public.vehicles as vehicle
  left join public.customers as customer on customer.id = vehicle.customer_id
  left join public.profiles as profile on profile.id = vehicle.customer_id
  where vehicle.customer_id is not null
    and customer.id is null
  group by vehicle.customer_id
),
numbered_customers as (
  select
    missing_customers.*,
    row_number() over (order by missing_customers.id) as sequence_offset,
    (select coalesce(max(substring(customer_code from '^CUST-([0-9]+)$')::bigint), 0) from public.customers) as last_sequence
  from missing_customers
)
insert into public.customers (id, customer_code, display_name, email, phone, house_no)
select
  id,
  'CUST-' || lpad((last_sequence + sequence_offset)::text, greatest(5, length((last_sequence + sequence_offset)::text)), '0'),
  display_name,
  email,
  phone,
  house_no
from numbered_customers;

with vehicle_sites as (
  select
    customer_id,
    case
      when count(distinct nullif(btrim(house_no), '')) = 1 then max(nullif(btrim(house_no), ''))
      else null
    end as house_no
  from public.vehicles
  where customer_id is not null
  group by customer_id
)
update public.customers as customer
set house_no = vehicle_sites.house_no,
    updated_at = now()
from vehicle_sites
where customer.id = vehicle_sites.customer_id
  and nullif(btrim(customer.house_no), '') is null
  and vehicle_sites.house_no is not null;

update public.vehicles as vehicle
set customer_code = customer.customer_code,
    house_no = coalesce(nullif(btrim(vehicle.house_no), ''), customer.house_no)
from public.customers as customer
where vehicle.customer_id = customer.id
  and (
    vehicle.customer_code is distinct from customer.customer_code
    or (nullif(btrim(vehicle.house_no), '') is null and customer.house_no is not null)
  );

commit;
