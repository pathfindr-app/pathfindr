-- =============================================================================
-- Migration 037: Global Data Retention, Consent Audit Trail & Data Portability
-- =============================================================================
-- Covers multi-jurisdiction privacy & App Store / Google Play requirements:
--   - EU/UK/CH GDPR (Art. 5(1)(e) Storage Limitation, Art. 7(1) Consent Proof,
--     Art. 17 Erasure, Art. 20 Data Portability)
--   - India DPDP Act 2023 & Rules (Sec. 6 Verifiable Consent, Sec. 11 Access,
--     Sec. 12 Erasure, Rule 8 Retention Limitation)
--   - Brazil LGPD (Art. 8 §2 Consent Proof, Art. 15/16 Termination/Elimination,
--     Art. 18(V) Portability) & LATAM (Argentina, Chile Ley 21.719, Colombia, Mexico)
--   - US CCPA/CPRA (§1798.100 Retention Disclosure, Right to Know/Export/Delete)
--
-- Safe to run multiple times (idempotent; optional tables guarded via to_regclass).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. VERIFIABLE CONSENT AUDIT TRAIL (public.user_privacy_consents)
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

COMMENT ON TABLE public.user_privacy_consents IS
  'Timestamped consent audit trail proving affirmative opt-in/withdrawal under GDPR Art. 7(1), India DPDP Act Sec. 6, and Brazil LGPD Art. 8.';

-- -----------------------------------------------------------------------------
-- 2. AUTHENTICATED CONSENT RECORDING RPC (public.record_privacy_consent)
-- -----------------------------------------------------------------------------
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
-- 3. SELF-SERVICE DATA PORTABILITY EXPORT RPC (public.export_own_data)
-- -----------------------------------------------------------------------------
-- Strictly exports ONLY auth.uid()'s own personal records in machine-readable JSON.
-- Satisfies GDPR Art. 15/20, UK GDPR, Brazil LGPD Art. 18(V), India DPDP Sec. 11,
-- California CCPA/CPRA, and Apple/Google Play transparency expectations.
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
  v_consents jsonb := '[]'::jsonb;
  v_transactions jsonb := '[]'::jsonb;
  v_print_designs jsonb := '[]'::jsonb;
  v_email_prefs jsonb := '[]'::jsonb;
  v_waitlist jsonb := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to export personal data.'
      USING ERRCODE = '28000';
  END IF;

  SELECT email INTO v_email FROM auth.users WHERE id = v_uid;

  IF to_regclass('public.users') IS NOT NULL THEN
    SELECT to_jsonb(u) INTO v_profile
      FROM public.users u
     WHERE u.id = v_uid;
  END IF;

  IF to_regclass('public.user_privacy_consents') IS NOT NULL THEN
    SELECT COALESCE(jsonb_agg(to_jsonb(c) ORDER BY c.created_at DESC), '[]'::jsonb)
      INTO v_consents
      FROM public.user_privacy_consents c
     WHERE c.user_id = v_uid;
  END IF;

  IF to_regclass('public.transactions') IS NOT NULL THEN
    SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.created_at DESC), '[]'::jsonb)
      INTO v_transactions
      FROM public.transactions t
     WHERE t.user_id = v_uid;
  END IF;

  IF to_regclass('public.print_designs') IS NOT NULL THEN
    SELECT COALESCE(jsonb_agg(to_jsonb(d) ORDER BY d.created_at DESC), '[]'::jsonb)
      INTO v_print_designs
      FROM public.print_designs d
     WHERE d.user_id = v_uid;
  END IF;

  IF to_regclass('public.print_email_preferences') IS NOT NULL THEN
    SELECT COALESCE(jsonb_agg(to_jsonb(p)), '[]'::jsonb)
      INTO v_email_prefs
      FROM public.print_email_preferences p
     WHERE p.user_id = v_uid;
  END IF;

  IF v_email IS NOT NULL AND to_regclass('public.print_waitlist') IS NOT NULL THEN
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'email', w.email,
      'platform', w.platform,
      'source', w.source,
      'created_at', w.created_at
    )), '[]'::jsonb)
      INTO v_waitlist
      FROM public.print_waitlist w
     WHERE LOWER(w.email) = LOWER(v_email);
  END IF;

  RETURN jsonb_build_object(
    'exported_at', NOW(),
    'schema_version', '1.0',
    'data_controller', 'Pathfindr / Map of the Heavens',
    'contact', 'privacy@pathfindr.world',
    'user_id', v_uid,
    'auth_email', v_email,
    'profile', v_profile,
    'privacy_consents', v_consents,
    'transactions', v_transactions,
    'print_designs', v_print_designs,
    'email_preferences', v_email_prefs,
    'waitlist_records', v_waitlist
  );
