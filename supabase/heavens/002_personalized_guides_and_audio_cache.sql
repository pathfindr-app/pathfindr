-- =============================================================================
-- Map of the Heavens — Personalized Leda Guides & Ephemeral Audio Cache Schema
-- =============================================================================
-- Run on the dedicated Map of the Heavens Supabase project
-- (`muhoktuvudgtrtavrtmq.supabase.co`), strictly after
-- `001_heavens_isolated_schema.sql`.
--
-- Covers:
--   1. public.personalized_guides — Per-user delivered Chart & App Guided Tours
--      with Zero-PII aligned beat manifests, canonical storagePath pointers
--      (re-signed fresh on every GET), and 4-Level QA receipts.
--      RLS strictly scoped to `auth.uid() = user_id` + `service_role`.
--   2. public.leda_audio_cache — Zero-PII ephemeral content-addressed TTS cache
--      with composite PK `(cache_key, script_hash, voice_id)` so distinct names
--      or scripts in the same quantized chart bucket NEVER overwrite each other.
--   3. Private Storage bucket `heavens-leda-audio` (service_role uploads +
--      fresh 6-hour signed URLs; expired blobs purged via Storage REST API
--      `purgeExpiredAudioBlobs()`, never via blocked SQL DELETE on storage.objects).
--   4. Updates `export_own_data()` (redacting internal storage paths),
--      `delete_own_account()`, and `enforce_data_retention()`.
--
-- Safe to run multiple times (idempotent).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. PERSONALIZED GUIDES DELIVERED TO USER ACCOUNTS (public.personalized_guides)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.personalized_guides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  chart_signature TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'personal_chart_and_app_tour',
  display_name TEXT,
  status TEXT NOT NULL DEFAULT 'ready'
    CHECK (status IN ('queued', 'generating', 'qa_checking', 'ready', 'failed')),
  manifest_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  qa_report_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  audio_clips_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days')
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_personalized_guides_user_sig_mode
  ON public.personalized_guides (user_id, chart_signature, mode);

CREATE INDEX IF NOT EXISTS idx_personalized_guides_expires_at
  ON public.personalized_guides (expires_at);

ALTER TABLE public.personalized_guides ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.personalized_guides FROM PUBLIC, anon;
GRANT SELECT, DELETE ON public.personalized_guides TO authenticated;
GRANT ALL ON public.personalized_guides TO service_role;

DROP POLICY IF EXISTS "Users can view own personalized guides" ON public.personalized_guides;
CREATE POLICY "Users can view own personalized guides"
  ON public.personalized_guides
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete own personalized guides" ON public.personalized_guides;
CREATE POLICY "Users can delete own personalized guides"
  ON public.personalized_guides
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Service role can manage personalized guides" ON public.personalized_guides;
CREATE POLICY "Service role can manage personalized guides"
  ON public.personalized_guides
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP TRIGGER IF EXISTS update_personalized_guides_updated_at ON public.personalized_guides;
CREATE TRIGGER update_personalized_guides_updated_at
  BEFORE UPDATE ON public.personalized_guides
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- -----------------------------------------------------------------------------
-- 2. ZERO-PII EPHEMERAL LEDA AUDIO CACHE (public.leda_audio_cache)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.leda_audio_cache (
  cache_key TEXT NOT NULL,
  script_hash TEXT NOT NULL,
  voice_id TEXT NOT NULL DEFAULT 'leda-v1',
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'audio/wav',
  duration_sec DOUBLE PRECISION,
  byte_size INTEGER,
  word_timings_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  aligned_beats_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days'),
  PRIMARY KEY (cache_key, script_hash, voice_id)
);

CREATE INDEX IF NOT EXISTS idx_leda_audio_cache_expires_at
  ON public.leda_audio_cache (expires_at);

ALTER TABLE public.leda_audio_cache ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.leda_audio_cache FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.leda_audio_cache TO service_role;

