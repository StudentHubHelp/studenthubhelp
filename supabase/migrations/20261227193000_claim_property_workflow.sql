-- Claim Property workflow: normalized category resolution, private evidence storage, one review RPC.
alter table public.claim_requests
  add column if not exists property_name text,
  add column if not exists property_url text,
  add column if not exists owner_email text,
  add column if not exists owner_address text,
  add column if not exists proof_path text,
  add column if not exists proof_type text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.claim_requests'::regclass
      and conname = 'claim_requests_proof_type_check'
  ) then
    alter table public.claim_requests
      add constraint claim_requests_proof_type_check
      check (proof_type is null or proof_type in (
        'ownership_document',
        'rent_lease_agreement',
        'management_authorization_letter'
      ));
  end if;
end $$;

create index if not exists claim_requests_property_url_idx
  on public.claim_requests (property_url);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'claim-ownership-proofs',
  'claim-ownership-proofs',
  false,
  10485760,
  array['application/pdf','image/jpeg','image/png']
)
on conflict (id) do update
set public = false,
    file_size_limit = 10485760,
    allowed_mime_types = array['application/pdf','image/jpeg','image/png'];

drop policy if exists claim_proof_owner_upload on storage.objects;
create policy claim_proof_owner_upload
on storage.objects for insert to authenticated
with check (
  bucket_id = 'claim-ownership-proofs'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and private.is_active_owner()
);

drop policy if exists claim_proof_owner_read on storage.objects;
create policy claim_proof_owner_read
on storage.objects for select to authenticated
using (
  bucket_id = 'claim-ownership-proofs'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or public.is_admin()
  )
);

create or replace function public.submit_owner_claim_request(
  p_property_url text,
  p_property_name text,
  p_owner_name text,
  p_owner_email text,
  p_owner_phone text,
  p_owner_address text,
  p_message text,
  p_proof_path text,
  p_proof_type text
)
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_url text := btrim(coalesce(p_property_url, ''));
  v_path text;
  v_parts text[];
  v_property_type text;
  v_table text;
  v_lookup text;
  v_property record;
  v_claim_id bigint;
  v_name_matches integer := 0;
  v_proof_type text := lower(btrim(coalesce(p_proof_type, '')));
  v_proof_path text := btrim(coalesce(p_proof_path, ''));
begin
  if auth.uid() is null then
    raise exception 'Please sign in before submitting a property claim';
  end if;

  if not private.is_active_owner() then
    raise exception 'An active owner account is required to submit a property claim';
  end if;

  if v_url !~* '^https://(www\.)?studenthubhelp\.in(/|$)' then
    raise exception 'Enter a valid StudentHubHelp property URL';
  end if;

  if length(btrim(coalesce(p_property_name, ''))) not between 2 and 180
     or length(btrim(coalesce(p_owner_name, ''))) not between 2 and 100
     or length(btrim(coalesce(p_owner_email, ''))) not between 5 and 320
     or btrim(coalesce(p_owner_email, '')) !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
     or length(btrim(coalesce(p_owner_phone, ''))) not between 7 and 20
     or length(btrim(coalesce(p_owner_address, ''))) not between 5 and 500 then
    raise exception 'Please provide valid property and owner details';
  end if;

  if v_proof_type not in (
    'ownership_document',
    'rent_lease_agreement',
    'management_authorization_letter'
  ) then
    raise exception 'Select a valid ownership proof document type';
  end if;

  if v_proof_path = ''
     or (storage.foldername(v_proof_path))[1] <> auth.uid()::text
     or not exists (
       select 1 from storage.objects
       where bucket_id = 'claim-ownership-proofs'
         and name = v_proof_path
     ) then
    raise exception 'Upload a valid ownership proof document before submitting';
  end if;

  v_path := regexp_replace(split_part(split_part(v_url, '?', 1), '#', 1), '^https://[^/]+', '', 'i');
  v_parts := regexp_match(v_path, '/properties/(hostel|tiffin|library|cafe|bookstore)/([^/?#]+)', 'i');

  if v_parts is null then
    raise exception 'The URL must point to an existing StudentHubHelp property details page';
  end if;

  v_property_type := lower(v_parts[1]);
  v_lookup := v_parts[2];

  v_table := case v_property_type
    when 'hostel' then 'hostels'
    when 'tiffin' then 'tiffins'
    when 'library' then 'libraries'
    when 'cafe' then 'cafes'
    when 'bookstore' then 'bookstores'
  end;

  execute format(
    'select id::text as id, name, owner_id from public.%I where slug = $1 limit 1',
    v_table
  ) into v_property using v_lookup;

  if not found then
    execute format(
      'select id::text as id, name, owner_id from public.%I where id::text = $1 limit 1',
      v_table
    ) into v_property using v_lookup;
  end if;

  if not found then
    execute format(
      $sql$select count(*) from public.%I where lower(btrim(coalesce(name, ''))) = lower(btrim($1))$sql$,
      v_table
    ) into v_name_matches using p_property_name;

    if v_name_matches = 1 then
      execute format(
        $sql$select id::text as id, name, owner_id from public.%I where lower(btrim(coalesce(name, ''))) = lower(btrim($1)) limit 1$sql$,
        v_table
      ) into v_property using p_property_name;
    elsif v_name_matches > 1 then
      raise exception 'The property name is not unique in this category; please contact support';
    else
      raise exception 'No matching property was found for the supplied URL and property name';
    end if;
  end if;

  if v_property.owner_id is not null then
    raise exception 'This property is already linked to an owner account';
  end if;

  insert into public.claim_requests (
    property_id,
    property_type,
    owner_id,
    owner_name,
    owner_phone,
    message,
    property_name,
    property_url,
    owner_email,
    owner_address,
    proof_path,
    proof_type,
    status
  ) values (
    v_property.id,
    v_property_type,
    auth.uid(),
    btrim(p_owner_name),
    btrim(p_owner_phone),
    nullif(btrim(coalesce(p_message, '')), ''),
    btrim(p_property_name),
    v_url,
    lower(btrim(p_owner_email)),
    btrim(p_owner_address),
    v_proof_path,
    v_proof_type,
    'pending'
  )
  returning id into v_claim_id;

  return v_claim_id;
