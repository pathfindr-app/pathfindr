-- =============================================================================
-- Map of the Heavens — Migration 003: Free Tier 10 Saved Skies Limit & Lock Reconciliation
-- =============================================================================
-- Reconciles the legacy Migration 001 single-birthday free-tier lock with the
-- canonical 10-saved-skies free tier (`FREE_SAVED_SKIES_LIMIT = 10` in
-- `prints/catalog-ssot.js`):
--   1. `public.enforce_natal_chart_tier_limit()` on `public.natal_charts` allows
--      free accounts up to 10 saved skies (arbitrary birth dates), blocking the
--      11th INSERT with ERRCODE 'P0001'. Paid Full Folio / Daily Oracle accounts
--      and `service_role` remain unlimited.
--   2. `public.protect_purchase_status()` on `public.users` preserves strict
--      server-side protection on all entitlement and billing columns while
--      removing the stale single-birthday update block on `natal_birth_date`.
--   3. `public.save_natal_profile()` allows free users to update their primary
--      natal birthday without triggering the legacy 1-birthday lock, while
--      respecting the 10-saved-skies cap when creating a new primary row.
--
-- Safe to run multiple times (idempotent).
-- =============================================================================

-- 1. Enforce 10 saved skies limit for free accounts on public.natal_charts
CREATE OR REPLACE FUNCTION public.enforce_natal_chart_tier_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user RECORD;
  v_existing_count INTEGER;
