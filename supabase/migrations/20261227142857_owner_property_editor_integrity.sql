-- Phase 2: enforce valid numeric capacity and price values at the database boundary.
-- Existing rows were audited before this migration; no invalid values were found.

alter table public.hostels
  add constraint hostels_owner_bed_capacity_check
  check (
    (total_beds is null or total_beds >= 0)
    and (available_beds is null or available_beds >= 0)
    and (total_beds is null or available_beds is null or available_beds <= total_beds)
  ) not valid;

alter table public.hostels
  add constraint hostels_owner_costs_nonnegative_check
  check (
    (monthly_rent is null or monthly_rent >= 0)
    and (security_deposit is null or security_deposit >= 0)
    and (mess_charge is null or mess_charge >= 0)
  ) not valid;

alter table public.tiffins
  add constraint tiffins_owner_prices_nonnegative_check
  check (
    (price is null or price >= 0)
    and (delivery_charge is null or delivery_charge >= 0)
    and (monthly_plan is null or monthly_plan >= 0)
    and (weekly_plan is null or weekly_plan >= 0)
    and (daily_plan is null or daily_plan >= 0)
  ) not valid;

alter table public.libraries
  add constraint libraries_owner_seat_capacity_check
  check (
    (seating_capacity is null or seating_capacity >= 0)
    and (available_seats is null or available_seats >= 0)
    and (seating_capacity is null or available_seats is null or available_seats <= seating_capacity)
  ) not valid;

alter table public.libraries
  add constraint libraries_owner_fees_nonnegative_check
  check (
    (monthly_fee is null or monthly_fee >= 0)
    and (daily_fee is null or daily_fee >= 0)
  ) not valid;

alter table public.cafes
  add constraint cafes_owner_seating_nonnegative_check
  check (seating_capacity is null or seating_capacity >= 0) not valid;

alter table public.hostels validate constraint hostels_owner_bed_capacity_check;
alter table public.hostels validate constraint hostels_owner_costs_nonnegative_check;
alter table public.tiffins validate constraint tiffins_owner_prices_nonnegative_check;
alter table public.libraries validate constraint libraries_owner_seat_capacity_check;
alter table public.libraries validate constraint libraries_owner_fees_nonnegative_check;
alter table public.cafes validate constraint cafes_owner_seating_nonnegative_check;
