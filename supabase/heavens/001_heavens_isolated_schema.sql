-- =============================================================================
-- Map of the Heavens — Isolated Production Supabase Schema & Compliance Suite
-- =============================================================================
-- Strictly isolated from the Pathfindr road-game Supabase project
-- (`wxlglepsypmpnupxexoc`). Run this on the dedicated Map of the Heavens project.
--
-- Covers:
--   1. public.users (Heavens profile, single-birthday free-tier lock, entitlements)
--   2. public.natal_charts (free: 1 locked chart; Full Folio/Daily Oracle: unlimited)
--   3. public.transactions (service_role-only writes, user SELECT own rows)
--   4. public.user_privacy_consents + record_privacy_consent() RPC
--   5. public.save_natal_profile() RPC (enforces single-birthday free-tier lock)
--   6. public.export_own_data() RPC (GDPR/LGPD/CPRA/India DPDP JSON export)
--   7. public.delete_own_account() RPC (Apple 5.1.1(v) & Google Play instant delete)
--   8. public.events & public.analytics_sessions (Heavens telemetry, 365d TTL)
--   9. public.enforce_data_retention() + daily pg_cron schedule ('0 3 * * *')
--
-- Safe to run multiple times (idempotent).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 0. SHARED UPDATED_AT TRIGGER HELPER
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. HEAVENS USER PROFILES & ENTITLEMENTS (public.users)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  username TEXT,
  display_name TEXT,
  avatar_url TEXT,
  auth_provider TEXT,
  -- Single-birthday free-tier lock (prevents generating friends' charts for free)
  natal_birth_date DATE,
  natal_birth_time TIME,
  natal_birth_location TEXT,
  natal_birth_lat DOUBLE PRECISION,
  natal_birth_lon DOUBLE PRECISION,
  natal_birth_tz TEXT,
  natal_profile_locked_at TIMESTAMPTZ,
  -- Heavens digital entitlements (managed strictly server-side)
  has_purchased BOOLEAN NOT NULL DEFAULT FALSE,
  purchase_date TIMESTAMPTZ,
  heavens_full_folio BOOLEAN NOT NULL DEFAULT FALSE,
  heavens_daily_oracle_expires_at TIMESTAMPTZ,
  revenuecat_app_user_id TEXT,
  stripe_customer_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower
  ON public.users (LOWER(username))
  WHERE username IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_users_email_lower
  ON public.users (LOWER(email))
  WHERE email IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_users_revenuecat_id
  ON public.users (revenuecat_app_user_id)
  WHERE revenuecat_app_user_id IS NOT NULL;

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.users FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.users TO authenticated;
GRANT ALL ON public.users TO service_role;

DROP POLICY IF EXISTS "Users can view own profile" ON public.users;
CREATE POLICY "Users can view own profile"
  ON public.users
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = id);

DROP POLICY IF EXISTS "Users can insert own profile" ON public.users;
CREATE POLICY "Users can insert own profile"
  ON public.users
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.users;
CREATE POLICY "Users can update own profile"
  ON public.users
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);

DROP POLICY IF EXISTS "Service role can manage users" ON public.users;
CREATE POLICY "Service role can manage users"
  ON public.users
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP TRIGGER IF EXISTS update_users_updated_at ON public.users;
CREATE TRIGGER update_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- -----------------------------------------------------------------------------
-- 2. TRANSACTIONS LEDGER (public.transactions)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  email TEXT,
  stripe_customer_id TEXT,
  stripe_session_id TEXT UNIQUE,
  revenuecat_event_id TEXT UNIQUE,
  amount INTEGER,
  currency TEXT NOT NULL DEFAULT 'usd',
  status TEXT NOT NULL DEFAULT 'pending',
  product_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transactions_email_lower
  ON public.transactions (LOWER(email))
  WHERE email IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_transactions_user_id
  ON public.transactions (user_id)
  WHERE user_id IS NOT NULL;

ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.transactions FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE ON public.transactions FROM authenticated;
GRANT SELECT ON public.transactions TO authenticated;
GRANT ALL ON public.transactions TO service_role;

