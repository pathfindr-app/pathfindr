-- =============================================================================
-- Map of the Heavens — Migration 005: Free Lifetime Early Access Invite Codes
-- =============================================================================
-- Run on the dedicated Map of the Heavens Supabase project
-- (`muhoktuvudgtrtavrtmq.supabase.co`), after `001`–`004`.
--
-- Scope (STRICT):
--   - Invite codes unlock ONLY the $3 one-time Early Access Pass
--     (`heavens_full_folio = TRUE`), NEVER future recurring AI/subscription tiers
--     (`heavens_daily_oracle_expires_at` is NEVER modified).
--   - Supports both single-seat personal creator links (`max_uses = 1`) and
--     capped multi-seat audience drops (`max_uses = 10`, `25`, etc.).
--   - Atomic `redeem_heavens_invite()` RPC prevents over-redemption races and
--     is idempotent if a user already has Early Access unlocked.
--
-- Safe to run multiple times (idempotent).
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.invite_codes (
  code TEXT PRIMARY KEY,
  label TEXT,
  creator_handle TEXT,
  max_uses INTEGER NOT NULL DEFAULT 1 CHECK (max_uses >= 1 AND max_uses <= 100000),
  uses_count INTEGER NOT NULL DEFAULT 0 CHECK (uses_count >= 0),
  expires_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (code = UPPER(TRIM(code)) AND LENGTH(code) BETWEEN 3 AND 40)
);

CREATE TABLE IF NOT EXISTS public.invite_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL REFERENCES public.invite_codes(code) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  email TEXT,
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, code)
);

CREATE INDEX IF NOT EXISTS idx_invite_redemptions_code
  ON public.invite_redemptions (code, redeemed_at DESC);

CREATE INDEX IF NOT EXISTS idx_invite_redemptions_user
  ON public.invite_redemptions (user_id);

ALTER TABLE public.invite_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invite_redemptions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.invite_codes FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.invite_codes TO service_role;

REVOKE ALL ON public.invite_redemptions FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE ON public.invite_redemptions FROM authenticated;
GRANT SELECT ON public.invite_redemptions TO authenticated;
GRANT ALL ON public.invite_redemptions TO service_role;

