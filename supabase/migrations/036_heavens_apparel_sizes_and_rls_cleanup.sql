-- =============================================================================
-- Migration 036: Heavens Apparel Sizes on print_orders + Telemetry View Locks + Final RLS Cleanup
-- =============================================================================
-- Safe to run multiple times (idempotent).
-- =============================================================================

-- 1. Expand public.print_orders size check to include heavyweight apparel sizes (XS..3XL)
-- alongside all Prodigi-verified print sizes so heavens_tee orders succeed cleanly.
DO $$
BEGIN
  IF to_regclass('public.print_orders') IS NOT NULL THEN
    ALTER TABLE public.print_orders DROP CONSTRAINT IF EXISTS print_orders_size_check;
    ALTER TABLE public.print_orders ADD CONSTRAINT print_orders_size_check
      CHECK (size IN (
        '8x10','12x16','18x24',
        '12x18','18x12','16x20','a3',
        '20x24','20x28','24x24','24x28',
        '24x36','36x24','28x40','30x45','45x30','36x42',
        'XS','S','M','L','XL','2XL','3XL'
      ));
  END IF;
END $$;

-- 2. Close remaining legacy open public INSERT policies on challenges & city_leaderboards
DO $$
BEGIN
  IF to_regclass('public.challenges') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Allow challenge inserts" ON public.challenges;
  END IF;

  IF to_regclass('public.city_leaderboards') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Anyone can insert city leaderboards" ON public.city_leaderboards;
    DROP POLICY IF EXISTS "Users can insert own city leaderboards" ON public.city_leaderboards;
    CREATE POLICY "Users can insert own city leaderboards"
      ON public.city_leaderboards
      FOR INSERT
      TO authenticated
      WITH CHECK ((SELECT auth.uid()) = user_id);
  END IF;
END $$;

-- 3. Lock CRO telemetry views to service_role only (zero anonymous PostgREST reads)
DO $$
DECLARE
  v_name TEXT;
BEGIN
  FOREACH v_name IN ARRAY ARRAY[
    'v_print_funnel_daily',
    'v_print_funnel_by_channel',
    'v_studio_edition_performance',
    'v_ux_friction_signals'
  ] LOOP
    IF to_regclass('public.' || v_name) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated;', v_name);
      EXECUTE format('GRANT SELECT ON public.%I TO service_role;', v_name);
    END IF;
  END LOOP;
END $$;
