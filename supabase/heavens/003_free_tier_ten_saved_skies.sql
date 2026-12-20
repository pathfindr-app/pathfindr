-- =============================================================================
-- Map of the Heavens — Migration 003: Free Tier 10 Saved Skies Limit
-- =============================================================================
-- Updates `public.enforce_natal_chart_tier_limit()` on `public.natal_charts`
-- so free accounts can save up to 10 celestial skies / natal profiles (matching
-- `FREE_SAVED_SKIES_LIMIT = 10` in `prints/catalog-ssot.js`), while paid Full
-- Folio / Daily Oracle accounts and `service_role` remain unlimited.
--
-- Safe to run multiple times (idempotent).
-- =============================================================================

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
