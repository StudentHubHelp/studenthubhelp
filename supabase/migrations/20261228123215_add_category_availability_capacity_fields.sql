alter table public.cafes add column if not exists available_seats integer;
alter table public.tiffins add column if not exists daily_meal_capacity integer;
alter table public.tiffins add column if not exists available_meal_slots integer;
alter table public.bookstores add column if not exists total_stock integer;
alter table public.bookstores add column if not exists available_stock integer;

do $$
begin
  if not exists (select 1 from pg_constraint where conname='cafes_available_seats_nonnegative') then
    alter table public.cafes add constraint cafes_available_seats_nonnegative check (available_seats is null or available_seats >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname='cafes_available_seats_lte_capacity') then
    alter table public.cafes add constraint cafes_available_seats_lte_capacity check (available_seats is null or seating_capacity is null or available_seats <= seating_capacity);
  end if;
  if not exists (select 1 from pg_constraint where conname='tiffins_daily_capacity_nonnegative') then
    alter table public.tiffins add constraint tiffins_daily_capacity_nonnegative check (daily_meal_capacity is null or daily_meal_capacity >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname='tiffins_available_slots_nonnegative') then
    alter table public.tiffins add constraint tiffins_available_slots_nonnegative check (available_meal_slots is null or available_meal_slots >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname='tiffins_available_slots_lte_capacity') then
    alter table public.tiffins add constraint tiffins_available_slots_lte_capacity check (available_meal_slots is null or daily_meal_capacity is null or available_meal_slots <= daily_meal_capacity);
  end if;
  if not exists (select 1 from pg_constraint where conname='bookstores_stock_nonnegative') then
    alter table public.bookstores add constraint bookstores_stock_nonnegative check ((total_stock is null or total_stock >= 0) and (available_stock is null or available_stock >= 0));
  end if;
  if not exists (select 1 from pg_constraint where conname='bookstores_available_stock_lte_total') then
    alter table public.bookstores add constraint bookstores_available_stock_lte_total check (available_stock is null or total_stock is null or available_stock <= total_stock);
  end if;
end $$;
