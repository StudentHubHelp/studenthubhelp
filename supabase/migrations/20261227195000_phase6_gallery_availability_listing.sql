-- Phase 6: gallery integrity, listing workflow validation and availability safeguards.
-- No booking, payment, rent collection or occupancy workflow is introduced.

ALTER TABLE public.listing_requests
  ADD COLUMN IF NOT EXISTS image_paths text[] NOT NULL DEFAULT '{}'::text[];

CREATE UNIQUE INDEX IF NOT EXISTS listing_requests_owner_pending_identity_uidx
ON public.listing_requests (
  owner_id, lower(btrim(name)), lower(btrim(category)), lower(btrim(city)), lower(btrim(area))
)
WHERE owner_id IS NOT NULL AND lower(coalesce(status, 'pending')) = 'pending';

CREATE UNIQUE INDEX IF NOT EXISTS owner_property_images_property_image_uidx
ON public.owner_property_images (property_table, property_id, image_url);

CREATE UNIQUE INDEX IF NOT EXISTS owner_property_images_one_main_per_property_uidx
ON public.owner_property_images (property_table, property_id) WHERE is_main = true;

CREATE UNIQUE INDEX IF NOT EXISTS property_images_property_image_uidx
ON public.property_images (property_table, property_id, image_url);

CREATE OR REPLACE FUNCTION private.enforce_owner_gallery_single_main()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  IF current_setting('studenthubhelp.gallery_main_sync', true) = 'on' THEN RETURN NEW; END IF;
  IF NEW.is_main THEN
    PERFORM set_config('studenthubhelp.gallery_main_sync', 'on', true);
    UPDATE public.owner_property_images
       SET is_main = false, sort_order = GREATEST(COALESCE(sort_order, 1), 1)
     WHERE property_table = NEW.property_table AND property_id = NEW.property_id
       AND is_main = true AND id IS DISTINCT FROM NEW.id;
    PERFORM set_config('studenthubhelp.gallery_main_sync', 'off', true);
    NEW.sort_order := 0;
  ELSE
    NEW.sort_order := GREATEST(COALESCE(NEW.sort_order, 1), 1);
    IF TG_OP = 'INSERT' THEN
      IF NOT EXISTS (SELECT 1 FROM public.owner_property_images
        WHERE property_table = NEW.property_table AND property_id = NEW.property_id AND is_main = true) THEN
        NEW.is_main := true; NEW.sort_order := 0;
      END IF;
    ELSIF OLD.is_main THEN
      IF NOT EXISTS (SELECT 1 FROM public.owner_property_images
        WHERE property_table = NEW.property_table AND property_id = NEW.property_id
          AND is_main = true AND id IS DISTINCT FROM NEW.id) THEN
        NEW.is_main := true; NEW.sort_order := 0;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION private.restore_owner_gallery_main_after_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_property_table text;
  v_property_id text;
  v_next_id bigint;
  v_restore boolean := false;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_property_table := OLD.property_table;
    v_property_id := OLD.property_id;
    v_restore := OLD.is_main;
  ELSIF TG_OP = 'UPDATE' AND OLD.is_main
    AND (OLD.property_table IS DISTINCT FROM NEW.property_table OR OLD.property_id IS DISTINCT FROM NEW.property_id) THEN
    v_property_table := OLD.property_table;
    v_property_id := OLD.property_id;
    v_restore := true;
  END IF;

  IF v_restore THEN
    SELECT id INTO v_next_id
    FROM public.owner_property_images
    WHERE property_table = v_property_table AND property_id = v_property_id
    ORDER BY sort_order ASC NULLS LAST, created_at ASC NULLS LAST, id ASC
    LIMIT 1;

    IF v_next_id IS NOT NULL THEN
      PERFORM set_config('studenthubhelp.gallery_main_sync', 'on', true);
      UPDATE public.owner_property_images
      SET is_main = (id = v_next_id),
          sort_order = CASE WHEN id = v_next_id THEN 0 ELSE GREATEST(COALESCE(sort_order, 1), 1) END
      WHERE property_table = v_property_table AND property_id = v_property_id;
      PERFORM set_config('studenthubhelp.gallery_main_sync', 'off', true);
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION private.sync_owner_gallery_property(p_property_table text, p_property_id text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_main_url text;
  v_images_json text;
  v_parent_exists boolean;
  v_rows integer;
BEGIN
  IF p_property_table NOT IN ('hostels', 'tiffins', 'libraries', 'cafes', 'bookstores') THEN
    RAISE EXCEPTION 'Unsupported gallery property table: %', p_property_table;
  END IF;

  EXECUTE format('SELECT EXISTS (SELECT 1 FROM public.%I WHERE id::text = $1)', p_property_table)
    INTO v_parent_exists USING p_property_id;
  IF NOT v_parent_exists THEN RETURN; END IF;

  SELECT
    (array_agg(image_url ORDER BY is_main DESC, sort_order ASC NULLS LAST, created_at ASC NULLS LAST, id ASC))[1],
    COALESCE(jsonb_agg(image_url ORDER BY is_main DESC, sort_order ASC NULLS LAST, created_at ASC NULLS LAST, id ASC), '[]'::jsonb)::text
  INTO v_main_url, v_images_json
  FROM public.owner_property_images
  WHERE property_table = p_property_table AND property_id = p_property_id;

  EXECUTE format('UPDATE public.%I SET image = $1, images = $2 WHERE id::text = $3', p_property_table)
    USING v_main_url, v_images_json, p_property_id;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN RAISE EXCEPTION 'Gallery metadata could not be synchronized to its property'; END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION private.sync_owner_gallery_listing_images()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  IF current_setting('studenthubhelp.gallery_main_sync', true) = 'on' THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    PERFORM private.sync_owner_gallery_property(OLD.property_table, OLD.property_id);
    RETURN OLD;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.property_table IS DISTINCT FROM NEW.property_table OR OLD.property_id IS DISTINCT FROM NEW.property_id THEN
      PERFORM private.sync_owner_gallery_property(OLD.property_table, OLD.property_id);
    END IF;
    PERFORM private.sync_owner_gallery_property(NEW.property_table, NEW.property_id);
    RETURN NEW;
  END IF;

  PERFORM private.sync_owner_gallery_property(NEW.property_table, NEW.property_id);
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_owner_gallery_single_main ON public.owner_property_images;
CREATE TRIGGER trg_owner_gallery_single_main
BEFORE INSERT OR UPDATE OF is_main, property_id, property_table
ON public.owner_property_images FOR EACH ROW
EXECUTE FUNCTION private.enforce_owner_gallery_single_main();

DROP TRIGGER IF EXISTS trg_owner_gallery_restore_main ON public.owner_property_images;
CREATE TRIGGER trg_owner_gallery_restore_main
AFTER DELETE OR UPDATE ON public.owner_property_images FOR EACH ROW
EXECUTE FUNCTION private.restore_owner_gallery_main_after_change();

-- Safely read legacy JSON image arrays and backfill them into the owner gallery before sync triggers are enabled.
CREATE OR REPLACE FUNCTION private.parse_listing_image_urls(p_images text)
RETURNS text[] LANGUAGE plpgsql IMMUTABLE SET search_path = ''
AS $function$
DECLARE
  v_images jsonb;
BEGIN
  IF p_images IS NULL OR btrim(p_images) = '' THEN RETURN ARRAY[]::text[]; END IF;
  BEGIN
    v_images := p_images::jsonb;
  EXCEPTION WHEN others THEN
    RETURN ARRAY[]::text[];
  END;
  IF jsonb_typeof(v_images) <> 'array' THEN RETURN ARRAY[]::text[]; END IF;
  RETURN ARRAY(
    SELECT NULLIF(btrim(value), '')
    FROM jsonb_array_elements_text(v_images) AS item(value)
    WHERE NULLIF(btrim(value), '') IS NOT NULL
  );
END;
$function$;

REVOKE ALL ON FUNCTION private.parse_listing_image_urls(text) FROM PUBLIC, anon, authenticated;

INSERT INTO public.owner_property_images
  (property_id, property_table, owner_id, image_url, storage_path, image_type, sort_order, is_main)
SELECT p.id::text, 'hostels', p.owner_id, imgs.url, NULL,
       CASE WHEN imgs.rn = 1 THEN 'main' ELSE 'other' END,
       (imgs.rn - 1)::integer, imgs.rn = 1
FROM public.hostels p
CROSS JOIN LATERAL (
  SELECT url, row_number() OVER (ORDER BY first_ord, url) AS rn
  FROM (
    SELECT url, min(ord) AS first_ord
    FROM (
      SELECT g.image_url AS url, 0::bigint AS ord
      FROM public.owner_property_images g
      WHERE g.property_table = 'hostels' AND g.property_id = p.id::text AND g.is_main = true
      UNION ALL
      SELECT NULLIF(btrim(p.image), ''), 1::bigint
      UNION ALL
      SELECT u.url, u.ord + 1
      FROM unnest(private.parse_listing_image_urls(p.images)) WITH ORDINALITY AS u(url, ord)
    ) candidates
    WHERE url IS NOT NULL AND length(url) < 2048 AND url NOT ILIKE 'data:%'
    GROUP BY url
  ) distinct_urls
) imgs
WHERE p.owner_id IS NOT NULL
ORDER BY p.id, imgs.rn
ON CONFLICT (property_table, property_id, image_url) DO NOTHING;

INSERT INTO public.owner_property_images
  (property_id, property_table, owner_id, image_url, storage_path, image_type, sort_order, is_main)
SELECT p.id::text, 'tiffins', p.owner_id, imgs.url, NULL,
       CASE WHEN imgs.rn = 1 THEN 'main' ELSE 'other' END,
       (imgs.rn - 1)::integer, imgs.rn = 1
FROM public.tiffins p
CROSS JOIN LATERAL (
  SELECT url, row_number() OVER (ORDER BY first_ord, url) AS rn
  FROM (
    SELECT url, min(ord) AS first_ord
    FROM (
      SELECT g.image_url AS url, 0::bigint AS ord
      FROM public.owner_property_images g
      WHERE g.property_table = 'tiffins' AND g.property_id = p.id::text AND g.is_main = true
      UNION ALL
      SELECT NULLIF(btrim(p.image), ''), 1::bigint
      UNION ALL
      SELECT u.url, u.ord + 1
      FROM unnest(private.parse_listing_image_urls(p.images)) WITH ORDINALITY AS u(url, ord)
    ) candidates
    WHERE url IS NOT NULL AND length(url) < 2048 AND url NOT ILIKE 'data:%'
    GROUP BY url
  ) distinct_urls
) imgs
WHERE p.owner_id IS NOT NULL
ORDER BY p.id, imgs.rn
ON CONFLICT (property_table, property_id, image_url) DO NOTHING;

INSERT INTO public.owner_property_images
  (property_id, property_table, owner_id, image_url, storage_path, image_type, sort_order, is_main)
SELECT p.id::text, 'libraries', p.owner_id, imgs.url, NULL,
       CASE WHEN imgs.rn = 1 THEN 'main' ELSE 'other' END,
       (imgs.rn - 1)::integer, imgs.rn = 1
FROM public.libraries p
CROSS JOIN LATERAL (
  SELECT url, row_number() OVER (ORDER BY first_ord, url) AS rn
  FROM (
    SELECT url, min(ord) AS first_ord
    FROM (
      SELECT g.image_url AS url, 0::bigint AS ord
      FROM public.owner_property_images g
      WHERE g.property_table = 'libraries' AND g.property_id = p.id::text AND g.is_main = true
      UNION ALL
      SELECT NULLIF(btrim(p.image), ''), 1::bigint
      UNION ALL
      SELECT u.url, u.ord + 1
      FROM unnest(private.parse_listing_image_urls(p.images)) WITH ORDINALITY AS u(url, ord)
    ) candidates
    WHERE url IS NOT NULL AND length(url) < 2048 AND url NOT ILIKE 'data:%'
    GROUP BY url
  ) distinct_urls
) imgs
WHERE p.owner_id IS NOT NULL
ORDER BY p.id, imgs.rn
ON CONFLICT (property_table, property_id, image_url) DO NOTHING;

INSERT INTO public.owner_property_images
  (property_id, property_table, owner_id, image_url, storage_path, image_type, sort_order, is_main)
SELECT p.id::text, 'cafes', p.owner_id, imgs.url, NULL,
       CASE WHEN imgs.rn = 1 THEN 'main' ELSE 'other' END,
       (imgs.rn - 1)::integer, imgs.rn = 1
FROM public.cafes p
CROSS JOIN LATERAL (
  SELECT url, row_number() OVER (ORDER BY first_ord, url) AS rn
  FROM (
    SELECT url, min(ord) AS first_ord
    FROM (
      SELECT g.image_url AS url, 0::bigint AS ord
      FROM public.owner_property_images g
      WHERE g.property_table = 'cafes' AND g.property_id = p.id::text AND g.is_main = true
      UNION ALL
      SELECT NULLIF(btrim(p.image), ''), 1::bigint
      UNION ALL
      SELECT u.url, u.ord + 1
      FROM unnest(private.parse_listing_image_urls(p.images)) WITH ORDINALITY AS u(url, ord)
    ) candidates
    WHERE url IS NOT NULL AND length(url) < 2048 AND url NOT ILIKE 'data:%'
    GROUP BY url
  ) distinct_urls
) imgs
WHERE p.owner_id IS NOT NULL
ORDER BY p.id, imgs.rn
ON CONFLICT (property_table, property_id, image_url) DO NOTHING;

INSERT INTO public.owner_property_images
  (property_id, property_table, owner_id, image_url, storage_path, image_type, sort_order, is_main)
SELECT p.id::text, 'bookstores', p.owner_id, imgs.url, NULL,
       CASE WHEN imgs.rn = 1 THEN 'main' ELSE 'other' END,
       (imgs.rn - 1)::integer, imgs.rn = 1
FROM public.bookstores p
CROSS JOIN LATERAL (
  SELECT url, row_number() OVER (ORDER BY first_ord, url) AS rn
  FROM (
    SELECT url, min(ord) AS first_ord
    FROM (
      SELECT g.image_url AS url, 0::bigint AS ord
      FROM public.owner_property_images g
      WHERE g.property_table = 'bookstores' AND g.property_id = p.id::text AND g.is_main = true
      UNION ALL
      SELECT NULLIF(btrim(p.image), ''), 1::bigint
      UNION ALL
      SELECT u.url, u.ord + 1
      FROM unnest(private.parse_listing_image_urls(p.images)) WITH ORDINALITY AS u(url, ord)
    ) candidates
    WHERE url IS NOT NULL AND length(url) < 2048 AND url NOT ILIKE 'data:%'
    GROUP BY url
  ) distinct_urls
) imgs
WHERE p.owner_id IS NOT NULL
ORDER BY p.id, imgs.rn
ON CONFLICT (property_table, property_id, image_url) DO NOTHING;

DROP TRIGGER IF EXISTS trg_owner_gallery_sync_listing ON public.owner_property_images;
CREATE TRIGGER trg_owner_gallery_sync_listing
AFTER INSERT OR UPDATE OF is_main, sort_order, image_url, property_id, property_table, owner_id OR DELETE
ON public.owner_property_images FOR EACH ROW
EXECUTE FUNCTION private.sync_owner_gallery_listing_images();

REVOKE ALL ON FUNCTION private.enforce_owner_gallery_single_main() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.restore_owner_gallery_main_after_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.sync_owner_gallery_property(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.sync_owner_gallery_listing_images() FROM PUBLIC, anon, authenticated;

-- Direct public image URLs remain readable; Storage object listing is no longer public.
DROP POLICY IF EXISTS "master_admin_storage_select" ON storage.objects;
DROP POLICY IF EXISTS "property images public read" ON storage.objects;
DROP POLICY IF EXISTS "public read property images" ON storage.objects;

DROP POLICY IF EXISTS "owner_delete_property_images_active_owner" ON storage.objects;
CREATE POLICY "owner_delete_property_images_active_owner"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'property-images'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND private.is_active_owner()
  AND (
    (storage.foldername(name))[2] = 'listing'
    OR (
      (storage.foldername(name))[2] = ANY (ARRAY['hostels','tiffins','libraries','cafes','bookstores'])
      AND (storage.foldername(name))[3] IS NOT NULL
      AND private.owner_owns_property((storage.foldername(name))[3], (storage.foldername(name))[2])
    )
  )
);

-- Availability data audit found no negative or over-capacity values.
DO $constraints$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'hostels_total_beds_nonnegative_check') THEN
    ALTER TABLE public.hostels ADD CONSTRAINT hostels_total_beds_nonnegative_check CHECK (total_beds IS NULL OR total_beds >= 0) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'hostels_available_beds_nonnegative_check') THEN
    ALTER TABLE public.hostels ADD CONSTRAINT hostels_available_beds_nonnegative_check CHECK (available_beds IS NULL OR available_beds >= 0) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'hostels_available_beds_lte_total_check') THEN
    ALTER TABLE public.hostels ADD CONSTRAINT hostels_available_beds_lte_total_check
      CHECK (total_beds IS NULL OR available_beds IS NULL OR available_beds <= total_beds) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'libraries_seating_capacity_nonnegative_check') THEN
    ALTER TABLE public.libraries ADD CONSTRAINT libraries_seating_capacity_nonnegative_check CHECK (seating_capacity IS NULL OR seating_capacity >= 0) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'libraries_available_seats_nonnegative_check') THEN
    ALTER TABLE public.libraries ADD CONSTRAINT libraries_available_seats_nonnegative_check CHECK (available_seats IS NULL OR available_seats >= 0) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'libraries_available_seats_lte_capacity_check') THEN
    ALTER TABLE public.libraries ADD CONSTRAINT libraries_available_seats_lte_capacity_check
      CHECK (seating_capacity IS NULL OR available_seats IS NULL OR available_seats <= seating_capacity) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cafes_seating_capacity_nonnegative_check') THEN
    ALTER TABLE public.cafes ADD CONSTRAINT cafes_seating_capacity_nonnegative_check CHECK (seating_capacity IS NULL OR seating_capacity >= 0) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tiffins_plan_prices_nonnegative_check') THEN
    ALTER TABLE public.tiffins ADD CONSTRAINT tiffins_plan_prices_nonnegative_check
      CHECK ((monthly_plan IS NULL OR monthly_plan >= 0) AND (weekly_plan IS NULL OR weekly_plan >= 0) AND (daily_plan IS NULL OR daily_plan >= 0)) NOT VALID;
  END IF;