DROP POLICY IF EXISTS "Users can view own transactions" ON public.transactions;
CREATE POLICY "Users can view own transactions"
  ON public.transactions
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Service role can manage transactions" ON public.transactions;
CREATE POLICY "Service role can manage transactions"
  ON public.transactions
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP TRIGGER IF EXISTS update_transactions_updated_at ON public.transactions;
CREATE TRIGGER update_transactions_updated_at
  BEFORE UPDATE ON public.transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- -----------------------------------------------------------------------------
-- 3. ENTITLEMENT & SINGLE-BIRTHDAY FREE-TIER LOCK TRIGGERS
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_heavens_paid_row(
  p_has_purchased BOOLEAN,
  p_full_folio BOOLEAN,
  p_daily_oracle_expires_at TIMESTAMPTZ
)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE(p_has_purchased, FALSE)
      OR COALESCE(p_full_folio, FALSE)
      OR (p_daily_oracle_expires_at IS NOT NULL AND p_daily_oracle_expires_at > NOW());
$$;

CREATE OR REPLACE FUNCTION public.protect_purchase_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_is_paid BOOLEAN;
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

  -- Single-birthday free-tier lock: free users cannot change natal_birth_date once locked.
  v_is_paid := public.is_heavens_paid_row(
    OLD.has_purchased,
    OLD.heavens_full_folio,
    OLD.heavens_daily_oracle_expires_at
  );

  IF NOT v_is_paid AND OLD.natal_birth_date IS NOT NULL AND NEW.natal_birth_date IS DISTINCT FROM OLD.natal_birth_date THEN
    RAISE EXCEPTION 'Free tier accounts are locked to one natal birthday. Upgrade to Full Folio or Daily Oracle for unlimited birth charts.'
      USING ERRCODE = 'P0001';
  END IF;

  IF NEW.natal_birth_date IS NOT NULL AND OLD.natal_profile_locked_at IS NULL THEN
    NEW.natal_profile_locked_at := NOW();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_purchase_status_trigger ON public.users;
DROP TRIGGER IF EXISTS a01_protect_purchase_status_trigger ON public.users;
CREATE TRIGGER a01_protect_purchase_status_trigger
  BEFORE INSERT OR UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_purchase_status();

-- Link verified pre-auth Stripe/RevenueCat transactions strictly after purchase protection
CREATE OR REPLACE FUNCTION public.link_pending_transactions()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_email_confirmed TIMESTAMPTZ;
  v_completed_at TIMESTAMPTZ;
  v_product_id TEXT;
BEGIN
  IF NEW.email IS NULL OR TRIM(NEW.email) = '' THEN
    RETURN NEW;
  END IF;

  SELECT email_confirmed_at INTO v_email_confirmed
    FROM auth.users
   WHERE id = NEW.id;

  -- Only auto-link by email when Supabase Auth confirms the email belongs to this user
  IF v_email_confirmed IS NULL THEN
    RETURN NEW;
  END IF;

  UPDATE public.transactions
     SET user_id = NEW.id
   WHERE LOWER(email) = LOWER(NEW.email)
     AND user_id IS NULL;

  SELECT created_at, product_id
    INTO v_completed_at, v_product_id
    FROM public.transactions
   WHERE user_id = NEW.id
     AND status = 'completed'
   ORDER BY created_at ASC
   LIMIT 1;

  IF v_completed_at IS NOT NULL THEN
    NEW.has_purchased := TRUE;
    NEW.purchase_date := v_completed_at;
    IF v_product_id IN ('heavens_full_folio', 'heavens_poster', 'heavens_tee') THEN
      NEW.heavens_full_folio := TRUE;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_user_created_link_transactions ON public.users;
DROP TRIGGER IF EXISTS a02_on_user_created_link_transactions ON public.users;
CREATE TRIGGER a02_on_user_created_link_transactions
  BEFORE INSERT ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.link_pending_transactions();