end;
$function$;

create or replace function public.admin_review_claim_request(
  p_claim_id bigint,
  p_action text,
  p_admin_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_claim public.claim_requests%rowtype;
  v_action text := lower(btrim(coalesce(p_action, '')));
  v_table text;
  v_rows integer;
begin
  if not public.is_admin() then
    raise exception 'Active administrator authorization required';
  end if;

  if v_action not in ('approve', 'reject') then
    raise exception 'Action must be approve or reject';
  end if;

  select * into v_claim
  from public.claim_requests
  where id = p_claim_id
  for update;

  if not found then
    raise exception 'Claim request not found';
  end if;

  if lower(coalesce(v_claim.status, '')) <> 'pending' then
    raise exception 'This claim request has already been reviewed';
  end if;

  if v_action = 'reject' then
    update public.claim_requests
    set status = 'rejected',
        admin_note = nullif(btrim(coalesce(p_admin_note, '')), ''),
        updated_at = now()
    where id = v_claim.id and status = 'pending';

    return jsonb_build_object(
      'success', true,
      'claim_id', v_claim.id,
      'status', 'rejected'
    );
  end if;

  if v_claim.proof_path is null
     or not exists (
       select 1 from storage.objects
       where bucket_id = 'claim-ownership-proofs'
         and name = v_claim.proof_path
     ) then
    raise exception 'Ownership proof is missing; approval is blocked';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = v_claim.owner_id
      and lower(coalesce(role, '')) = 'owner'
      and lower(coalesce(status, 'active')) = 'active'
  ) then
    raise exception 'Claimant is no longer an active owner account';
  end if;

  v_table := case lower(v_claim.property_type)
    when 'hostel' then 'hostels'
    when 'tiffin' then 'tiffins'
    when 'library' then 'libraries'
    when 'cafe' then 'cafes'
    when 'bookstore' then 'bookstores'
    else null
  end;

  if v_table is null then
    raise exception 'Unsupported property category: %', v_claim.property_type;
  end if;

  execute format(
    $sql$update public.%I
       set owner_id = $1,
           owner_name = coalesce(nullif($2, ''), owner_name),
           email = coalesce(nullif($3, ''), email),
           updated_at = now()
     where id::text = $4
       and owner_id is null$sql$,
    v_table
  )
  using v_claim.owner_id, v_claim.owner_name, v_claim.owner_email, v_claim.property_id;

  get diagnostics v_rows = row_count;

  if v_rows <> 1 then
    raise exception 'Property was not found or is already linked to an owner';
  end if;

  update public.claim_requests
  set status = 'approved',
      admin_note = nullif(btrim(coalesce(p_admin_note, '')), ''),
      updated_at = now()
  where id = v_claim.id and status = 'pending';

  if not found then
    raise exception 'Claim request status changed during review';
  end if;

  return jsonb_build_object(
    'success', true,
    'claim_id', v_claim.id,
    'property_id', v_claim.property_id,
    'property_type', v_claim.property_type,
    'owner_id', v_claim.owner_id,
    'status', 'approved'
  );
end;
$function$;

revoke all on function public.submit_owner_claim_request(text,text,text,text,text,text,text,text,text) from public, anon;
grant execute on function public.submit_owner_claim_request(text,text,text,text,text,text,text,text,text) to authenticated;

revoke all on function public.admin_review_claim_request(bigint,text,text) from public, anon;
grant execute on function public.admin_review_claim_request(bigint,text,text) to authenticated;

-- Disable legacy claim-review entry points so all admin decisions use one audited RPC.
revoke all on function public.admin_approve_claim_request(bigint) from public, anon, authenticated;
revoke all on function public.approve_claim_request(bigint) from public, anon, authenticated;
revoke all on function public.reject_claim_request(bigint,text) from public, anon, authenticated;
revoke all on function public.process_owner_claim(bigint,text,text) from public, anon, authenticated;