END;
$constraints$;

ALTER TABLE public.hostels VALIDATE CONSTRAINT hostels_total_beds_nonnegative_check;
ALTER TABLE public.hostels VALIDATE CONSTRAINT hostels_available_beds_nonnegative_check;
ALTER TABLE public.hostels VALIDATE CONSTRAINT hostels_available_beds_lte_total_check;
ALTER TABLE public.libraries VALIDATE CONSTRAINT libraries_seating_capacity_nonnegative_check;
ALTER TABLE public.libraries VALIDATE CONSTRAINT libraries_available_seats_nonnegative_check;
ALTER TABLE public.libraries VALIDATE CONSTRAINT libraries_available_seats_lte_capacity_check;
ALTER TABLE public.cafes VALIDATE CONSTRAINT cafes_seating_capacity_nonnegative_check;
ALTER TABLE public.tiffins VALIDATE CONSTRAINT tiffins_plan_prices_nonnegative_check;

CREATE OR REPLACE FUNCTION private.validate_owner_listing_request()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_category text;
  v_details jsonb;
  v_key text;
  v_value text;
  v_total integer;
  v_available integer;
  v_has_plan boolean := false;
BEGIN
  IF NEW.owner_id IS NULL THEN RETURN NEW; END IF;

  IF nullif(btrim(NEW.name), '') IS NULL OR length(btrim(NEW.name)) > 120
     OR nullif(btrim(NEW.owner_name), '') IS NULL
     OR nullif(btrim(NEW.area), '') IS NULL
     OR nullif(btrim(NEW.address), '') IS NULL
     OR nullif(btrim(NEW.city), '') IS NULL OR lower(btrim(NEW.city)) = 'unknown'
     OR nullif(btrim(NEW.state), '') IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Please provide property name, owner name, area, full address, city and state.';
  END IF;

  IF regexp_replace(COALESCE(NEW.phone, ''), '\D', '', 'g') !~ '^[6-9][0-9]{9}$' THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Enter a valid 10-digit Indian contact number.';
  END IF;

  IF NEW.owner_consent_at IS NULL OR nullif(btrim(COALESCE(NEW.owner_consent_version, '')), '') IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Owner consent is required before submitting a listing.';
  END IF;

  IF jsonb_typeof(COALESCE(NEW.category_details, '{}'::jsonb)) <> 'object' THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Category-specific details must be a JSON object.';
  END IF;

  IF COALESCE(cardinality(NEW.image_urls), 0) = 0 AND nullif(btrim(COALESCE(NEW.image, '')), '') IS NOT NULL THEN
    NEW.image_urls := ARRAY[NEW.image]::text[];
  END IF;
  IF COALESCE(cardinality(NEW.image_urls), 0) > 5 OR COALESCE(cardinality(NEW.image_paths), 0) > 5 THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'A listing can contain up to five photos.';
  END IF;
  IF COALESCE(cardinality(NEW.image_paths), 0) > 0
     AND COALESCE(cardinality(NEW.image_paths), 0) <> COALESCE(cardinality(NEW.image_urls), 0) THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Each uploaded photo must have a matching secure storage path.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM unnest(COALESCE(NEW.image_urls, ARRAY[]::text[])) AS u(url)
    WHERE nullif(btrim(url), '') IS NULL OR url !~* '^https://'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Listing photo URLs must be valid HTTPS URLs.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM unnest(COALESCE(NEW.image_paths, ARRAY[]::text[])) AS u(path)
    WHERE path IS NULL OR path NOT LIKE NEW.owner_id::text || '/listing/%' OR position('..' in path) > 0
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Listing photo storage paths are invalid.';
  END IF;
  IF nullif(btrim(COALESCE(NEW.image, '')), '') IS NOT NULL AND NEW.image !~* '^https://' THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'The primary listing photo must use HTTPS.';
  END IF;

  v_category := lower(btrim(COALESCE(NEW.category, '')));
  v_category := CASE
    WHEN v_category IN ('hostel / pg', 'hostels', 'pg', 'paying guest') THEN 'hostel'
    WHEN v_category IN ('tiffin / mess', 'tiffins', 'mess', 'food') THEN 'tiffin'
    WHEN v_category IN ('libraries') THEN 'library'
    WHEN v_category IN ('cafes', 'coffee') THEN 'cafe'
    WHEN v_category IN ('book store', 'bookstores', 'book shop', 'bookshop') THEN 'bookstore'
    ELSE v_category
  END;
  v_details := COALESCE(NEW.category_details, '{}'::jsonb);
  IF v_category NOT IN ('hostel', 'tiffin', 'library', 'cafe', 'bookstore') THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Select one of the supported listing categories.';
  END IF;

  IF v_category = 'hostel' THEN
    IF nullif(btrim(v_details->>'Accommodation type'), '') IS NULL OR nullif(btrim(v_details->>'Sharing type'), '') IS NULL THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Hostel listings require accommodation and sharing types.';
    END IF;
    FOREACH v_key IN ARRAY ARRAY['Monthly rent', 'Security deposit'] LOOP
      v_value := nullif(btrim(v_details->>v_key), '');
      IF v_value IS NOT NULL AND (v_value !~ '^[0-9]+([.][0-9]{1,2})?$' OR v_value::numeric < 0) THEN
        RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Hostel rent and deposit must be non-negative amounts.';
      END IF;
    END LOOP;
    v_value := nullif(btrim(v_details->>'Total beds'), '');
    IF v_value IS NOT NULL AND v_value !~ '^[0-9]+$' THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Total beds must be a whole number.';
    END IF;
    v_total := CASE WHEN v_value IS NULL THEN NULL ELSE v_value::integer END;
    v_value := nullif(btrim(v_details->>'Available beds'), '');
    IF v_value IS NOT NULL AND v_value !~ '^[0-9]+$' THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Available beds must be a whole number.';
    END IF;
    v_available := CASE WHEN v_value IS NULL THEN NULL ELSE v_value::integer END;
    IF (v_total IS NULL) <> (v_available IS NULL) THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Enter both total beds and available beds, or leave both blank.';
    END IF;
    IF v_total IS NOT NULL AND v_available > v_total THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Available beds cannot exceed total beds.';
    END IF;
  ELSIF v_category = 'tiffin' THEN
    IF nullif(btrim(v_details->>'Meal type'), '') IS NULL THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Tiffin listings require a meal type.';
    END IF;
    FOREACH v_key IN ARRAY ARRAY['Monthly plan price', 'Weekly plan price', 'Daily plan price'] LOOP
      v_value := nullif(btrim(v_details->>v_key), '');
      IF v_value IS NOT NULL THEN
        IF v_value !~ '^[0-9]+([.][0-9]{1,2})?$' OR v_value::numeric < 0 THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Tiffin plan prices must be non-negative amounts.';
        END IF;
        v_has_plan := true;
      END IF;
    END LOOP;
    IF NOT v_has_plan THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Enter at least one tiffin plan price.';
    END IF;
  ELSIF v_category = 'library' THEN
    v_value := nullif(btrim(v_details->>'Available seats'), '');
    IF v_value IS NULL OR v_value !~ '^[0-9]+$' THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Library listings require a whole-number seat capacity.';
    END IF;
    IF nullif(btrim(v_details->>'Library AC'), '') IS NOT NULL
       AND lower(btrim(v_details->>'Library AC')) NOT IN ('ac', 'non-ac') THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Select AC or Non-AC for the library.';
    END IF;
  ELSIF v_category = 'cafe' THEN
    v_value := nullif(btrim(v_details->>'Cafe seating capacity'), '');
    IF v_value IS NULL OR v_value !~ '^[0-9]+$' THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Cafe listings require a whole-number seating capacity.';
    END IF;
  ELSIF v_category = 'bookstore' THEN
    IF nullif(btrim(v_details->>'Books and services'), '') IS NULL THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Bookstore listings require books and services details.';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS a_validate_owner_listing_request ON public.listing_requests;