DROP POLICY IF EXISTS "Service role manages invite codes" ON public.invite_codes;
CREATE POLICY "Service role manages invite codes"
  ON public.invite_codes
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Users can view own invite redemptions" ON public.invite_redemptions;
CREATE POLICY "Users can view own invite redemptions"
  ON public.invite_redemptions
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Service role manages invite redemptions" ON public.invite_redemptions;
CREATE POLICY "Service role manages invite redemptions"
  ON public.invite_redemptions
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP TRIGGER IF EXISTS update_invite_codes_updated_at ON public.invite_codes;
CREATE TRIGGER update_invite_codes_updated_at
  BEFORE UPDATE ON public.invite_codes
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- -----------------------------------------------------------------------------
-- ATOMIC INVITE REDEMPTION RPC (strictly heavens_full_folio ONLY)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.redeem_heavens_invite(
  p_user_id UUID,
  p_code TEXT,
  p_email TEXT DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code TEXT := UPPER(TRIM(COALESCE(p_code, '')));
  v_now TIMESTAMPTZ := NOW();
  v_invite public.invite_codes%ROWTYPE;
  v_user public.users%ROWTYPE;
  v_existing_redemption UUID;
BEGIN
  IF p_user_id IS NULL OR v_code = '' THEN
    RETURN jsonb_build_object('ok', FALSE, 'reason', 'invalid_request');
  END IF;

  -- Lock the invite code row to prevent seat-cap races
  SELECT * INTO v_invite
    FROM public.invite_codes
   WHERE code = v_code
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'reason', 'invalid_code');
  END IF;

  -- Ensure user profile row exists
  INSERT INTO public.users (id, email)
  VALUES (p_user_id, NULLIF(LOWER(TRIM(COALESCE(p_email, ''))), ''))
  ON CONFLICT (id) DO NOTHING;

  SELECT * INTO v_user
    FROM public.users
   WHERE id = p_user_id
   FOR UPDATE;

  -- Idempotent if this user already redeemed this exact code
  SELECT id INTO v_existing_redemption
    FROM public.invite_redemptions
   WHERE user_id = p_user_id
     AND code = v_code;

  IF v_existing_redemption IS NOT NULL THEN
    IF NOT COALESCE(v_user.heavens_full_folio, FALSE) THEN
      UPDATE public.users
         SET heavens_full_folio = TRUE,
             has_purchased = TRUE,
             purchase_date = COALESCE(purchase_date, v_now),
             updated_at = v_now
       WHERE id = p_user_id;
    END IF;
    RETURN jsonb_build_object(
      'ok', TRUE,
      'unlocked', TRUE,
      'already_unlocked', TRUE,
      'tier', CASE
        WHEN v_user.heavens_daily_oracle_expires_at IS NOT NULL
         AND v_user.heavens_daily_oracle_expires_at > v_now
        THEN 'daily_oracle'
        ELSE 'full_folio'
      END,
      'code', v_code,
      'label', v_invite.label,
      'seats_remaining', GREATEST(0, v_invite.max_uses - v_invite.uses_count)
    );
  END IF;

  -- Do not waste a seat if user already owns Early Access or Daily Oracle
  IF COALESCE(v_user.heavens_full_folio, FALSE)
     OR COALESCE(v_user.has_purchased, FALSE)
     OR (v_user.heavens_daily_oracle_expires_at IS NOT NULL AND v_user.heavens_daily_oracle_expires_at > v_now) THEN
    RETURN jsonb_build_object(
      'ok', TRUE,
      'unlocked', TRUE,
      'already_unlocked', TRUE,
      'tier', CASE
        WHEN v_user.heavens_daily_oracle_expires_at IS NOT NULL
         AND v_user.heavens_daily_oracle_expires_at > v_now
        THEN 'daily_oracle'
        ELSE 'full_folio'
      END,
      'code', v_code,
      'label', v_invite.label,
      'seats_remaining', GREATEST(0, v_invite.max_uses - v_invite.uses_count)
    );
  END IF;

  IF NOT COALESCE(v_invite.is_active, FALSE) THEN
    RETURN jsonb_build_object('ok', FALSE, 'reason', 'inactive');
  END IF;

  IF v_invite.expires_at IS NOT NULL AND v_invite.expires_at <= v_now THEN
    RETURN jsonb_build_object('ok', FALSE, 'reason', 'expired');
  END IF;

  IF v_invite.uses_count >= v_invite.max_uses THEN
    RETURN jsonb_build_object('ok', FALSE, 'reason', 'exhausted');
  END IF;

  INSERT INTO public.invite_redemptions (code, user_id, email, redeemed_at)
  VALUES (v_code, p_user_id, COALESCE(NULLIF(LOWER(TRIM(COALESCE(p_email, ''))), ''), v_user.email), v_now);

  UPDATE public.invite_codes
     SET uses_count = uses_count + 1,
         updated_at = v_now
   WHERE code = v_code;

  -- Record $0 audit transaction strictly for heavens_full_folio
  INSERT INTO public.transactions (
    user_id,
    email,
    stripe_session_id,
    amount,
    currency,
    status,
    product_id,
    metadata
  )
  VALUES (
    p_user_id,
    COALESCE(NULLIF(LOWER(TRIM(COALESCE(p_email, ''))), ''), v_user.email),
    'invite:' || v_code || ':' || p_user_id::text,
    0,
    'usd',
    'completed',
    'heavens_full_folio',
    jsonb_build_object(
      'source', 'invite_code',
      'invite_code', v_code,
      'creator_handle', v_invite.creator_handle,
      'unlocks_full_folio', 'true'
    )
  )
  ON CONFLICT (stripe_session_id) DO NOTHING;

  -- STRICT: Grant ONLY heavens_full_folio ($3 Early Access Pass). NEVER touch heavens_daily_oracle_expires_at.
  UPDATE public.users
     SET heavens_full_folio = TRUE,
         has_purchased = TRUE,
         purchase_date = COALESCE(purchase_date, v_now),
         updated_at = v_now
   WHERE id = p_user_id;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'unlocked', TRUE,
    'already_unlocked', FALSE,
    'tier', 'full_folio',
    'code', v_code,
    'label', v_invite.label,
    'seats_remaining', GREATEST(0, v_invite.max_uses - (v_invite.uses_count + 1))
  );
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_heavens_invite(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_heavens_invite(UUID, TEXT, TEXT) TO service_role;

-- Seed default Phase I early-access batch (100 free passes, idempotent)
INSERT INTO public.invite_codes (code, label, creator_handle, max_uses, is_active)
VALUES ('EARLY100', 'Early Access — Phase I (100 Free Passes)', NULL, 100, TRUE)
ON CONFLICT (code) DO NOTHING;