BEGIN
  IF current_setting('role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  SELECT has_purchased, heavens_full_folio, heavens_daily_oracle_expires_at
    INTO v_user
    FROM public.users
   WHERE id = NEW.user_id;

  IF v_user IS NOT NULL AND public.is_heavens_paid_row(
    v_user.has_purchased,
    v_user.heavens_full_folio,
    v_user.heavens_daily_oracle_expires_at
  ) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    SELECT COUNT(*) INTO v_existing_count
      FROM public.natal_charts
     WHERE user_id = NEW.user_id;

    IF v_existing_count >= 10 THEN
      RAISE EXCEPTION 'Free tier accounts are limited to 10 saved skies. Delete an older saved sky or upgrade to Full Folio or Daily Oracle for unlimited profiles.'
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.natal_charts') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS enforce_natal_chart_tier_limit_trigger ON public.natal_charts;
    CREATE TRIGGER enforce_natal_chart_tier_limit_trigger
      BEFORE INSERT OR UPDATE ON public.natal_charts
      FOR EACH ROW
      EXECUTE FUNCTION public.enforce_natal_chart_tier_limit();
  END IF;
END $$;

-- 2. Reconcile public.protect_purchase_status() on public.users:
--    Keep strict server-side entitlement/billing guards; remove stale 1-birthday lock.
CREATE OR REPLACE FUNCTION public.protect_purchase_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  -- Service role (Stripe / RevenueCat webhooks) may update entitlements freely.
  IF current_setting('role', true) = 'service_role' THEN
    IF NEW.natal_birth_date IS NOT NULL AND NEW.natal_profile_locked_at IS NULL THEN
      NEW.natal_profile_locked_at := NOW();
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- Non-service clients can NEVER self-grant entitlements on profile creation.
    NEW.has_purchased := FALSE;
    NEW.purchase_date := NULL;
    NEW.heavens_full_folio := FALSE;
    NEW.heavens_daily_oracle_expires_at := NULL;
    NEW.revenuecat_app_user_id := NULL;
    NEW.stripe_customer_id := NULL;
    IF NEW.natal_birth_date IS NOT NULL AND NEW.natal_profile_locked_at IS NULL THEN
      NEW.natal_profile_locked_at := NOW();
    END IF;
    RETURN NEW;
  END IF;

  -- TG_OP = 'UPDATE': block any client-side modification to entitlement/billing columns.
  IF OLD.has_purchased IS DISTINCT FROM NEW.has_purchased
     OR OLD.purchase_date IS DISTINCT FROM NEW.purchase_date
     OR OLD.heavens_full_folio IS DISTINCT FROM NEW.heavens_full_folio
     OR OLD.heavens_daily_oracle_expires_at IS DISTINCT FROM NEW.heavens_daily_oracle_expires_at
     OR OLD.revenuecat_app_user_id IS DISTINCT FROM NEW.revenuecat_app_user_id
     OR OLD.stripe_customer_id IS DISTINCT FROM NEW.stripe_customer_id THEN
    RAISE EXCEPTION 'Cannot modify purchase or entitlement status directly. Entitlements are managed server-side.';
  END IF;

  IF NEW.natal_birth_date IS NOT NULL AND OLD.natal_profile_locked_at IS NULL THEN
    NEW.natal_profile_locked_at := NOW();
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.users') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS protect_purchase_status_trigger ON public.users;
    DROP TRIGGER IF EXISTS a01_protect_purchase_status_trigger ON public.users;
    CREATE TRIGGER a01_protect_purchase_status_trigger
      BEFORE INSERT OR UPDATE ON public.users
      FOR EACH ROW
      EXECUTE FUNCTION public.protect_purchase_status();
  END IF;
END $$;

-- 3. Reconcile public.save_natal_profile() RPC with the 10-saved-skies free tier
CREATE OR REPLACE FUNCTION public.save_natal_profile(
  p_birth_date DATE,
  p_birth_time TIME DEFAULT NULL,
  p_location TEXT DEFAULT NULL,
  p_lat DOUBLE PRECISION DEFAULT NULL,
  p_lon DOUBLE PRECISION DEFAULT NULL,
  p_tz TEXT DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_user RECORD;
  v_is_paid BOOLEAN := FALSE;
  v_has_primary BOOLEAN := FALSE;
  v_existing_count INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to save natal profile.'
      USING ERRCODE = '28000';
  END IF;

  IF p_birth_date IS NULL THEN
    RAISE EXCEPTION 'Birth date is required.'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_user FROM public.users WHERE id = v_uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found.'
      USING ERRCODE = 'P0002';
  END IF;

  v_is_paid := public.is_heavens_paid_row(
    v_user.has_purchased,
    v_user.heavens_full_folio,
    v_user.heavens_daily_oracle_expires_at
  );

  SELECT EXISTS (
    SELECT 1 FROM public.natal_charts WHERE user_id = v_uid AND is_primary = TRUE
  ) INTO v_has_primary;

  IF NOT v_is_paid AND NOT v_has_primary THEN
    SELECT COUNT(*) INTO v_existing_count
      FROM public.natal_charts
     WHERE user_id = v_uid;

    IF v_existing_count >= 10 THEN
      RETURN jsonb_build_object(
        'saved', FALSE,
        'locked', FALSE,
        'upgrade_required', TRUE,
        'free_saved_skies_limit', 10,
        'message', 'Free tier accounts are limited to 10 saved skies. Delete an older saved sky or upgrade to Full Folio or Daily Oracle for unlimited profiles.'
      );
    END IF;
  END IF;

  UPDATE public.users
     SET natal_birth_date = p_birth_date,
         natal_birth_time = COALESCE(p_birth_time, natal_birth_time),
         natal_birth_location = COALESCE(NULLIF(TRIM(p_location), ''), natal_birth_location),
         natal_birth_lat = COALESCE(p_lat, natal_birth_lat),
         natal_birth_lon = COALESCE(p_lon, natal_birth_lon),
         natal_birth_tz = COALESCE(NULLIF(TRIM(p_tz), ''), natal_birth_tz),
         natal_profile_locked_at = COALESCE(natal_profile_locked_at, NOW())
   WHERE id = v_uid;

  INSERT INTO public.natal_charts (
    user_id, label, birth_date, birth_time, location_name, lat_deg, lon_deg, iana_tz, is_primary
  )
  VALUES (
    v_uid,
    COALESCE(NULLIF(TRIM(p_location), ''), 'My Birth Sky'),
    p_birth_date,
    p_birth_time,
    NULLIF(TRIM(p_location), ''),
    p_lat,
    p_lon,
    NULLIF(TRIM(p_tz), ''),
    TRUE
  )
  ON CONFLICT (user_id) WHERE is_primary = TRUE
  DO UPDATE SET
    label = COALESCE(NULLIF(TRIM(EXCLUDED.label), ''), public.natal_charts.label),
    birth_date = EXCLUDED.birth_date,
    birth_time = COALESCE(EXCLUDED.birth_time, public.natal_charts.birth_time),
    location_name = COALESCE(EXCLUDED.location_name, public.natal_charts.location_name),
    lat_deg = COALESCE(EXCLUDED.lat_deg, public.natal_charts.lat_deg),
    lon_deg = COALESCE(EXCLUDED.lon_deg, public.natal_charts.lon_deg),
    iana_tz = COALESCE(EXCLUDED.iana_tz, public.natal_charts.iana_tz);

  RETURN jsonb_build_object(
    'saved', TRUE,
    'locked', FALSE,
    'upgrade_required', FALSE,
    'free_saved_skies_limit', 10,
    'birth_date', p_birth_date
  );
END;
$$;

REVOKE ALL ON FUNCTION public.save_natal_profile(DATE, TIME, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_natal_profile(DATE, TIME, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, TEXT) TO authenticated;