CREATE TRIGGER a_validate_owner_listing_request
BEFORE INSERT ON public.listing_requests FOR EACH ROW
EXECUTE FUNCTION private.validate_owner_listing_request();
REVOKE ALL ON FUNCTION private.validate_owner_listing_request() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.enrich_admin_listing_from_request()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_request public.listing_requests%ROWTYPE;
  v_json jsonb;
  v_patch jsonb;
  v_request_id text;
  v_facilities jsonb;
  v_next_public_id bigint;
BEGIN
  IF current_setting('studenthubhelp.internal_auto_publish', true) = 'on' OR NOT public.is_admin() THEN
    RETURN NEW;
  END IF;
  v_json := to_jsonb(NEW);
  v_request_id := COALESCE(NULLIF(v_json->>'id', ''), NULLIF(v_json->>'property_id', ''));
  SELECT * INTO v_request FROM public.listing_requests
   WHERE id::text IN (NULLIF(v_json->>'id', ''), NULLIF(v_json->>'property_id', ''))
     AND lower(COALESCE(status, 'pending')) = 'pending'
   ORDER BY id DESC LIMIT 1;
  IF NOT FOUND THEN
    IF TG_OP = 'INSERT' THEN
      PERFORM set_config('studenthubhelp.manual_listing_request_id', '', true);
    END IF;
    RETURN NEW;
  END IF;

  PERFORM set_config('studenthubhelp.manual_listing_request_id', v_request.id::text, true);
  v_facilities := COALESCE(v_request.category_details->'Facilities', '[]'::jsonb);
  v_patch := jsonb_strip_nulls(jsonb_build_object(
    'name', COALESCE(NULLIF(v_json->>'name', ''), NULLIF(v_request.name, '')),
    'area', COALESCE(NULLIF(v_json->>'area', ''), NULLIF(v_request.area, '')),
    'city', COALESCE(NULLIF(v_json->>'city', ''), NULLIF(v_request.city, '')),
    'state', COALESCE(NULLIF(v_json->>'state', ''), NULLIF(v_request.state, '')),
    'address', COALESCE(NULLIF(v_json->>'address', ''), NULLIF(v_request.address, '')),
    'landmark', COALESCE(NULLIF(v_json->>'landmark', ''), NULLIF(v_request.landmark, '')),
    'phone', COALESCE(NULLIF(v_json->>'phone', ''), NULLIF(v_request.phone, '')),
    'whatsapp', COALESCE(NULLIF(v_json->>'whatsapp', ''), NULLIF(v_request.whatsapp, '')),
    'timing', COALESCE(NULLIF(v_json->>'timing', ''), NULLIF(v_request.timing, '')),
    'facilities', COALESCE(NULLIF(v_json->>'facilities', ''), NULLIF(v_request.facilities, '')),
    'description', COALESCE(NULLIF(v_json->>'description', ''), NULLIF(v_request.facilities, '')),
    'google_maps_url', COALESCE(NULLIF(v_json->>'google_maps_url', ''), NULLIF(v_request.google_maps_url, '')),
    'image', COALESCE(NULLIF(v_json->>'image', ''), NULLIF(v_request.image, ''), v_request.image_urls[1]),
    'images', CASE WHEN NULLIF(v_json->>'images', '') IS NULL OR v_json->>'images' = '[]'
      THEN COALESCE(to_json(v_request.image_urls)::text, '[]') ELSE v_json->>'images' END,
    'owner_id', COALESCE(NULLIF(v_json->>'owner_id', ''), v_request.owner_id::text),
    'owner_name', COALESCE(NULLIF(v_json->>'owner_name', ''), NULLIF(v_request.owner_name, ''))
  ));

  IF TG_TABLE_NAME = 'hostels' THEN
    v_patch := v_patch || jsonb_strip_nulls(jsonb_build_object(
      'type', COALESCE(NULLIF(v_json->>'type', ''), v_request.category_details->>'Accommodation type'),
      'monthly_rent', COALESCE(NULLIF(v_json->>'monthly_rent', ''), v_request.category_details->>'Monthly rent'),
      'security_deposit', COALESCE(NULLIF(v_json->>'security_deposit', ''), v_request.category_details->>'Security deposit'),
      'room_types', CASE WHEN COALESCE(v_json->'room_types', 'null'::jsonb) IN ('null'::jsonb, '[]'::jsonb)
        AND NULLIF(v_request.category_details->>'Sharing type', '') IS NOT NULL
        THEN jsonb_build_array(v_request.category_details->>'Sharing type') ELSE NULL END,
      'total_beds', COALESCE(NULLIF(v_json->>'total_beds', ''), v_request.category_details->>'Total beds'),
      'available_beds', COALESCE(NULLIF(v_json->>'available_beds', ''), v_request.category_details->>'Available beds')
    ));
  ELSIF TG_TABLE_NAME = 'tiffins' THEN
    v_patch := v_patch || jsonb_strip_nulls(jsonb_build_object(
      'meal_type', COALESCE(NULLIF(v_json->>'meal_type', ''), v_request.category_details->>'Meal type'),
      'monthly_plan', COALESCE(NULLIF(v_json->>'monthly_plan', ''), v_request.category_details->>'Monthly plan price'),
      'weekly_plan', COALESCE(NULLIF(v_json->>'weekly_plan', ''), v_request.category_details->>'Weekly plan price'),
      'daily_plan', COALESCE(NULLIF(v_json->>'daily_plan', ''), v_request.category_details->>'Daily plan price')
    ));
  ELSIF TG_TABLE_NAME = 'libraries' THEN
    v_patch := v_patch || jsonb_strip_nulls(jsonb_build_object(
      'seating_capacity', COALESCE(NULLIF(v_json->>'seating_capacity', ''), v_request.category_details->>'Available seats'),
      'available_seats', COALESCE(NULLIF(v_json->>'available_seats', ''), v_request.category_details->>'Available seats')
    ));
  ELSIF TG_TABLE_NAME = 'cafes' THEN
    v_patch := v_patch || jsonb_strip_nulls(jsonb_build_object(
      'seating_capacity', COALESCE(NULLIF(v_json->>'seating_capacity', ''), v_request.category_details->>'Cafe seating capacity'),
      'wifi', CASE WHEN v_json->>'wifi' IS NOT NULL THEN (v_json->>'wifi')::boolean WHEN v_facilities ? 'Wi-Fi' THEN true ELSE NULL END,
      'ac', CASE WHEN v_json->>'ac' IS NOT NULL THEN (v_json->>'ac')::boolean WHEN v_facilities ? 'AC' THEN true ELSE NULL END
    ));
  ELSIF TG_TABLE_NAME = 'bookstores' THEN
    v_patch := v_patch || jsonb_strip_nulls(jsonb_build_object(
      'categories', COALESCE(NULLIF(v_json->>'categories', ''), v_request.category_details->>'Books and services')
    ));
  END IF;

  IF TG_OP = 'INSERT' THEN
    PERFORM pg_advisory_xact_lock(18473921);
    SELECT GREATEST(
      COALESCE((SELECT max(property_id) FROM public.hostels), 0),
      COALESCE((SELECT max(property_id) FROM public.tiffins), 0),
      COALESCE((SELECT max(property_id) FROM public.libraries), 0),
      COALESCE((SELECT max(property_id) FROM public.cafes), 0),
      COALESCE((SELECT max(property_id) FROM public.bookstores), 0),
      COALESCE((SELECT max(public_id) FROM public.public_id_registry), 0),
      1000000000
    ) + 1 INTO v_next_public_id;
    v_patch := v_patch || jsonb_build_object('property_id', v_next_public_id);
    IF TG_TABLE_NAME = 'bookstores' THEN
      v_patch := v_patch || jsonb_build_object(
        'id', nextval(pg_get_serial_sequence('public.bookstores', 'id')::regclass)
      );
    ELSE
      v_patch := v_patch || jsonb_build_object('id', gen_random_uuid()::text);
    END IF;
  END IF;

  NEW := jsonb_populate_record(NEW, v_patch);
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION private.attach_admin_listing_request_assets()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_request public.listing_requests%ROWTYPE;
  v_json jsonb;
  v_request_id text;
  v_internal_property_id text;
  v_public_property_id text;
  v_entity_type text;
  v_urls text[];
  v_paths text[];
  v_image_url text;
  v_image_path text;
  v_index integer;
  v_public_id bigint;
  v_entity_key text;
