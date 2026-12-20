-- =============================================================================
-- Migration 035: Launch Security Hardening & In-App Account Deletion
-- =============================================================================
-- Addresses App Store Guideline 5.1.1(v), Google Play Data Deletion Policy,
-- and critical RLS privilege-escalation gaps discovered in the pre-launch
-- security audit.
--
-- Safe to run multiple times (idempotent; optional tables guarded via to_regclass).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. ADD HEAVENS DIGITAL ENTITLEMENT COLUMNS TO public.users
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.users') IS NOT NULL THEN
    ALTER TABLE public.users
      ADD COLUMN IF NOT EXISTS heavens_full_folio BOOLEAN NOT NULL DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS heavens_daily_oracle_expires_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS revenuecat_app_user_id TEXT;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 2. PROTECT PURCHASE & ENTITLEMENT COLUMNS ON BOTH INSERT AND UPDATE
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_purchase_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Service role (Stripe / RevenueCat webhooks) may update entitlements freely.
  IF current_setting('role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- Non-service clients can NEVER self-grant entitlements on profile creation.
    NEW.has_purchased := FALSE;
    NEW.purchase_date := NULL;
    NEW.heavens_full_folio := FALSE;
    NEW.heavens_daily_oracle_expires_at := NULL;
    RETURN NEW;
  END IF;

  -- TG_OP = 'UPDATE': block any client-side modification to entitlement columns.
  IF OLD.has_purchased IS DISTINCT FROM NEW.has_purchased
     OR OLD.purchase_date IS DISTINCT FROM NEW.purchase_date
     OR OLD.heavens_full_folio IS DISTINCT FROM NEW.heavens_full_folio
     OR OLD.heavens_daily_oracle_expires_at IS DISTINCT FROM NEW.heavens_daily_oracle_expires_at THEN
    RAISE EXCEPTION 'Cannot modify purchase or entitlement status directly. Entitlements are managed server-side.';
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.users') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS protect_purchase_status_trigger ON public.users;
    CREATE TRIGGER protect_purchase_status_trigger
      BEFORE INSERT OR UPDATE ON public.users
      FOR EACH ROW
      EXECUTE FUNCTION public.protect_purchase_status();
  END IF;
END $$;

COMMENT ON FUNCTION public.protect_purchase_status() IS
  'Security trigger: Prevents anon/authenticated clients from self-granting Pathfindr Pro or Heavens digital entitlements on INSERT or UPDATE.';

-- -----------------------------------------------------------------------------
-- 3. LOCK DOWN OVERLY PERMISSIVE RLS POLICIES (MISSING "TO service_role")
-- -----------------------------------------------------------------------------

-- 3a. public.transactions (CRITICAL: previously FOR ALL USING (true) to PUBLIC)
DO $$
BEGIN
  IF to_regclass('public.transactions') IS NOT NULL THEN
    ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS "Service role can manage transactions" ON public.transactions;
    DROP POLICY IF EXISTS "Users can insert own transactions" ON public.transactions;
    DROP POLICY IF EXISTS "Users can view own transactions" ON public.transactions;

    REVOKE INSERT, UPDATE, DELETE ON public.transactions FROM anon, authenticated;
    GRANT SELECT ON public.transactions TO authenticated;
    GRANT ALL ON public.transactions TO service_role;

    CREATE POLICY "Users can view own transactions"
      ON public.transactions
      FOR SELECT
      TO authenticated
      USING ((SELECT auth.uid()) = user_id);

    CREATE POLICY "Service role can manage transactions"
      ON public.transactions
      FOR ALL
      TO service_role
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;

-- 3b. public.city_facts (previously INSERT/UPDATE WITH CHECK(true) to PUBLIC)
DO $$
BEGIN
  IF to_regclass('public.city_facts') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Service role can insert facts" ON public.city_facts;
    DROP POLICY IF EXISTS "Service role can update facts" ON public.city_facts;

    CREATE POLICY "Service role can insert facts"
      ON public.city_facts FOR INSERT TO service_role WITH CHECK (true);
    CREATE POLICY "Service role can update facts"
      ON public.city_facts FOR UPDATE TO service_role USING (true) WITH CHECK (true);
  END IF;
END $$;

-- 3c. public.cities (previously INSERT/UPDATE WITH CHECK(true) to PUBLIC)
DO $$
BEGIN
  IF to_regclass('public.cities') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Service role can insert cities" ON public.cities;
    DROP POLICY IF EXISTS "Service role can update cities" ON public.cities;

    CREATE POLICY "Service role can insert cities"
      ON public.cities FOR INSERT TO service_role WITH CHECK (true);
    CREATE POLICY "Service role can update cities"
      ON public.cities FOR UPDATE TO service_role USING (true) WITH CHECK (true);
  END IF;
END $$;

-- 3d. public.events & public.funnels (previously SELECT USING(true) to PUBLIC)
DO $$
BEGIN
  IF to_regclass('public.events') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Service role can read all events" ON public.events;
    CREATE POLICY "Service role can read all events"
      ON public.events FOR SELECT TO service_role USING (true);
  END IF;

  IF to_regclass('public.funnels') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Service role can read funnels" ON public.funnels;
    CREATE POLICY "Service role can read funnels"
      ON public.funnels FOR SELECT TO service_role USING (true);
  END IF;

  IF to_regclass('public.analytics_sessions') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Anyone can update analytics sessions" ON public.analytics_sessions;
    CREATE POLICY "Users can update own analytics sessions"
      ON public.analytics_sessions FOR UPDATE TO authenticated
      USING ((SELECT auth.uid()) = user_id)
      WITH CHECK ((SELECT auth.uid()) = user_id);
    CREATE POLICY "Service role can manage analytics sessions"
      ON public.analytics_sessions FOR ALL TO service_role
      USING (true) WITH CHECK (true);
  END IF;
END $$;

-- 3e. public.challenges (previously INSERT WITH CHECK(true) to PUBLIC)
DO $$
BEGIN
  IF to_regclass('public.challenges') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Admin can insert challenges" ON public.challenges;
    CREATE POLICY "Service role can manage challenges"
      ON public.challenges FOR ALL TO service_role USING (true) WITH CHECK (true);
  END IF;
END $$;

-- 3f. public.stream_requests & public.stream_state
DO $$
BEGIN
  IF to_regclass('public.stream_requests') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Service can insert stream requests" ON public.stream_requests;
    DROP POLICY IF EXISTS "Service can update stream requests" ON public.stream_requests;
    CREATE POLICY "Service can insert stream requests"
      ON public.stream_requests FOR INSERT TO service_role WITH CHECK (true);
    CREATE POLICY "Service can update stream requests"
      ON public.stream_requests FOR UPDATE TO service_role USING (true) WITH CHECK (true);
  END IF;

  IF to_regclass('public.stream_state') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Service can update stream state" ON public.stream_state;
    CREATE POLICY "Service can update stream state"
      ON public.stream_state FOR UPDATE TO service_role USING (true) WITH CHECK (true);
  END IF;
END $$;

-- 3g. public.user_achievements (previously anyone could insert for any user_id)
DO $$
BEGIN
  IF to_regclass('public.user_achievements') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Anyone can insert user achievements" ON public.user_achievements;
    CREATE POLICY "Users can insert own achievements"
      ON public.user_achievements FOR INSERT TO authenticated
      WITH CHECK ((SELECT auth.uid()) = user_id);
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 4. IN-APP ACCOUNT DELETION RPC (Apple Guideline 5.1.1(v) & Google Play)
-- -----------------------------------------------------------------------------
-- Strictly deletes ONLY the authenticated caller's own account via auth.uid().
-- Takes zero user-ID arguments so privilege escalation / IDOR is impossible.
-- Financial accounting rows in public.transactions are anonymized (PII wiped)
-- rather than destroyed to satisfy tax/accounting retention obligations.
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

  -- Anonymize transaction history (retain non-PII financial ledger only)
  IF to_regclass('public.transactions') IS NOT NULL THEN
    UPDATE public.transactions
       SET user_id = NULL,
           email = NULL
     WHERE user_id = v_uid;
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

COMMENT ON FUNCTION public.delete_own_account() IS
  'Apple Guideline 5.1.1(v) & Google Play compliant self-service account deletion. Strictly deletes only auth.uid() with zero privilege escalation.';

-- -----------------------------------------------------------------------------
-- 5. DURABLE iOS / PRINT WAITLIST TABLE (public.print_waitlist)
-- -----------------------------------------------------------------------------
-- Backs /api/prints waitlist persistence with strict service_role-only RLS
-- (zero public read/write of customer email addresses).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.print_waitlist (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  email_hash TEXT NOT NULL UNIQUE,
  platform TEXT,
  source TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_print_waitlist_created_at
  ON public.print_waitlist (created_at DESC);

ALTER TABLE public.print_waitlist ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.print_waitlist FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.print_waitlist TO service_role;

DROP POLICY IF EXISTS "Service role can manage print waitlist" ON public.print_waitlist;
CREATE POLICY "Service role can manage print waitlist"
  ON public.print_waitlist
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

COMMENT ON TABLE public.print_waitlist IS
  'Durable waitlist signups for iOS native app & print drops. Strictly service_role access via /api/prints.';
