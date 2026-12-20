-- =============================================================================
-- Map of the Heavens — Migration 004: Coupon Redemptions, Monetization Ledger
-- & Per-User AI Rate Limit / Monthly Spend Cap
-- =============================================================================
-- Run on the dedicated Map of the Heavens Supabase project
-- (`muhoktuvudgtrtavrtmq.supabase.co`), after `001`–`003`.
--
-- Covers:
--   1. public.coupon_redemptions + atomic RPCs (`reserve_heavens_coupon`,
--      `redeem_heavens_coupon`, `release_heavens_coupon`) for single-use FOLIO10
--   2. public.transactions extensions (`stripe_subscription_id`, `stripe_invoice_id`,
--      `print_order_id`, `metadata`) + updated `link_pending_transactions()` trigger
--      to auto-link `$49+` physical unlocks and web subscriptions on verified signup
--   3. public.ai_usage_ledger + atomic `consume_heavens_ai_allowance()` RPC
--      enforcing per-user daily call limits and monthly spend caps
--   4. Updated `delete_own_account()` cleanup
--
-- Safe to run multiple times (idempotent).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. SINGLE-USE COUPON REDEMPTIONS (public.coupon_redemptions)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.coupon_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  coupon_code TEXT NOT NULL,
  order_id TEXT,
  stripe_session_id TEXT,
  status TEXT NOT NULL DEFAULT 'reserved'
    CHECK (status IN ('reserved', 'redeemed', 'released')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  redeemed_at TIMESTAMPTZ,
  UNIQUE (user_id, coupon_code)
);

CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_user_code
  ON public.coupon_redemptions (user_id, coupon_code);

ALTER TABLE public.coupon_redemptions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.coupon_redemptions FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE ON public.coupon_redemptions FROM authenticated;
GRANT SELECT ON public.coupon_redemptions TO authenticated;
GRANT ALL ON public.coupon_redemptions TO service_role;

