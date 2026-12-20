-- Site Telemetry Hardening, Indexes, and CRO Funnel Views
-- Works with existing public.events, public.analytics_sessions, and public.funnels tables.

-- 1. Lock down read policies so anonymous browser tokens cannot query all site telemetry.
DROP POLICY IF EXISTS "Service role can read all events" ON public.events;
CREATE POLICY "Service role can read all events" ON public.events
  FOR SELECT TO service_role USING (true);

DROP POLICY IF EXISTS "Service role can read funnels" ON public.funnels;
CREATE POLICY "Service role can read funnels" ON public.funnels
  FOR SELECT TO service_role USING (true);

DROP POLICY IF EXISTS "Service role can read analytics sessions" ON public.analytics_sessions;
CREATE POLICY "Service role can read analytics sessions" ON public.analytics_sessions
  FOR SELECT TO service_role USING (true);

-- 2. Performance indexes for fast funnel, channel, edition, and friction queries.
CREATE INDEX IF NOT EXISTS idx_events_telemetry_channel
  ON public.events ((event_data->>'channel'), created_at DESC)
  WHERE app_version = 'telemetry-v1';

CREATE INDEX IF NOT EXISTS idx_events_telemetry_edition
  ON public.events ((event_data->>'edition'), created_at DESC)
  WHERE app_version = 'telemetry-v1' AND event_data ? 'edition';

CREATE INDEX IF NOT EXISTS idx_events_telemetry_page_type
  ON public.events ((event_data->>'page_type'), created_at DESC)
  WHERE app_version = 'telemetry-v1';

CREATE INDEX IF NOT EXISTS idx_funnels_step_reached
  ON public.funnels (step, reached_at DESC);

-- 3. Daily Conversion Funnel View
CREATE OR REPLACE VIEW public.v_print_funnel_daily AS
WITH session_steps AS (
  SELECT
    date_trunc('day', reached_at AT TIME ZONE 'Pacific/Honolulu')::date AS day_hst,
    session_id,
    step
  FROM public.funnels
  WHERE step IN (
    'site_landed', 'site_engaged', 'viewed_product', 'interacted_product',
    'configured_product', 'viewed_quote', 'started_checkout',
    'redirected_stripe', 'checkout_cancelled', 'purchased'
  )
  GROUP BY 1, 2, 3
)
SELECT
  day_hst,
  COUNT(DISTINCT session_id) FILTER (WHERE step = 'site_landed') AS landed,
  COUNT(DISTINCT session_id) FILTER (WHERE step = 'site_engaged') AS engaged,
  COUNT(DISTINCT session_id) FILTER (WHERE step = 'viewed_product') AS viewed_product,
  COUNT(DISTINCT session_id) FILTER (WHERE step = 'interacted_product') AS interacted_product,
  COUNT(DISTINCT session_id) FILTER (WHERE step = 'configured_product') AS configured_product,
  COUNT(DISTINCT session_id) FILTER (WHERE step = 'viewed_quote') AS viewed_quote,
  COUNT(DISTINCT session_id) FILTER (WHERE step = 'started_checkout') AS started_checkout,
  COUNT(DISTINCT session_id) FILTER (WHERE step = 'redirected_stripe') AS redirected_stripe,
  COUNT(DISTINCT session_id) FILTER (WHERE step = 'checkout_cancelled') AS checkout_cancelled,
  COUNT(DISTINCT session_id) FILTER (WHERE step = 'purchased') AS purchased
FROM session_steps
GROUP BY day_hst
ORDER BY day_hst DESC;