DROP POLICY IF EXISTS "Service role manages leda audio cache" ON public.leda_audio_cache;
CREATE POLICY "Service role manages leda audio cache"
  ON public.leda_audio_cache
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- -----------------------------------------------------------------------------
-- 3. PRIVATE STORAGE BUCKET FOR SIGNED-URL AUDIO DELIVERY
-- -----------------------------------------------------------------------------
-- All reads occur via short-lived 6h signed URLs minted by service_role.
-- Bucket remains strictly private (`public = FALSE`).
-- Note: Expired Storage objects MUST be deleted via the Supabase Storage REST API
-- (`guide-delivery-store.cjs` -> `purgeExpiredAudioBlobs()`), NEVER via raw SQL
-- `DELETE FROM storage.objects` (which Supabase blocks via `storage.protect_delete`).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'heavens-leda-audio',
  'heavens-leda-audio',
  FALSE,
  15728640, -- 15 MB per clip cap
  ARRAY['audio/wav', 'audio/mpeg', 'audio/mp3']
)
ON CONFLICT (id) DO UPDATE
SET public = FALSE,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- -----------------------------------------------------------------------------
-- 4. UPDATE COMPLIANCE RPCs (export_own_data, delete_own_account, retention)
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
  v_profile JSONB;
  v_natal_charts JSONB;
  v_consents JSONB;
  v_transactions JSONB;
  v_guides JSONB;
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

  -- Redact internal storage paths / signed URLs from GDPR data export
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', g.id,
        'chart_signature', g.chart_signature,
        'mode', g.mode,
        'display_name', g.display_name,
        'status', g.status,
        'qa_verdict', g.qa_report_json->>'verdict',
        'created_at', g.created_at,
        'updated_at', g.updated_at,
        'expires_at', g.expires_at
      )
      ORDER BY g.updated_at DESC
    ),
    '[]'::jsonb
  )
    INTO v_guides
    FROM public.personalized_guides g
   WHERE g.user_id = v_uid;

  RETURN jsonb_build_object(
    'exported_at', NOW(),
    'schema_version', '1.1',
    'service', 'Map of the Heavens',
    'data_controller', 'Pathfindr / Map of the Heavens',
    'contact', 'privacy@pathfindr.world',
    'user_id', v_uid,
    'auth_email', v_email,
    'profile', v_profile,
    'natal_charts', v_natal_charts,
    'personalized_guides', v_guides,
    'privacy_consents', v_consents,
    'transactions', v_transactions
  );
END;
$$;

REVOKE ALL ON FUNCTION public.export_own_data() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.export_own_data() TO authenticated;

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

CREATE OR REPLACE FUNCTION public.enforce_data_retention()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_events_deleted INTEGER := 0;
  v_analytics_sessions_deleted INTEGER := 0;
  v_audio_cache_deleted INTEGER := 0;
  v_expired_guides_deleted INTEGER := 0;
BEGIN
  IF to_regclass('public.events') IS NOT NULL THEN
    DELETE FROM public.events WHERE created_at < NOW() - INTERVAL '365 days';
    GET DIAGNOSTICS v_events_deleted = ROW_COUNT;
  END IF;

  IF to_regclass('public.analytics_sessions') IS NOT NULL THEN
    DELETE FROM public.analytics_sessions WHERE started_at < NOW() - INTERVAL '365 days';
    GET DIAGNOSTICS v_analytics_sessions_deleted = ROW_COUNT;
  END IF;

  -- Note: Storage objects for expired cache entries are purged via the Storage REST API
  -- (`purgeExpiredAudioBlobs()`), while this RPC guarantees stale DB rows never linger.
  IF to_regclass('public.leda_audio_cache') IS NOT NULL THEN
    DELETE FROM public.leda_audio_cache WHERE expires_at < NOW() - INTERVAL '1 day';
    GET DIAGNOSTICS v_audio_cache_deleted = ROW_COUNT;
  END IF;

  IF to_regclass('public.personalized_guides') IS NOT NULL THEN
    DELETE FROM public.personalized_guides WHERE expires_at < NOW();
    GET DIAGNOSTICS v_expired_guides_deleted = ROW_COUNT;
  END IF;

  RETURN jsonb_build_object(
    'executed_at', NOW(),
    'events_deleted', v_events_deleted,
    'analytics_sessions_deleted', v_analytics_sessions_deleted,
    'audio_cache_deleted', v_audio_cache_deleted,
    'expired_guides_deleted', v_expired_guides_deleted
  );
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_data_retention() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enforce_data_retention() TO service_role;
