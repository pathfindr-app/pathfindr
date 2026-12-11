-- Owner-authorized place rankings and Pro custom-request limits. No client score writes.
BEGIN;
CREATE TABLE IF NOT EXISTS public.ranked_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id), place_id text NOT NULL REFERENCES public.catalog_places(id), map_version text NOT NULL,
 revision integer NOT NULL DEFAULT 0, rules_version integer NOT NULL DEFAULT 1, daily_date date, username text NOT NULL, challenge jsonb NOT NULL,
 round_index integer NOT NULL DEFAULT 0 CHECK(round_index BETWEEN 0 AND 5), round_started_at timestamptz, rounds jsonb NOT NULL DEFAULT '[]',
 accuracy integer CHECK(accuracy BETWEEN 0 AND 1000000), elapsed_ms bigint CHECK(elapsed_ms>0), collectibles integer NOT NULL DEFAULT 0 CHECK(collectibles>=0),
 created_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz, invalidated boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS ranked_runs_board ON public.ranked_runs(place_id,map_version,accuracy DESC,elapsed_ms,collectibles DESC) WHERE completed_at IS NOT NULL AND NOT invalidated;
CREATE INDEX IF NOT EXISTS ranked_runs_user ON public.ranked_runs(user_id,created_at DESC);
ALTER TABLE public.ranked_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ranked_runs FROM anon,authenticated;
GRANT ALL ON public.ranked_runs TO service_role;
CREATE TABLE IF NOT EXISTS public.custom_map_request_limits (key text PRIMARY KEY,last_at timestamptz NOT NULL);
ALTER TABLE public.custom_map_request_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.custom_map_request_limits FROM anon,authenticated;
CREATE OR REPLACE FUNCTION public.claim_custom_map_request(p_user uuid,p_geocode boolean) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE last_time timestamptz; BEGIN
 PERFORM pg_advisory_xact_lock(hashtext('pathfindr-custom-map'));
 SELECT last_at INTO last_time FROM custom_map_request_limits WHERE key=p_user::text||CASE WHEN p_geocode THEN ':geocode' ELSE ':map' END;
 IF last_time>clock_timestamp()-interval '10 seconds' THEN RETURN false; END IF;
 IF p_geocode THEN SELECT last_at INTO last_time FROM custom_map_request_limits WHERE key='geocode'; IF last_time>clock_timestamp()-interval '1.1 seconds' THEN RETURN false; END IF;
 INSERT INTO custom_map_request_limits VALUES('geocode',clock_timestamp()) ON CONFLICT(key) DO UPDATE SET last_at=EXCLUDED.last_at; END IF;
 INSERT INTO custom_map_request_limits VALUES(p_user::text||CASE WHEN p_geocode THEN ':geocode' ELSE ':map' END,clock_timestamp()) ON CONFLICT(key) DO UPDATE SET last_at=EXCLUDED.last_at; RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.claim_custom_map_request(uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_custom_map_request(uuid,boolean) TO service_role;
COMMIT;
CREATE OR REPLACE FUNCTION public.get_ranked_place_board(p_place text,p_version text,p_date date DEFAULT NULL)
RETURNS TABLE(rank bigint,username text,accuracy integer,elapsed_ms bigint,collectibles integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 WITH best AS (SELECT DISTINCT ON (user_id) user_id,username,accuracy,elapsed_ms,collectibles,completed_at FROM ranked_runs WHERE place_id=p_place AND map_version=p_version AND completed_at IS NOT NULL AND NOT invalidated AND (p_date IS NULL OR daily_date=p_date) ORDER BY user_id,accuracy DESC,elapsed_ms,collectibles DESC,completed_at)
 SELECT dense_rank() OVER(ORDER BY accuracy DESC,elapsed_ms,collectibles DESC),username,accuracy,elapsed_ms,collectibles FROM best ORDER BY accuracy DESC,elapsed_ms,collectibles DESC,completed_at LIMIT 50;
$$;
REVOKE ALL ON FUNCTION public.get_ranked_place_board(text,text,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.get_ranked_place_board(text,text,date) TO service_role;

CREATE TABLE IF NOT EXISTS public.custom_place_cache (key text PRIMARY KEY,result jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.custom_place_cache ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.custom_place_cache FROM anon,authenticated;
GRANT ALL ON public.custom_place_cache TO service_role;