-- 4. Funnel Breakdown by Channel, Campaign, Device, and In-App Browser
CREATE OR REPLACE VIEW public.v_print_funnel_by_channel AS
WITH s AS (
  SELECT
    id AS session_id,
    COALESCE(device_info->>'channel', 'unknown') AS channel,
    COALESCE(device_info->>'utm_campaign', '') AS utm_campaign,
    COALESCE(device_info->>'utm_content', '') AS utm_content,
    COALESCE(device_info->>'device_type', 'unknown') AS device_type,
    COALESCE(device_info->>'in_app_browser', 'standard_browser') AS browser_env,
    started_at
  FROM public.analytics_sessions
  WHERE app_version = 'telemetry-v1'
),
f AS (
  SELECT session_id, array_agg(DISTINCT step) AS steps
  FROM public.funnels
  GROUP BY session_id
)
SELECT
  s.channel,
  s.utm_campaign,
  s.utm_content,
  s.device_type,
  s.browser_env,
  COUNT(*) AS sessions,
  COUNT(*) FILTER (WHERE 'site_engaged' = ANY(f.steps)) AS engaged,
  COUNT(*) FILTER (WHERE 'viewed_product' = ANY(f.steps)) AS viewed_product,
  COUNT(*) FILTER (WHERE 'interacted_product' = ANY(f.steps)) AS interacted_product,
  COUNT(*) FILTER (WHERE 'configured_product' = ANY(f.steps)) AS configured_product,
  COUNT(*) FILTER (WHERE 'started_checkout' = ANY(f.steps)) AS started_checkout,
  COUNT(*) FILTER (WHERE 'redirected_stripe' = ANY(f.steps)) AS redirected_stripe,
  COUNT(*) FILTER (WHERE 'purchased' = ANY(f.steps)) AS purchased
FROM s
LEFT JOIN f ON f.session_id = s.session_id
GROUP BY 1, 2, 3, 4, 5
ORDER BY sessions DESC;

-- 5. Studio Edition Performance View
CREATE OR REPLACE VIEW public.v_studio_edition_performance AS
SELECT
  event_data->>'edition' AS edition,
  COUNT(DISTINCT session_id) FILTER (WHERE event_name IN ('studio_view', 'studio_edition_switch')) AS viewer_sessions,
  COUNT(DISTINCT session_id) FILTER (WHERE event_name IN ('studio_gallery_step', 'studio_lightbox_open', 'studio_preview_mode')) AS gallery_sessions,
  COUNT(DISTINCT session_id) FILTER (WHERE event_name = 'studio_config_change') AS config_sessions,
  COUNT(DISTINCT session_id) FILTER (WHERE event_name = 'studio_quote_loaded') AS quote_sessions,
  COUNT(DISTINCT session_id) FILTER (WHERE event_name = 'studio_checkout_click') AS checkout_clicks,
  COUNT(DISTINCT session_id) FILTER (WHERE event_name = 'checkout_session_created') AS stripe_sessions,
  COUNT(DISTINCT session_id) FILTER (WHERE event_name = 'purchase_completed') AS purchases
FROM public.events
WHERE app_version = 'telemetry-v1'
  AND event_data ? 'edition'
GROUP BY 1
ORDER BY viewer_sessions DESC;

-- 6. UX Friction & Error Signals View
CREATE OR REPLACE VIEW public.v_ux_friction_signals AS
SELECT
  event_name,
  event_data->>'page_type' AS page_type,
  COALESCE(event_data->>'section', event_data->>'edition', '') AS context,
  COALESCE(event_data->>'label', event_data->>'error', event_data->>'message', event_data->>'reason', '') AS detail,
  COUNT(*) AS occurrences,
  COUNT(DISTINCT session_id) AS affected_sessions,
  MAX(created_at) AS last_seen
FROM public.events
WHERE app_version = 'telemetry-v1'
  AND event_name IN (
    'rage_click', 'dead_click', 'js_error', 'unhandled_rejection',
    'image_error', 'studio_quote_error', 'studio_checkout_error',
    'studio_coupon_rejected', 'builder_quote_error', 'builder_checkout_error',
    'checkout_cancelled'
  )
GROUP BY 1, 2, 3, 4
ORDER BY occurrences DESC;