BEGIN
  IF current_setting('studenthubhelp.internal_auto_publish', true) = 'on' OR NOT public.is_admin() THEN
    RETURN NEW;
  END IF;
  v_json := to_jsonb(NEW);
  v_request_id := NULLIF(current_setting('studenthubhelp.manual_listing_request_id', true), '');
  IF v_request_id IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO v_request FROM public.listing_requests
   WHERE id::text = v_request_id
     AND lower(COALESCE(status, 'pending')) = 'pending'
   ORDER BY id DESC LIMIT 1;
  IF NOT FOUND THEN
    PERFORM set_config('studenthubhelp.manual_listing_request_id', '', true);
    RETURN NEW;
  END IF;

  v_internal_property_id := NULLIF(v_json->>'id', '');
  v_public_property_id := NULLIF(v_json->>'property_id', '');
  v_entity_key := COALESCE(v_internal_property_id, v_public_property_id);
  v_entity_type := 'property:' || CASE TG_TABLE_NAME
    WHEN 'hostels' THEN 'hostel' WHEN 'tiffins' THEN 'tiffin'
    WHEN 'libraries' THEN 'library' WHEN 'cafes' THEN 'cafe' ELSE 'bookstore' END;

  IF v_public_property_id ~ '^[0-9]+$' THEN
    v_public_id := v_public_property_id::bigint;
    IF EXISTS (SELECT 1 FROM public.public_id_registry WHERE public_id = v_public_id AND entity_key <> v_entity_key) THEN
      RAISE EXCEPTION 'Public property ID collision during Admin approval';
    END IF;
    INSERT INTO public.public_id_registry(public_id, entity_type, entity_key)
    VALUES (v_public_id, v_entity_type, v_entity_key)
    ON CONFLICT DO NOTHING;
  END IF;

  v_urls := COALESCE(v_request.image_urls,
    CASE WHEN NULLIF(v_request.image, '') IS NOT NULL THEN ARRAY[v_request.image]::text[] ELSE ARRAY[]::text[] END);
  v_paths := COALESCE(v_request.image_paths, ARRAY[]::text[]);

  FOR v_index IN 1..COALESCE(cardinality(v_urls), 0) LOOP
    v_image_url := NULLIF(btrim(v_urls[v_index]), '');
    v_image_path := NULLIF(v_paths[v_index], '');
    IF v_image_url IS NULL THEN CONTINUE; END IF;

    IF v_public_property_id IS NOT NULL THEN
      INSERT INTO public.property_images(property_id, property_table, image_url, image_type, sort_order)
      VALUES (v_public_property_id, TG_TABLE_NAME, v_image_url, CASE WHEN v_index = 1 THEN 'main' ELSE 'room' END, v_index - 1)
      ON CONFLICT (property_table, property_id, image_url) DO NOTHING;
    END IF;

    IF v_request.owner_id IS NOT NULL AND v_internal_property_id IS NOT NULL THEN
      INSERT INTO public.owner_property_images(property_id, property_table, owner_id, image_url, storage_path, image_type, sort_order, is_main)
      VALUES (v_internal_property_id, TG_TABLE_NAME, v_request.owner_id, v_image_url, v_image_path,
        CASE WHEN v_index = 1 THEN 'main' ELSE 'other' END, v_index - 1, v_index = 1)
      ON CONFLICT (property_table, property_id, image_url) DO NOTHING;
    END IF;
  END LOOP;

  PERFORM set_config('studenthubhelp.manual_listing_request_id', '', true);
  RETURN NEW;
