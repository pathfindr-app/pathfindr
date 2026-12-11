-- Island destinations retain their own source identity and complete road network.
BEGIN;
ALTER TABLE public.catalog_places DROP CONSTRAINT IF EXISTS catalog_places_kind_check;
ALTER TABLE public.catalog_places ADD CONSTRAINT catalog_places_kind_check
  CHECK (kind IN ('city', 'district', 'neighborhood', 'island'));
COMMIT;
