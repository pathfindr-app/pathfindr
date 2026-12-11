-- Local migration only. Applying this to production requires explicit owner authorization.
-- Supabase remains the metadata/control plane; immutable JSON lives in CDN/object storage.
BEGIN;
CREATE TABLE IF NOT EXISTS public.catalog_places (
 id text PRIMARY KEY,
 legacy_city_id uuid REFERENCES public.cities(id),
 parent_id text REFERENCES public.catalog_places(id) DEFERRABLE INITIALLY DEFERRED,
 kind text NOT NULL CHECK (kind IN ('city','district','neighborhood')),
 name text NOT NULL,
 country_code text NOT NULL,
 region_code text,
 lat double precision NOT NULL CHECK(lat BETWEEN -90 AND 90),
 lng double precision NOT NULL CHECK(lng BETWEEN -180 AND 180),
 population bigint CHECK(population >= 0),
 population_year integer,
 source jsonb NOT NULL,
 metadata jsonb NOT NULL DEFAULT '{}',
 CHECK(parent_id IS NULL OR parent_id<>id)
);
CREATE INDEX IF NOT EXISTS catalog_places_parent ON public.catalog_places(parent_id);
CREATE INDEX IF NOT EXISTS catalog_places_scope ON public.catalog_places(country_code,region_code,population DESC);
CREATE TABLE IF NOT EXISTS public.city_package_versions (
 sha256 text PRIMARY KEY CHECK(sha256 ~ '^[a-f0-9]{64}$'),
 place_id text NOT NULL REFERENCES public.catalog_places(id),
 schema_version integer NOT NULL CHECK(schema_version=1),
 object_path text NOT NULL UNIQUE,
 bytes bigint NOT NULL CHECK(bytes > 0),
 bounds jsonb NOT NULL CHECK(jsonb_typeof(bounds)='array' AND jsonb_array_length(bounds)=4),
 facts jsonb NOT NULL CHECK(jsonb_typeof(facts)='array' AND jsonb_array_length(facts)=10),
 provenance jsonb NOT NULL,
 validation jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(place_id,sha256)
);
CREATE TABLE IF NOT EXISTS public.city_package_reviews (
 package_sha256 text PRIMARY KEY REFERENCES public.city_package_versions(sha256),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','rejected','approved')),
 evidence jsonb NOT NULL DEFAULT '{}',
 reviewer_id uuid REFERENCES auth.users(id),
 reviewed_at timestamptz,
 CHECK(status <> 'approved' OR (reviewer_id IS NOT NULL AND reviewed_at IS NOT NULL AND evidence ?& ARRAY['roads','coastline','names','boundaries','desktopProof','mobileProof','facts']))
);
CREATE TABLE IF NOT EXISTS public.city_package_jobs (
 place_id text PRIMARY KEY REFERENCES public.catalog_places(id),
 priority integer NOT NULL DEFAULT 3,
 state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','fetching','prepared','needs-source','failed','review')),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0),
 lease_until timestamptz,
 last_error text,
 updated_at timestamptz NOT NULL DEFAULT now()
);
-- Keep exact versions append-only; a revision creates a new hash, never changes an old one.
CREATE OR REPLACE FUNCTION public.reject_city_package_mutation() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$ BEGIN RAISE EXCEPTION 'City package versions are immutable'; END; $$;
DROP TRIGGER IF EXISTS city_package_versions_immutable ON public.city_package_versions;
CREATE TRIGGER city_package_versions_immutable BEFORE UPDATE OR DELETE ON public.city_package_versions
FOR EACH ROW EXECUTE FUNCTION public.reject_city_package_mutation();
ALTER TABLE public.catalog_places ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.city_package_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.city_package_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.city_package_jobs ENABLE ROW LEVEL SECURITY;
-- No public policies/grants are introduced by preparation. A publication API can be
-- added after review; browser clients cannot write jobs, approvals, or package data.
REVOKE ALL ON public.catalog_places,public.city_package_versions,public.city_package_reviews,public.city_package_jobs FROM anon,authenticated;
GRANT ALL ON public.catalog_places,public.city_package_versions,public.city_package_reviews,public.city_package_jobs TO service_role;
COMMIT;