END;
$function$;

DO $triggers$
DECLARE v_table text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY['hostels', 'tiffins', 'libraries', 'cafes', 'bookstores'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_enrich_admin_listing_from_request ON public.%I', v_table);
    EXECUTE format('CREATE TRIGGER trg_enrich_admin_listing_from_request BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION private.enrich_admin_listing_from_request()', v_table);
    EXECUTE format('DROP TRIGGER IF EXISTS trg_attach_admin_listing_request_assets ON public.%I', v_table);
    EXECUTE format('CREATE TRIGGER trg_attach_admin_listing_request_assets AFTER INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION private.attach_admin_listing_request_assets()', v_table);
  END LOOP;
END;
$triggers$;

REVOKE ALL ON FUNCTION private.enrich_admin_listing_from_request() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.attach_admin_listing_request_assets() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.auto_publish_listing_request(p_request_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET row_security TO 'off'
AS $function$
declare
 r public.listing_requests%rowtype;
 new_id text;
 new_property_id bigint;
 target_table text;
 target_category text;
 slug_base text;
 new_slug text;
 city_parts text[];
 resolved_city text;
 image_url text;
 image_path text;
 image_index integer := 0;
begin
 select * into r from public.listing_requests where id=p_request_id for update;
 if not found then raise exception 'Listing request not found'; end if;
 if lower(coalesce(r.status,'pending')) <> 'pending' then raise exception 'Listing request is already processed'; end if;

 target_table:=case
  when lower(trim(coalesce(r.category,''))) in ('hostel','hostels','hostel / pg','pg','paying guest') then 'hostels'
  when lower(trim(coalesce(r.category,''))) in ('tiffin','tiffins','tiffin / mess','mess','food') then 'tiffins'
  when lower(trim(coalesce(r.category,''))) in ('library','libraries') then 'libraries'
  when lower(trim(coalesce(r.category,''))) in ('cafe','cafes','coffee') then 'cafes'
  when lower(trim(coalesce(r.category,''))) in ('bookstore','bookstores','book store','book shop','bookshop') then 'bookstores'
  else null end;
 if target_table is null then raise exception 'Unsupported listing category: %',r.category; end if;
 target_category:=case target_table when 'hostels' then 'Hostel' when 'tiffins' then 'Tiffin / Mess' when 'libraries' then 'Library' when 'cafes' then 'Cafe' when 'bookstores' then 'Bookstore' end;

 city_parts:=string_to_array(trim(coalesce(r.area,'')), ',');
 if coalesce(array_length(city_parts,1),0)>=2 then resolved_city:=nullif(trim(city_parts[array_length(city_parts,1)-1]),'');
 else resolved_city:=nullif(trim(r.area),''); end if;
 if resolved_city is null then
   city_parts:=string_to_array(trim(coalesce(r.address,'')), ',');
   if coalesce(array_length(city_parts,1),0)>=2 then resolved_city:=nullif(trim(city_parts[array_length(city_parts,1)-1]),''); end if;
 end if;
 resolved_city:=coalesce(nullif(trim(r.city),''),resolved_city,'Unknown');

 perform pg_advisory_xact_lock(18473921);
 select greatest(coalesce((select max(property_id) from public.hostels),0),coalesce((select max(property_id) from public.tiffins),0),coalesce((select max(property_id) from public.libraries),0),coalesce((select max(property_id) from public.cafes),0),coalesce((select max(property_id) from public.bookstores),0),coalesce((select max(public_id) from public.public_id_registry),0),1000000000)+1 into new_property_id;
 new_id:=gen_random_uuid()::text;
 slug_base:=lower(regexp_replace(trim(coalesce(r.name,'property')),'[^a-zA-Z0-9]+','-','g'));
 slug_base:=trim(both '-' from slug_base);
 if slug_base='' then slug_base:='property'; end if;
 new_slug:=slug_base||'-'||new_property_id::text;
 perform set_config('studenthubhelp.internal_auto_publish','on',true);

 if target_table='hostels' then
  insert into public.hostels(id,name,category,area,address,phone,timing,facilities,rating,image,owner_id,owner_name,city,verified,status,slug,property_id,type,monthly_rent,security_deposit,room_types,total_beds,available_beds,google_maps_url,description,images)
  values(new_id,r.name,target_category,r.area,r.address,r.phone,r.timing,r.facilities,null,r.image,r.owner_id,r.owner_name,resolved_city,false,'active',new_slug,new_property_id,r.category_details->>'Accommodation type',nullif(r.category_details->>'Monthly rent','')::numeric,nullif(r.category_details->>'Security deposit','')::numeric,case when nullif(r.category_details->>'Sharing type','') is null then null else array[r.category_details->>'Sharing type'] end,nullif(r.category_details->>'Total beds','')::integer,nullif(r.category_details->>'Available beds','')::integer,r.google_maps_url,r.facilities,coalesce(to_json(r.image_urls)::text,'[]'));
 elsif target_table='tiffins' then
  insert into public.tiffins(id,name,category,area,address,phone,timing,facilities,rating,image,owner_id,owner_name,city,service_area,verified,status,slug,property_id,meal_type,monthly_plan,weekly_plan,daily_plan,google_maps_url,description,images)
  values(new_id,r.name,target_category,r.area,r.address,r.phone,r.timing,r.facilities,null,r.image,r.owner_id,r.owner_name,resolved_city,r.area,false,'active',new_slug,new_property_id,r.category_details->>'Meal type',nullif(r.category_details->>'Monthly plan price','')::numeric,nullif(r.category_details->>'Weekly plan price','')::numeric,nullif(r.category_details->>'Daily plan price','')::numeric,r.google_maps_url,r.facilities,coalesce(to_json(r.image_urls)::text,'[]'));
 elsif target_table='libraries' then
  insert into public.libraries(id,name,category,area,address,phone,timing,facilities,rating,image,owner_id,owner_name,city,verified,status,slug,property_id,seating_capacity,available_seats,google_maps_url,description,images)
  values(new_id,r.name,target_category,r.area,r.address,r.phone,r.timing,r.facilities,null,r.image,r.owner_id,r.owner_name,resolved_city,false,'active',new_slug,new_property_id,nullif(r.category_details->>'Available seats','')::integer,nullif(r.category_details->>'Available seats','')::integer,r.google_maps_url,r.facilities,coalesce(to_json(r.image_urls)::text,'[]'));
 elsif target_table='cafes' then
  insert into public.cafes(id,name,category,area,address,phone,timing,facilities,rating,image,owner_id,owner_name,city,verified,status,slug,property_id,seating_capacity,google_maps_url,description,images,wifi,ac)
  values(new_id,r.name,target_category,r.area,r.address,r.phone,r.timing,r.facilities,null,r.image,r.owner_id,r.owner_name,resolved_city,false,'active',new_slug,new_property_id,nullif(r.category_details->>'Cafe seating capacity','')::integer,r.google_maps_url,r.facilities,coalesce(to_json(r.image_urls)::text,'[]'),coalesce((r.category_details->'Facilities') ? 'Wi-Fi',false),coalesce((r.category_details->'Facilities') ? 'AC',false));
 else
  insert into public.bookstores(name,category,area,address,phone,timing,facilities,rating,owner_id,image,owner_name,city,verified,status,slug,property_id,categories,google_maps_url,description,images)
  values(r.name,target_category,r.area,r.address,r.phone,r.timing,r.facilities,null,r.owner_id,r.image,r.owner_name,resolved_city,false,'active',new_slug,new_property_id,r.category_details->>'Books and services',r.google_maps_url,r.facilities,coalesce(to_json(r.image_urls)::text,'[]'))
  returning id::text into new_id;
 end if;

 if coalesce(array_length(r.image_urls,1),0)>0 then
  foreach image_url in array r.image_urls loop
   if nullif(trim(image_url),'') is not null then
    image_path := nullif(r.image_paths[image_index + 1], '');
    insert into public.property_images(property_id,image_url,image_type,sort_order,property_table)
    values(new_property_id::text,trim(image_url),case when image_index=0 then 'main' else 'room' end,image_index,target_table)
    on conflict (property_table,property_id,image_url) do nothing;

    IF r.owner_id IS NOT NULL THEN
      insert into public.owner_property_images(property_id,property_table,owner_id,image_url,storage_path,image_type,sort_order,is_main)
      values(new_id::text,target_table,r.owner_id,trim(image_url),image_path,case when image_index=0 then 'main' else 'other' end,image_index,image_index=0)
      on conflict (property_table,property_id,image_url) do nothing;
    END IF;

    image_index:=image_index+1;
   end if;
  end loop;
 elsif nullif(trim(coalesce(r.image,'')),'') is not null then
  insert into public.property_images(property_id,image_url,image_type,sort_order,property_table)
  values(new_property_id::text,trim(r.image),'main',0,target_table)
  on conflict (property_table,property_id,image_url) do nothing;

  IF r.owner_id IS NOT NULL THEN
    insert into public.owner_property_images(property_id,property_table,owner_id,image_url,storage_path,image_type,sort_order,is_main)
    values(new_id::text,target_table,r.owner_id,trim(r.image),nullif(r.image_paths[1],''),'main',0,true)
    on conflict (property_table,property_id,image_url) do nothing;
  END IF;
 end if;

 insert into public.public_id_registry(public_id,entity_type,entity_key)
 values(new_property_id,'property:'||case target_table when 'hostels' then 'hostel' when 'tiffins' then 'tiffin' when 'libraries' then 'library' when 'cafes' then 'cafe' else 'bookstore' end,new_id);
 update public.listing_requests set status='approved',admin_note='Auto approved: all mandatory automated checks passed. Verification remains admin-only.',updated_at=now() where id=p_request_id;
 return jsonb_build_object('request_id',p_request_id,'property_table',target_table,'property_id',new_property_id,'id',new_id,'status','approved','city',resolved_city,'slug',new_slug,'verified',false);
end;
$function$;


COMMENT ON COLUMN public.listing_requests.image_paths IS
  'Storage object paths for uploaded listing images; paths are linked to Owner Gallery after publication.';
