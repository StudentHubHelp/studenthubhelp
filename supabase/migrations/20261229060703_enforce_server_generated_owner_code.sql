create or replace function private.assign_owner_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    -- Never accept a client-supplied owner code.
    new.owner_code := null;
  else
    -- Existing owner codes are immutable, including for privileged profile updates.
    if new.owner_code is distinct from old.owner_code then
      new.owner_code := old.owner_code;
    end if;
  end if;

  if lower(coalesce(new.role,'')) = 'owner' and new.owner_code is null then
    new.owner_code := 'OWN' || lpad(nextval('public.owner_code_seq')::text, 6, '0');
  end if;

  return new;
end;
$$;
revoke all on function private.assign_owner_code() from public, anon, authenticated;