DROP POLICY IF EXISTS "Users can view own coupon redemptions" ON public.coupon_redemptions;
CREATE POLICY "Users can view own coupon redemptions"
  ON public.coupon_redemptions
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Service role manages coupon redemptions" ON public.coupon_redemptions;
CREATE POLICY "Service role manages coupon redemptions"
  ON public.coupon_redemptions
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP TRIGGER IF EXISTS update_coupon_redemptions_updated_at ON public.coupon_redemptions;
CREATE TRIGGER update_coupon_redemptions_updated_at
  BEFORE UPDATE ON public.coupon_redemptions
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.reserve_heavens_coupon(
  p_user_id UUID,
  p_coupon_code TEXT,
  p_order_id TEXT,
  p_ttl_minutes INTEGER DEFAULT 35
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code TEXT := UPPER(TRIM(COALESCE(p_coupon_code, '')));
  v_ttl INTERVAL := make_interval(mins => GREATEST(5, LEAST(COALESCE(p_ttl_minutes, 35), 180)));
  v_existing public.coupon_redemptions%ROWTYPE;
BEGIN
  IF p_user_id IS NULL OR v_code = '' THEN
    RETURN jsonb_build_object('allowed', FALSE, 'reason', 'invalid_request');
  END IF;

  INSERT INTO public.coupon_redemptions (user_id, coupon_code, order_id, status, created_at)
  VALUES (p_user_id, v_code, NULLIF(TRIM(COALESCE(p_order_id, '')), ''), 'reserved', NOW())
  ON CONFLICT (user_id, coupon_code) DO NOTHING;

  SELECT * INTO v_existing
    FROM public.coupon_redemptions
   WHERE user_id = p_user_id
     AND coupon_code = v_code
   FOR UPDATE;

  IF v_existing.status = 'redeemed' THEN
    RETURN jsonb_build_object('allowed', FALSE, 'reason', 'already_redeemed', 'redeemed_at', v_existing.redeemed_at);
  END IF;

  IF v_existing.status = 'reserved'
     AND v_existing.order_id IS DISTINCT FROM NULLIF(TRIM(COALESCE(p_order_id, '')), '')
     AND v_existing.created_at > NOW() - v_ttl THEN
    RETURN jsonb_build_object('allowed', FALSE, 'reason', 'reserved', 'order_id', v_existing.order_id);
  END IF;

  UPDATE public.coupon_redemptions
     SET status = 'reserved',
         order_id = NULLIF(TRIM(COALESCE(p_order_id, '')), ''),
         created_at = NOW(),
         updated_at = NOW()
   WHERE id = v_existing.id;

  RETURN jsonb_build_object('allowed', TRUE, 'status', 'reserved', 'coupon_code', v_code);
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_heavens_coupon(UUID, TEXT, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_heavens_coupon(UUID, TEXT, TEXT, INTEGER) TO service_role;

CREATE OR REPLACE FUNCTION public.redeem_heavens_coupon(
  p_user_id UUID,
  p_coupon_code TEXT,
  p_order_id TEXT DEFAULT NULL,
  p_stripe_session_id TEXT DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code TEXT := UPPER(TRIM(COALESCE(p_coupon_code, '')));
  v_now TIMESTAMPTZ := NOW();
BEGIN
  IF p_user_id IS NULL OR v_code = '' THEN
    RETURN jsonb_build_object('redeemed', FALSE);
  END IF;

  INSERT INTO public.coupon_redemptions (user_id, coupon_code, order_id, stripe_session_id, status, redeemed_at)
  VALUES (
    p_user_id,
    v_code,
    NULLIF(TRIM(COALESCE(p_order_id, '')), ''),
    NULLIF(TRIM(COALESCE(p_stripe_session_id, '')), ''),
    'redeemed',
    v_now
  )
  ON CONFLICT (user_id, coupon_code)
  DO UPDATE SET
    status = 'redeemed',
    order_id = COALESCE(EXCLUDED.order_id, public.coupon_redemptions.order_id),
    stripe_session_id = COALESCE(EXCLUDED.stripe_session_id, public.coupon_redemptions.stripe_session_id),
    redeemed_at = COALESCE(public.coupon_redemptions.redeemed_at, v_now),
    updated_at = v_now;

  RETURN jsonb_build_object('redeemed', TRUE, 'coupon_code', v_code, 'redeemed_at', v_now);
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_heavens_coupon(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_heavens_coupon(UUID, TEXT, TEXT, TEXT) TO service_role;

CREATE OR REPLACE FUNCTION public.release_heavens_coupon(
  p_user_id UUID,
  p_coupon_code TEXT,
  p_order_id TEXT
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code TEXT := UPPER(TRIM(COALESCE(p_coupon_code, '')));
  v_updated INTEGER := 0;
BEGIN
  UPDATE public.coupon_redemptions
     SET status = 'released',
         updated_at = NOW()
   WHERE user_id = p_user_id
     AND coupon_code = v_code
     AND status = 'reserved'
     AND order_id = NULLIF(TRIM(COALESCE(p_order_id, '')), '');
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN jsonb_build_object('released', v_updated > 0);
END;
$$;

REVOKE ALL ON FUNCTION public.release_heavens_coupon(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_heavens_coupon(UUID, TEXT, TEXT) TO service_role;

-- -----------------------------------------------------------------------------
-- 2. TRANSACTIONS EXTENSIONS & PENDING UNLOCK LINKING
-- -----------------------------------------------------------------------------
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT,
  ADD COLUMN IF NOT EXISTS stripe_invoice_id TEXT,
  ADD COLUMN IF NOT EXISTS print_order_id TEXT,
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_stripe_invoice_id
  ON public.transactions (stripe_invoice_id)
  WHERE stripe_invoice_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_print_order_id
  ON public.transactions (print_order_id)
  WHERE print_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_transactions_stripe_subscription_id
  ON public.transactions (stripe_subscription_id)
  WHERE stripe_subscription_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.link_pending_transactions()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_email_confirmed TIMESTAMPTZ;
  v_completed_at TIMESTAMPTZ;
  v_has_folio BOOLEAN := FALSE;
  v_oracle_expires TIMESTAMPTZ := NULL;
BEGIN
  IF NEW.email IS NULL OR TRIM(NEW.email) = '' THEN
    RETURN NEW;
  END IF;

  SELECT email_confirmed_at INTO v_email_confirmed
    FROM auth.users
   WHERE id = NEW.id;

  IF v_email_confirmed IS NULL THEN
    RETURN NEW;
  END IF;

  UPDATE public.transactions
     SET user_id = NEW.id
   WHERE LOWER(email) = LOWER(NEW.email)
     AND user_id IS NULL;

  SELECT MIN(created_at),
         BOOL_OR(
           product_id IN ('heavens_full_folio', 'heavens_poster', 'heavens_tee', 'heavens_tarot', 'heavens_physical_unlock')
           OR (metadata->>'unlocks_full_folio') = 'true'
         ),
         MAX(
           CASE
             WHEN (metadata->>'expires_at') IS NOT NULL
              AND (metadata->>'expires_at') ~ '^\d{4}-\d{2}-\d{2}T'
             THEN (metadata->>'expires_at')::timestamptz
             ELSE NULL
           END
         )
    INTO v_completed_at, v_has_folio, v_oracle_expires
    FROM public.transactions
   WHERE user_id = NEW.id
     AND status = 'completed';

  IF v_completed_at IS NOT NULL THEN
    NEW.has_purchased := TRUE;
    NEW.purchase_date := COALESCE(NEW.purchase_date, v_completed_at);
    IF COALESCE(v_has_folio, FALSE) THEN
      NEW.heavens_full_folio := TRUE;
    END IF;
    IF v_oracle_expires IS NOT NULL AND (
      NEW.heavens_daily_oracle_expires_at IS NULL OR v_oracle_expires > NEW.heavens_daily_oracle_expires_at
    ) THEN
      NEW.heavens_daily_oracle_expires_at := v_oracle_expires;
      NEW.heavens_full_folio := TRUE;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. PER-USER AI RATE LIMITS & MONTHLY SPEND CAP (public.ai_usage_ledger)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_usage_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL,
  mode TEXT NOT NULL,
  day_bucket DATE NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC')::DATE,
  month_bucket TEXT NOT NULL DEFAULT TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM'),
  request_units INTEGER NOT NULL DEFAULT 1,
  estimated_cost_microcents INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_ledger_user_day
  ON public.ai_usage_ledger (user_id, day_bucket);

CREATE INDEX IF NOT EXISTS idx_ai_usage_ledger_user_month
  ON public.ai_usage_ledger (user_id, month_bucket);

ALTER TABLE public.ai_usage_ledger ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.ai_usage_ledger FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.ai_usage_ledger TO service_role;

DROP POLICY IF EXISTS "Service role manages ai usage ledger" ON public.ai_usage_ledger;
CREATE POLICY "Service role manages ai usage ledger"
  ON public.ai_usage_ledger
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.consume_heavens_ai_allowance(
  p_user_id UUID,
  p_endpoint TEXT,
  p_mode TEXT,
  p_units INTEGER DEFAULT 1,
  p_cost_microcents INTEGER DEFAULT 10000,
  p_daily_limit INTEGER DEFAULT 15,
  p_monthly_cap_microcents INTEGER DEFAULT 2500000
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_day DATE := (NOW() AT TIME ZONE 'UTC')::DATE;
  v_month TEXT := TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM');
  v_units INTEGER := GREATEST(1, LEAST(COALESCE(p_units, 1), 20));
  v_cost INTEGER := GREATEST(0, COALESCE(p_cost_microcents, 0));
  v_day_used INTEGER := 0;
  v_month_cost INTEGER := 0;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN jsonb_build_object('allowed', FALSE, 'reason', 'auth_required');
  END IF;

  -- Serialize per-user allowance updates to prevent concurrent quota bypass
  PERFORM pg_advisory_xact_lock(hashtext('heavens_ai_quota:' || p_user_id::text));

  SELECT COALESCE(SUM(request_units), 0)
    INTO v_day_used
    FROM public.ai_usage_ledger
   WHERE user_id = p_user_id
     AND day_bucket = v_day;

  IF v_day_used + v_units > GREATEST(1, COALESCE(p_daily_limit, 15)) THEN
    RETURN jsonb_build_object(
      'allowed', FALSE,
      'reason', 'daily_quota_exceeded',
      'day_used', v_day_used,
      'daily_limit', GREATEST(1, COALESCE(p_daily_limit, 15)),
      'reset_at', ((v_day + INTERVAL '1 day') AT TIME ZONE 'UTC')
    );
  END IF;

  SELECT COALESCE(SUM(estimated_cost_microcents), 0)
    INTO v_month_cost
    FROM public.ai_usage_ledger
   WHERE user_id = p_user_id
     AND month_bucket = v_month;

  IF v_month_cost + v_cost > GREATEST(1, COALESCE(p_monthly_cap_microcents, 2500000)) THEN
    RETURN jsonb_build_object(
      'allowed', FALSE,
      'reason', 'monthly_spend_cap_exceeded',
      'month_cost_microcents', v_month_cost,
      'monthly_cap_microcents', GREATEST(1, COALESCE(p_monthly_cap_microcents, 2500000))
    );
  END IF;

  INSERT INTO public.ai_usage_ledger (
    user_id, endpoint, mode, day_bucket, month_bucket, request_units, estimated_cost_microcents
  )
  VALUES (
    p_user_id,
    LEFT(COALESCE(NULLIF(TRIM(p_endpoint), ''), 'unknown'), 64),
    LEFT(COALESCE(NULLIF(TRIM(p_mode), ''), 'unknown'), 64),
    v_day,
    v_month,
    v_units,
    v_cost
  );

  RETURN jsonb_build_object(
    'allowed', TRUE,
    'day_used', v_day_used + v_units,
    'daily_limit', GREATEST(1, COALESCE(p_daily_limit, 15)),
    'month_cost_microcents', v_month_cost + v_cost,
    'monthly_cap_microcents', GREATEST(1, COALESCE(p_monthly_cap_microcents, 2500000))
  );
END;
$$;

REVOKE ALL ON FUNCTION public.consume_heavens_ai_allowance(UUID, TEXT, TEXT, INTEGER, INTEGER, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_heavens_ai_allowance(UUID, TEXT, TEXT, INTEGER, INTEGER, INTEGER, INTEGER) TO service_role;

-- -----------------------------------------------------------------------------
-- 4. UPDATE ACCOUNT DELETION RPC CLEANUP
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

  IF to_regclass('public.transactions') IS NOT NULL THEN
    UPDATE public.transactions
       SET user_id = NULL,
           email = NULL
     WHERE user_id = v_uid;
  END IF;

  IF to_regclass('public.coupon_redemptions') IS NOT NULL THEN
    DELETE FROM public.coupon_redemptions WHERE user_id = v_uid;
  END IF;

  IF to_regclass('public.ai_usage_ledger') IS NOT NULL THEN
    DELETE FROM public.ai_usage_ledger WHERE user_id = v_uid;
  END IF;

  IF to_regclass('public.personalized_guides') IS NOT NULL THEN
    DELETE FROM public.personalized_guides WHERE user_id = v_uid;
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
