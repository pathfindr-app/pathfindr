-- Server-verified single-route challenge leaderboards and cumulative global standings.
-- No client score writes; all mutations and board reads go through service_role API routes.
BEGIN;

-- Preserve any pre-existing legacy challenge_entries table (from 007_challenges.sql) before creating the v2 schema.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'challenge_entries'
  ) AND NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'challenge_entries'
      AND column_name = 'challenge_slug'
  ) THEN
    ALTER TABLE public.challenge_entries RENAME TO legacy_challenge_entries;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.challenge_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_slug text NOT NULL,
  city_id text NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL,
  accuracy integer NOT NULL CHECK (accuracy BETWEEN 0 AND 1000000),
  user_meters double precision NOT NULL CHECK (user_meters > 0),
  optimal_meters double precision NOT NULL CHECK (optimal_meters > 0),
  elapsed_ms integer NOT NULL DEFAULT 0 CHECK (elapsed_ms >= 0),
  completed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS challenge_entries_slug_board_idx
  ON public.challenge_entries (challenge_slug, accuracy DESC, elapsed_ms ASC, completed_at ASC);

CREATE INDEX IF NOT EXISTS challenge_entries_user_slug_idx
  ON public.challenge_entries (user_id, challenge_slug);

ALTER TABLE public.challenge_entries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.challenge_entries FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.challenge_entries TO service_role;

CREATE OR REPLACE FUNCTION public.get_challenge_board(
  p_slug text,
  p_limit integer DEFAULT 50
)
RETURNS TABLE (
  rank bigint,
  user_id uuid,
  username text,
  accuracy integer,
  user_meters double precision,
  optimal_meters double precision,
  elapsed_ms integer,
  completed_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH best AS (
    SELECT DISTINCT ON (ce.user_id)
      ce.user_id,
      ce.username,
      ce.accuracy,
      ce.user_meters,
      ce.optimal_meters,
      ce.elapsed_ms,
      ce.completed_at
    FROM public.challenge_entries ce
    WHERE ce.challenge_slug = p_slug
    ORDER BY ce.user_id, ce.accuracy DESC, ce.elapsed_ms ASC, ce.completed_at ASC
  )
  SELECT
    row_number() OVER (ORDER BY b.accuracy DESC, b.elapsed_ms ASC, b.completed_at ASC)::bigint AS rank,
    b.user_id,
    b.username,
    b.accuracy,
    b.user_meters,
    b.optimal_meters,
    b.elapsed_ms,
    b.completed_at
  FROM best b
  ORDER BY b.accuracy DESC, b.elapsed_ms ASC, b.completed_at ASC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 50), 200));
$$;

REVOKE ALL ON FUNCTION public.get_challenge_board(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_challenge_board(text, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.get_global_leaderboard(
  p_limit integer DEFAULT 50
)
RETURNS TABLE (
  rank bigint,
  user_id uuid,
  username text,
  cumulative_points integer,
  cities_count integer,
  total_runs integer,
  avg_accuracy integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH all_entries AS (
    SELECT
      rr.user_id,
      rr.username,
      'ranked:' || rr.place_id AS entry_key,
      rr.accuracy,
      rr.completed_at
    FROM public.ranked_runs rr
    WHERE rr.completed_at IS NOT NULL
      AND NOT rr.invalidated
      AND rr.accuracy IS NOT NULL
    UNION ALL
    SELECT
      ce.user_id,
      ce.username,
      'challenge:' || ce.challenge_slug AS entry_key,
      ce.accuracy,
      ce.completed_at
    FROM public.challenge_entries ce
  ),
  best_per_entry AS (
    SELECT
      ae.user_id,
      ae.entry_key,
      MAX(ae.accuracy) AS best_accuracy
    FROM all_entries ae
    GROUP BY ae.user_id, ae.entry_key
  ),
  user_runs AS (
    SELECT
      ae.user_id,
      COUNT(*)::integer AS total_runs
    FROM all_entries ae
    GROUP BY ae.user_id
  ),
  latest_names AS (
    SELECT DISTINCT ON (ae.user_id)
      ae.user_id,
      ae.username
    FROM all_entries ae
    ORDER BY ae.user_id, ae.completed_at DESC
  ),
  agg AS (
    SELECT
      b.user_id,
      COALESCE(ln.username, 'Player') AS username,
      SUM(ROUND(b.best_accuracy / 1000.0))::integer AS cumulative_points,
      COUNT(*)::integer AS cities_count,
      ur.total_runs,
      ROUND(AVG(b.best_accuracy))::integer AS avg_accuracy
    FROM best_per_entry b
    JOIN user_runs ur ON ur.user_id = b.user_id
    LEFT JOIN latest_names ln ON ln.user_id = b.user_id
    GROUP BY b.user_id, ln.username, ur.total_runs
  )
  SELECT
    row_number() OVER (
      ORDER BY a.cumulative_points DESC, a.avg_accuracy DESC, a.cities_count DESC, a.user_id ASC
    )::bigint AS rank,
    a.user_id,
    a.username,
    a.cumulative_points,
    a.cities_count,
    a.total_runs,
    a.avg_accuracy
  FROM agg a
  ORDER BY a.cumulative_points DESC, a.avg_accuracy DESC, a.cities_count DESC, a.user_id ASC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 50), 200));
$$;

REVOKE ALL ON FUNCTION public.get_global_leaderboard(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_global_leaderboard(integer) TO service_role;

COMMIT;