END;
$$;

REVOKE ALL ON FUNCTION public.export_own_data() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.export_own_data() TO authenticated;

COMMENT ON FUNCTION public.export_own_data() IS
  'Self-service machine-readable JSON export for GDPR Art. 20, Brazil LGPD Art. 18, India DPDP Sec. 11, and CCPA/CPRA portability.';

-- -----------------------------------------------------------------------------
-- 4. ENHANCED IN-APP ACCOUNT DELETION RPC (public.delete_own_account)
-- -----------------------------------------------------------------------------
-- Extends Migration 035 deletion to also erase user_privacy_consents and any
-- waitlist entries associated with the caller's verified email address.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delete_own_account()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT;
  v_deleted_at TIMESTAMPTZ := NOW();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to delete account.'
      USING ERRCODE = '28000';
  END IF;

  SELECT email INTO v_email FROM auth.users WHERE id = v_uid;

  -- Anonymize transaction history (retain non-PII financial ledger only for statutory tax/accounting)
  IF to_regclass('public.transactions') IS NOT NULL THEN
    UPDATE public.transactions
       SET user_id = NULL,
           email = NULL
     WHERE user_id = v_uid;
  END IF;

  -- Delete matching waitlist records linked to verified user email
  IF v_email IS NOT NULL AND to_regclass('public.print_waitlist') IS NOT NULL THEN
    DELETE FROM public.print_waitlist WHERE LOWER(email) = LOWER(v_email);
  END IF;

  -- Delete privacy consent logs
  IF to_regclass('public.user_privacy_consents') IS NOT NULL THEN
    DELETE FROM public.user_privacy_consents WHERE user_id = v_uid;
  END IF;

  -- Delete user-owned application records across optional tables
  IF to_regclass('public.print_designs') IS NOT NULL THEN
    DELETE FROM public.print_designs WHERE user_id = v_uid;
  END IF;

  IF to_regclass('public.print_email_preferences') IS NOT NULL THEN
    DELETE FROM public.print_email_preferences WHERE user_id = v_uid;
  END IF;

  IF to_regclass('public.route_shares') IS NOT NULL THEN
    DELETE FROM public.route_shares WHERE owner_id = v_uid;
  END IF;

  IF to_regclass('public.route_runs') IS NOT NULL THEN
    DELETE FROM public.route_runs WHERE owner_id = v_uid;
  END IF;

  IF to_regclass('public.replays') IS NOT NULL THEN
    DELETE FROM public.replays WHERE user_id = v_uid;
  END IF;

  IF to_regclass('public.user_achievements') IS NOT NULL THEN
    DELETE FROM public.user_achievements WHERE user_id = v_uid;
  END IF;

  IF to_regclass('public.challenge_entries') IS NOT NULL THEN
    DELETE FROM public.challenge_entries WHERE user_id = v_uid;
  END IF;

  IF to_regclass('public.city_leaderboards') IS NOT NULL THEN
    DELETE FROM public.city_leaderboards WHERE user_id = v_uid;
  END IF;

  IF to_regclass('public.leaderboards') IS NOT NULL THEN
    DELETE FROM public.leaderboards WHERE user_id = v_uid;
  END IF;

  IF to_regclass('public.ranked_runs') IS NOT NULL THEN
    DELETE FROM public.ranked_runs WHERE user_id = v_uid;
  END IF;

  IF to_regclass('public.community_suggestion_votes') IS NOT NULL THEN
    DELETE FROM public.community_suggestion_votes WHERE user_id = v_uid;
  END IF;

  IF to_regclass('public.games') IS NOT NULL THEN
    DELETE FROM public.games WHERE user_id = v_uid;
  END IF;

  IF to_regclass('public.sessions') IS NOT NULL THEN
    DELETE FROM public.sessions WHERE user_id = v_uid;
  END IF;

  IF to_regclass('public.events') IS NOT NULL THEN
    DELETE FROM public.events WHERE user_id = v_uid;
  END IF;

  IF to_regclass('public.analytics_sessions') IS NOT NULL THEN
    DELETE FROM public.analytics_sessions WHERE user_id = v_uid;
  END IF;

  IF to_regclass('public.funnels') IS NOT NULL THEN
    DELETE FROM public.funnels WHERE user_id = v_uid;
  END IF;

  IF to_regclass('public.users') IS NOT NULL THEN
    DELETE FROM public.users WHERE id = v_uid;
  END IF;

  -- Finally delete the Supabase Auth user record (cascades remaining auth sessions/tokens)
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
-- 5. AUTOMATED DATA RETENTION ENFORCEMENT (public.enforce_data_retention)
-- -----------------------------------------------------------------------------
-- Strictly service_role only. Run daily via pg_cron or scheduled backend job to
-- enforce the published Data Retention Schedule (website/data-retention.html):
--   - Raw telemetry/events/funnels/analytics_sessions: purged after 365 days
--   - Print campaign events: purged after 365 days
--   - Abandoned unpaid print orders ('preparing'/'awaiting_payment'): 30 days
--   - Rate-limit windows (print_request_limits): 1 day
--   - Stale waitlist signups (print_waitlist): 730 days (24 months)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_data_retention()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_events_deleted INTEGER := 0;
  v_campaign_events_deleted INTEGER := 0;
  v_analytics_sessions_deleted INTEGER := 0;
  v_funnels_deleted INTEGER := 0;
  v_abandoned_orders_deleted INTEGER := 0;
  v_rate_limits_deleted INTEGER := 0;
  v_waitlist_deleted INTEGER := 0;
