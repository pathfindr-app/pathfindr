-- =============================================================================
-- Migration 038: Heavens 5x7 Tarot Sizes on print_orders + Free 10 Saved Skies Cap
-- =============================================================================
-- Safe to run multiple times (idempotent).
-- =============================================================================

-- 1. Expand public.print_orders size check to include QPMN 5x7 tarot editions
--    ('5x7', '5x7-3pack') alongside all verified Prodigi print & apparel sizes.
DO $$
BEGIN
  IF to_regclass('public.print_orders') IS NOT NULL THEN
    ALTER TABLE public.print_orders DROP CONSTRAINT IF EXISTS print_orders_size_check;
    ALTER TABLE public.print_orders ADD CONSTRAINT print_orders_size_check
      CHECK (size IN (
        '5x7','5x7-3pack',
        '8x10','12x16','18x24',
        '12x18','18x12','16x20','a3',
        '20x24','20x28','24x24','24x28',
        '24x36','36x24','28x40','30x45','45x30','36x42',
        'XS','S','M','L','XL','2XL','3XL'
      ));
  END IF;
END $$;

-- 2. Enforce max 10 saved celestial designs per free user on public.print_designs.
--    Paid accounts (has_purchased / heavens_full_folio / active Daily Oracle) and
--    service_role operations remain unlimited.
CREATE OR REPLACE FUNCTION public.enforce_free_celestial_design_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_celestial BOOLEAN := FALSE;
  v_is_paid BOOLEAN := FALSE;
  v_existing_count INTEGER := 0;
BEGIN
  IF current_setting('role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  v_is_celestial := (
    (NEW.design ->> 'heavensProduct') IS NOT NULL
    OR (NEW.design ->> 'city') = 'heavens'
    OR COALESCE((NEW.design ->> 'kind'), '') IN ('heavens', 'celestial', 'birth_sky', 'heavens_sky_v1')
  );

  IF NOT v_is_celestial THEN
    RETURN NEW;
  END IF;

  -- Check paid entitlement on public.users if the table & entitlement columns exist
  IF to_regclass('public.users') IS NOT NULL THEN
    BEGIN
      EXECUTE
        'SELECT COALESCE(has_purchased, FALSE)
             OR COALESCE(heavens_full_folio, FALSE)
             OR (heavens_daily_oracle_expires_at IS NOT NULL AND heavens_daily_oracle_expires_at > NOW())
           FROM public.users
          WHERE id = $1'
        INTO v_is_paid
        USING NEW.user_id;
    EXCEPTION WHEN undefined_column THEN
      v_is_paid := FALSE;
    END;
  END IF;

  IF COALESCE(v_is_paid, FALSE) THEN
    RETURN NEW;
  END IF;

  SELECT COUNT(*) INTO v_existing_count
    FROM public.print_designs
   WHERE user_id = NEW.user_id
     AND (
       (design ->> 'heavensProduct') IS NOT NULL
       OR (design ->> 'city') = 'heavens'
       OR COALESCE((design ->> 'kind'), '') IN ('heavens', 'celestial', 'birth_sky', 'heavens_sky_v1')
     );

  IF v_existing_count >= 10 THEN
    RAISE EXCEPTION 'Free accounts can save up to 10 celestial sky designs. Delete an older saved sky or upgrade for unlimited saved skies.'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.print_designs') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS enforce_free_celestial_design_limit_trigger ON public.print_designs;
    CREATE TRIGGER enforce_free_celestial_design_limit_trigger
      BEFORE INSERT ON public.print_designs
      FOR EACH ROW
      EXECUTE FUNCTION public.enforce_free_celestial_design_limit();
  END IF;
END $$;
