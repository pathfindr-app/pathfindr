-- Community Suggestions & Upvote Board for Pathfindr Game (Cities, Route Challenges, Features, Bugs).
-- All reads and writes are mediated by api/suggestions.js via service_role.
BEGIN;

CREATE TABLE IF NOT EXISTS public.community_suggestions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL CHECK (category IN ('city', 'route', 'feature', 'bug')),
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 120),
  details text NOT NULL DEFAULT '' CHECK (char_length(details) <= 600),
  city_name text NOT NULL DEFAULT '' CHECK (char_length(city_name) <= 100),
  author_handle text NOT NULL DEFAULT '' CHECK (char_length(author_handle) <= 60),
  author_contact text NOT NULL DEFAULT '' CHECK (char_length(author_contact) <= 120),
  user_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'planned', 'shipped', 'archived')),
  upvotes integer NOT NULL DEFAULT 1 CHECK (upvotes >= 0),
  voter_hash text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS community_suggestions_board_idx
  ON public.community_suggestions (status, upvotes DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS community_suggestions_rate_idx
  ON public.community_suggestions (voter_hash, created_at DESC);

CREATE TABLE IF NOT EXISTS public.community_suggestion_votes (
  suggestion_id uuid NOT NULL REFERENCES public.community_suggestions(id) ON DELETE CASCADE,
  voter_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (suggestion_id, voter_hash)
);

ALTER TABLE public.community_suggestions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_suggestion_votes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.community_suggestions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.community_suggestion_votes FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.community_suggestions TO service_role;
GRANT ALL ON public.community_suggestion_votes TO service_role;

COMMIT;