BEGIN
  IF to_regclass('public.events') IS NOT NULL THEN
    DELETE FROM public.events WHERE created_at < NOW() - INTERVAL '365 days';
    GET DIAGNOSTICS v_events_deleted = ROW_COUNT;
  END IF;

  IF to_regclass('public.print_campaign_events') IS NOT NULL THEN
    DELETE FROM public.print_campaign_events WHERE created_at < NOW() - INTERVAL '365 days';
    GET DIAGNOSTICS v_campaign_events_deleted = ROW_COUNT;
  END IF;

  IF to_regclass('public.analytics_sessions') IS NOT NULL THEN
    DELETE FROM public.analytics_sessions WHERE started_at < NOW() - INTERVAL '365 days';
    GET DIAGNOSTICS v_analytics_sessions_deleted = ROW_COUNT;
  END IF;

  IF to_regclass('public.funnels') IS NOT NULL THEN
    DELETE FROM public.funnels WHERE created_at < NOW() - INTERVAL '365 days';
    GET DIAGNOSTICS v_funnels_deleted = ROW_COUNT;
  END IF;

  IF to_regclass('public.print_orders') IS NOT NULL THEN
    DELETE FROM public.print_orders
     WHERE status IN ('preparing', 'awaiting_payment')
       AND created_at < NOW() - INTERVAL '30 days';
    GET DIAGNOSTICS v_abandoned_orders_deleted = ROW_COUNT;
  END IF;

  IF to_regclass('public.print_request_limits') IS NOT NULL THEN
    DELETE FROM public.print_request_limits WHERE window_start < NOW() - INTERVAL '1 day';
    GET DIAGNOSTICS v_rate_limits_deleted = ROW_COUNT;
  END IF;

  IF to_regclass('public.print_waitlist') IS NOT NULL THEN
    DELETE FROM public.print_waitlist WHERE created_at < NOW() - INTERVAL '730 days';
    GET DIAGNOSTICS v_waitlist_deleted = ROW_COUNT;
  END IF;

  RETURN jsonb_build_object(
    'executed_at', NOW(),
    'events_deleted', v_events_deleted,
    'print_campaign_events_deleted', v_campaign_events_deleted,
    'analytics_sessions_deleted', v_analytics_sessions_deleted,
    'funnels_deleted', v_funnels_deleted,
    'abandoned_orders_deleted', v_abandoned_orders_deleted,
    'rate_limits_deleted', v_rate_limits_deleted,
    'waitlist_deleted', v_waitlist_deleted
  );
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_data_retention() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enforce_data_retention() TO service_role;

COMMENT ON FUNCTION public.enforce_data_retention() IS
  'Enforces published Pathfindr / Map of the Heavens data retention TTLs across telemetry, abandoned orders, rate limits, and waitlist tables. Schedule daily via pg_cron.';