-- Auto-create public.users profile immediately when a new user signs up via OAuth, Magic Link, or Email
CREATE OR REPLACE FUNCTION public.handle_new_heavens_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_provider TEXT;
  v_display_name TEXT;
  v_avatar TEXT;
  v_username TEXT;
BEGIN
  v_provider := COALESCE(
    NEW.raw_app_meta_data->>'provider',
    CASE WHEN NEW.email IS NOT NULL THEN 'email' ELSE 'unknown' END
  );
  v_display_name := NULLIF(TRIM(COALESCE(
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'name',
    NEW.raw_user_meta_data->>'preferred_username',
    NEW.raw_user_meta_data->>'user_name',
    ''
  )), '');
  v_avatar := NULLIF(TRIM(COALESCE(
    NEW.raw_user_meta_data->>'avatar_url',
    NEW.raw_user_meta_data->>'picture',
    ''
  )), '');
  v_username := 'stargazer_' || REPLACE(LEFT(NEW.id::text, 8), '-', '');

  INSERT INTO public.users (
    id,
    email,
    username,
    display_name,
    avatar_url,
    auth_provider,
    has_purchased,
    heavens_full_folio,
    created_at
  )
  VALUES (
    NEW.id,
    LOWER(NEW.email),
    v_username,
    v_display_name,
    v_avatar,
    v_provider,
    FALSE,
    FALSE,
    COALESCE(NEW.created_at, NOW())
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_heavens ON auth.users;
CREATE TRIGGER on_auth_user_created_heavens
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_heavens_user();

-- -----------------------------------------------------------------------------
-- 4. SAVED NATAL CHARTS (public.natal_charts)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.natal_charts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT 'My Birth Sky',
  birth_date DATE NOT NULL,
  birth_time TIME,
  location_name TEXT,
  lat_deg DOUBLE PRECISION,
  lon_deg DOUBLE PRECISION,
  iana_tz TEXT,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_natal_charts_user_created
  ON public.natal_charts (user_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_natal_charts_one_primary_per_user
  ON public.natal_charts (user_id)
  WHERE is_primary = TRUE;

ALTER TABLE public.natal_charts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.natal_charts FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.natal_charts TO authenticated;
GRANT ALL ON public.natal_charts TO service_role;

DROP POLICY IF EXISTS "Users can view own natal charts" ON public.natal_charts;
CREATE POLICY "Users can view own natal charts"
  ON public.natal_charts FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert own natal charts" ON public.natal_charts;
CREATE POLICY "Users can insert own natal charts"
  ON public.natal_charts FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own natal charts" ON public.natal_charts;
CREATE POLICY "Users can update own natal charts"
  ON public.natal_charts FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own natal charts" ON public.natal_charts;
CREATE POLICY "Users can delete own natal charts"
  ON public.natal_charts FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Service role can manage natal charts" ON public.natal_charts;
CREATE POLICY "Service role can manage natal charts"
  ON public.natal_charts FOR ALL TO service_role
  USING (true) WITH CHECK (true);

DROP TRIGGER IF EXISTS update_natal_charts_updated_at ON public.natal_charts;
CREATE TRIGGER update_natal_charts_updated_at
  BEFORE UPDATE ON public.natal_charts
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Enforce free-tier 1-birthday limit on public.natal_charts as well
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

  SELECT has_purchased, heavens_full_folio, heavens_daily_oracle_expires_at, natal_birth_date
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

  IF v_user IS NOT NULL AND v_user.natal_birth_date IS NOT NULL AND NEW.birth_date IS DISTINCT FROM v_user.natal_birth_date THEN
    RAISE EXCEPTION 'Free tier accounts are locked to one natal birthday. Upgrade to Full Folio or Daily Oracle for unlimited charts.'
      USING ERRCODE = 'P0001';
  END IF;

  IF TG_OP = 'INSERT' THEN
    SELECT COUNT(*) INTO v_existing_count
      FROM public.natal_charts
     WHERE user_id = NEW.user_id;
    IF v_existing_count >= 1 THEN
      RAISE EXCEPTION 'Free tier accounts are limited to 1 saved natal chart. Upgrade to Full Folio or Daily Oracle for unlimited profiles.'
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_natal_chart_tier_limit_trigger ON public.natal_charts;
CREATE TRIGGER enforce_natal_chart_tier_limit_trigger
  BEFORE INSERT OR UPDATE ON public.natal_charts
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_natal_chart_tier_limit();

-- RPC for saving/locking the user's primary natal profile cleanly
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

  IF NOT v_is_paid AND v_user.natal_birth_date IS NOT NULL AND p_birth_date IS DISTINCT FROM v_user.natal_birth_date THEN
    RETURN jsonb_build_object(
      'saved', FALSE,
      'locked', TRUE,
      'upgrade_required', TRUE,
      'locked_birth_date', v_user.natal_birth_date,
      'message', 'Free accounts are locked to one natal birthday. Upgrade to Full Folio or Daily Oracle to explore additional birth charts.'
    );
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
    'locked', NOT v_is_paid,
    'upgrade_required', FALSE,
    'birth_date', p_birth_date
  );
END;
$$;

REVOKE ALL ON FUNCTION public.save_natal_profile(DATE, TIME, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_natal_profile(DATE, TIME, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, TEXT) TO authenticated;

-- -----------------------------------------------------------------------------
-- 5. VERIFIABLE PRIVACY CONSENT AUDIT TRAIL (public.user_privacy_consents)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_privacy_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  policy_version TEXT NOT NULL,
  region_hint TEXT NOT NULL DEFAULT 'GLOBAL',
  analytics_consent BOOLEAN NOT NULL DEFAULT FALSE,
  advertising_consent BOOLEAN NOT NULL DEFAULT FALSE,
  is_minor BOOLEAN NOT NULL DEFAULT FALSE,
  gpc_applied BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_privacy_consents_user_created
  ON public.user_privacy_consents (user_id, created_at DESC);

ALTER TABLE public.user_privacy_consents ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.user_privacy_consents FROM PUBLIC, anon;
GRANT SELECT, INSERT ON public.user_privacy_consents TO authenticated;
GRANT ALL ON public.user_privacy_consents TO service_role;

DROP POLICY IF EXISTS "Users can view own privacy consents" ON public.user_privacy_consents;
CREATE POLICY "Users can view own privacy consents"
  ON public.user_privacy_consents
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can record own privacy consents" ON public.user_privacy_consents;
CREATE POLICY "Users can record own privacy consents"
  ON public.user_privacy_consents
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Service role can manage privacy consents" ON public.user_privacy_consents;
CREATE POLICY "Service role can manage privacy consents"
  ON public.user_privacy_consents
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.record_privacy_consent(
  p_policy_version TEXT,
  p_region_hint TEXT DEFAULT 'GLOBAL',
  p_analytics BOOLEAN DEFAULT FALSE,
  p_advertising BOOLEAN DEFAULT FALSE,
  p_is_minor BOOLEAN DEFAULT FALSE,
  p_gpc_applied BOOLEAN DEFAULT FALSE
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_id UUID;
  v_created_at TIMESTAMPTZ;
  v_minor BOOLEAN := COALESCE(p_is_minor, FALSE);
  v_gpc BOOLEAN := COALESCE(p_gpc_applied, FALSE);
  v_analytics BOOLEAN := CASE WHEN v_minor THEN FALSE ELSE COALESCE(p_analytics, FALSE) END;
  v_advertising BOOLEAN := CASE WHEN v_minor OR v_gpc THEN FALSE ELSE COALESCE(p_advertising, FALSE) END;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to record privacy consent.'
      USING ERRCODE = '28000';
  END IF;

  INSERT INTO public.user_privacy_consents (
    user_id,
    policy_version,
    region_hint,
    analytics_consent,
    advertising_consent,
    is_minor,
    gpc_applied
  )
  VALUES (
    v_uid,
    LEFT(COALESCE(NULLIF(TRIM(p_policy_version), ''), '2026-12-16'), 32),
    LEFT(COALESCE(NULLIF(TRIM(p_region_hint), ''), 'GLOBAL'), 32),
    v_analytics,
    v_advertising,
    v_minor,
    v_gpc
  )
  RETURNING id, created_at INTO v_id, v_created_at;

  RETURN jsonb_build_object(
    'recorded', TRUE,
    'id', v_id,
    'created_at', v_created_at,
    'analytics_consent', v_analytics,
    'advertising_consent', v_advertising,
    'is_minor', v_minor
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_privacy_consent(TEXT, TEXT, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_privacy_consent(TEXT, TEXT, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN) TO authenticated;

-- -----------------------------------------------------------------------------
-- 6. SELF-SERVICE DATA PORTABILITY EXPORT RPC (public.export_own_data)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.export_own_data()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT;
  v_profile jsonb := NULL;
  v_natal_charts jsonb := '[]'::jsonb;
  v_consents jsonb := '[]'::jsonb;
  v_transactions jsonb := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to export personal data.'
      USING ERRCODE = '28000';
  END IF;

  SELECT email INTO v_email FROM auth.users WHERE id = v_uid;

  SELECT to_jsonb(u) INTO v_profile
    FROM public.users u
   WHERE u.id = v_uid;

  SELECT COALESCE(jsonb_agg(to_jsonb(n) ORDER BY n.created_at DESC), '[]'::jsonb)
    INTO v_natal_charts
    FROM public.natal_charts n
   WHERE n.user_id = v_uid;

  SELECT COALESCE(jsonb_agg(to_jsonb(c) ORDER BY c.created_at DESC), '[]'::jsonb)
    INTO v_consents
    FROM public.user_privacy_consents c
   WHERE c.user_id = v_uid;

  SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.created_at DESC), '[]'::jsonb)
    INTO v_transactions
    FROM public.transactions t
   WHERE t.user_id = v_uid;

  RETURN jsonb_build_object(
    'exported_at', NOW(),
    'schema_version', '1.0',
    'service', 'Map of the Heavens',
    'data_controller', 'Pathfindr / Map of the Heavens',
    'contact', 'privacy@pathfindr.world',
    'user_id', v_uid,
    'auth_email', v_email,
    'profile', v_profile,
    'natal_charts', v_natal_charts,
    'privacy_consents', v_consents,
    'transactions', v_transactions
  );
END;
$$;

REVOKE ALL ON FUNCTION public.export_own_data() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.export_own_data() TO authenticated;

-- -----------------------------------------------------------------------------
-- 7. IN-APP INSTANT ACCOUNT DELETION RPC (public.delete_own_account)
-- -----------------------------------------------------------------------------
-- Apple Guideline 5.1.1(v) & Google Play Data Deletion compliant.
-- Strictly scopes to auth.uid() with zero ID parameters.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delete_own_account()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_deleted_at TIMESTAMPTZ := NOW();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to delete account.'
      USING ERRCODE = '28000';
  END IF;

  -- Anonymize transaction history (retain non-PII financial ledger for statutory tax/accounting)
  IF to_regclass('public.transactions') IS NOT NULL THEN
    UPDATE public.transactions
       SET user_id = NULL,
           email = NULL
     WHERE user_id = v_uid;
  END IF;

  IF to_regclass('public.natal_charts') IS NOT NULL THEN
    DELETE FROM public.natal_charts WHERE user_id = v_uid;
  END IF;

  IF to_regclass('public.user_privacy_consents') IS NOT NULL THEN
    DELETE FROM public.user_privacy_consents WHERE user_id = v_uid;
  END IF;

  IF to_regclass('public.events') IS NOT NULL THEN
    DELETE FROM public.events WHERE user_id = v_uid;
  END IF;

  IF to_regclass('public.analytics_sessions') IS NOT NULL THEN
    DELETE FROM public.analytics_sessions WHERE user_id = v_uid;
  END IF;

  IF to_regclass('public.users') IS NOT NULL THEN
    DELETE FROM public.users WHERE id = v_uid;
  END IF;

  DELETE FROM auth.users WHERE id = v_uid;

  RETURN jsonb_build_object(
    'deleted', TRUE,
    'user_id', v_uid,
    'deleted_at', v_deleted_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.delete_own_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_own_account() TO authenticated;

-- -----------------------------------------------------------------------------
-- 8. HEAVENS TELEMETRY & AUTOMATED RETENTION (public.enforce_data_retention)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.analytics_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  platform TEXT,
  app_version TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_analytics_sessions_started_at
  ON public.analytics_sessions (started_at);

ALTER TABLE public.analytics_sessions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.analytics_sessions FROM PUBLIC, anon;
GRANT INSERT, UPDATE ON public.analytics_sessions TO authenticated;
GRANT ALL ON public.analytics_sessions TO service_role;

DROP POLICY IF EXISTS "Users can insert own analytics sessions" ON public.analytics_sessions;
CREATE POLICY "Users can insert own analytics sessions"
  ON public.analytics_sessions FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update own analytics sessions" ON public.analytics_sessions;
CREATE POLICY "Users can update own analytics sessions"
  ON public.analytics_sessions FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Service role can manage analytics sessions" ON public.analytics_sessions;
CREATE POLICY "Service role can manage analytics sessions"
  ON public.analytics_sessions FOR ALL TO service_role
  USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS public.events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id UUID REFERENCES public.analytics_sessions(id) ON DELETE SET NULL,
  event_name TEXT NOT NULL,
  properties JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_events_created_at
  ON public.events (created_at);

ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.events FROM PUBLIC, anon;
GRANT INSERT ON public.events TO authenticated;
GRANT ALL ON public.events TO service_role;

DROP POLICY IF EXISTS "Users can insert own events" ON public.events;
CREATE POLICY "Users can insert own events"
  ON public.events FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Service role can read all events" ON public.events;
CREATE POLICY "Service role can read all events"
  ON public.events FOR ALL TO service_role
  USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.enforce_data_retention()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_events_deleted INTEGER := 0;
  v_analytics_sessions_deleted INTEGER := 0;
BEGIN
  IF to_regclass('public.events') IS NOT NULL THEN
    DELETE FROM public.events WHERE created_at < NOW() - INTERVAL '365 days';
    GET DIAGNOSTICS v_events_deleted = ROW_COUNT;
  END IF;

  IF to_regclass('public.analytics_sessions') IS NOT NULL THEN
    DELETE FROM public.analytics_sessions WHERE started_at < NOW() - INTERVAL '365 days';
    GET DIAGNOSTICS v_analytics_sessions_deleted = ROW_COUNT;
  END IF;

  RETURN jsonb_build_object(
    'executed_at', NOW(),
    'events_deleted', v_events_deleted,
    'analytics_sessions_deleted', v_analytics_sessions_deleted
  );
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_data_retention() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enforce_data_retention() TO service_role;

-- -----------------------------------------------------------------------------
-- 9. DAILY pg_cron DATA RETENTION SCHEDULE ('0 3 * * *' UTC)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_existing_job_id BIGINT;
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_cron;

  SELECT jobid INTO v_existing_job_id
    FROM cron.job
   WHERE jobname = 'heavens-daily-data-retention';

  IF v_existing_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(v_existing_job_id);
  END IF;

  PERFORM cron.schedule(
    'heavens-daily-data-retention',
    '0 3 * * *',
    'SELECT public.enforce_data_retention();'
  );
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'pg_cron schedule skipped or requires pg_cron dashboard enablement: %', SQLERRM;
END $$;
