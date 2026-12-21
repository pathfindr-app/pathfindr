-- Full-Funnel Cross-Site Attribution & Drop-Off Views (Owner / service_role only)
-- Covers: Social Platforms (IG, TikTok, YouTube, FB, X, Reddit), Celestial Link Hub (/links, /stars),
--         Map of the Heavens (/ and /heavens/), Celestial Shop (/prints/ and /prints/studio), and Game (/game).

-- 1. Link Hub CTR & CTA Performance by Social Source & Button
CREATE OR REPLACE VIEW public.v_link_hub_performance AS
WITH hub_views AS (
  SELECT
    COALESCE(NULLIF(event_data->>'utm_source', ''), NULLIF(event_data->>'channel', ''), 'direct') AS utm_source,
    COALESCE(event_data->>'utm_medium', 'bio') AS utm_medium,
    COALESCE(event_data->>'utm_campaign', '') AS utm_campaign,
    COUNT(DISTINCT session_id) AS view_sessions,
    COUNT(*) AS total_views
  FROM public.events
  WHERE app_version = 'telemetry-v1'
    AND event_name = 'link_hub_view'
    AND COALESCE(event_data->>'utm_source', '') <> 'qa'
  GROUP BY 1, 2, 3
),
hub_clicks AS (
  SELECT
    COALESCE(NULLIF(event_data->>'utm_source', ''), NULLIF(event_data->>'channel', ''), 'direct') AS utm_source,
    COALESCE(event_data->>'utm_medium', 'bio') AS utm_medium,
    COALESCE(event_data->>'utm_campaign', '') AS utm_campaign,
    COALESCE(NULLIF(event_data->>'link_id', ''), NULLIF(event_data->>'utm_content', ''), 'unknown') AS link_id,
    COUNT(DISTINCT session_id) AS click_sessions,
    COUNT(*) AS total_clicks
  FROM public.events
  WHERE app_version = 'telemetry-v1'
    AND event_name = 'link_hub_click'
    AND COALESCE(event_data->>'utm_source', '') <> 'qa'
  GROUP BY 1, 2, 3, 4
)
SELECT
  COALESCE(c.utm_source, v.utm_source) AS utm_source,
  COALESCE(c.utm_medium, v.utm_medium) AS utm_medium,
  COALESCE(c.utm_campaign, v.utm_campaign) AS utm_campaign,
  COALESCE(c.link_id, '(all views)') AS link_id,
  COALESCE(v.view_sessions, 0) AS view_sessions,
  COALESCE(c.click_sessions, 0) AS click_sessions,
  COALESCE(c.total_clicks, 0) AS total_clicks,
  CASE
    WHEN COALESCE(v.view_sessions, 0) > 0
    THEN ROUND((COALESCE(c.click_sessions, 0)::numeric / v.view_sessions::numeric) * 100, 2)
    ELSE 0
  END AS ctr_pct
FROM hub_views v
FULL OUTER JOIN hub_clicks c
  ON c.utm_source = v.utm_source
 AND c.utm_medium = v.utm_medium
 AND c.utm_campaign = v.utm_campaign
ORDER BY view_sessions DESC, click_sessions DESC;

-- 2. Map of the Heavens Daily Drop-Off Funnel (HST)
CREATE OR REPLACE VIEW public.v_heavens_funnel_daily AS
WITH steps AS (
  SELECT
    date_trunc('day', reached_at AT TIME ZONE 'Pacific/Honolulu')::date AS day_hst,
    session_id,
    step
  FROM public.funnels
  WHERE step IN (
    'heavens_landed',
    'heavens_entered_sky',
    'heavens_birth_sky_opened',
    'heavens_theme_changed',
    'heavens_shop_clicked',
    'heavens_signin_started',
    'heavens_checkout_started',
    'purchased'
  )
  GROUP BY 1, 2, 3
)
SELECT
  day_hst,
  COUNT(DISTINCT session_id) FILTER (WHERE step = 'heavens_landed') AS landed,
  COUNT(DISTINCT session_id) FILTER (WHERE step = 'heavens_entered_sky') AS entered_sky,
  COUNT(DISTINCT session_id) FILTER (WHERE step = 'heavens_birth_sky_opened') AS birth_sky_opened,
  COUNT(DISTINCT session_id) FILTER (WHERE step = 'heavens_theme_changed') AS theme_changed,
  COUNT(DISTINCT session_id) FILTER (WHERE step = 'heavens_shop_clicked') AS shop_clicked,
  COUNT(DISTINCT session_id) FILTER (WHERE step = 'heavens_signin_started') AS signin_started,
  COUNT(DISTINCT session_id) FILTER (WHERE step = 'heavens_checkout_started') AS checkout_started,
  COUNT(DISTINCT session_id) FILTER (WHERE step = 'purchased') AS purchased,
  CASE
    WHEN COUNT(DISTINCT session_id) FILTER (WHERE step = 'heavens_landed') > 0
    THEN ROUND(
      COUNT(DISTINCT session_id) FILTER (WHERE step = 'heavens_entered_sky')::numeric /
      COUNT(DISTINCT session_id) FILTER (WHERE step = 'heavens_landed')::numeric * 100, 1
    )
    ELSE 0
  END AS enter_sky_pct,
  CASE
    WHEN COUNT(DISTINCT session_id) FILTER (WHERE step = 'heavens_landed') > 0
    THEN ROUND(
      COUNT(DISTINCT session_id) FILTER (WHERE step = 'heavens_shop_clicked')::numeric /
      COUNT(DISTINCT session_id) FILTER (WHERE step = 'heavens_landed')::numeric * 100, 1
    )
    ELSE 0
  END AS shop_ctr_pct
FROM steps
GROUP BY day_hst
ORDER BY day_hst DESC;

-- 3. Social Platform & Campaign Master Funnel Summary
CREATE OR REPLACE VIEW public.v_social_attribution_summary AS
WITH s AS (
  SELECT
    id AS session_id,
    COALESCE(NULLIF(device_info->>'utm_source', ''), 'direct') AS utm_source,
    COALESCE(NULLIF(device_info->>'utm_medium', ''), '') AS utm_medium,
    COALESCE(NULLIF(device_info->>'utm_campaign', ''), '') AS utm_campaign,
    COALESCE(NULLIF(device_info->>'utm_content', ''), '') AS utm_content,
    COALESCE(NULLIF(device_info->>'channel', ''), 'direct') AS channel,
    COALESCE(NULLIF(device_info->>'device_type', ''), 'unknown') AS device_type
  FROM public.analytics_sessions
  WHERE app_version = 'telemetry-v1'
    AND id NOT LIKE 's_deploy_qa%'
    AND COALESCE(device_info->>'utm_source', '') <> 'qa'
    AND COALESCE(device_info->>'utm_campaign', '') <> 'live_verify'
),
f AS (
  SELECT session_id, array_agg(DISTINCT step) AS steps
  FROM public.funnels
  GROUP BY session_id
)
SELECT
  s.utm_source,
  s.channel,
  s.utm_medium,
  s.utm_campaign,
  s.utm_content,
  COUNT(*) AS sessions,
  COUNT(*) FILTER (WHERE 'link_hub_viewed' = ANY(f.steps)) AS hub_views,
  COUNT(*) FILTER (WHERE 'link_hub_clicked' = ANY(f.steps)) AS hub_clicks,
  COUNT(*) FILTER (WHERE 'heavens_landed' = ANY(f.steps)) AS heavens_landed,
  COUNT(*) FILTER (WHERE 'heavens_entered_sky' = ANY(f.steps)) AS heavens_entered_sky,
  COUNT(*) FILTER (WHERE 'heavens_birth_sky_opened' = ANY(f.steps)) AS heavens_birth_sky,
  COUNT(*) FILTER (WHERE 'heavens_theme_changed' = ANY(f.steps)) AS heavens_theme_changed,
  COUNT(*) FILTER (WHERE 'heavens_shop_clicked' = ANY(f.steps)) AS heavens_shop_clicked,
  COUNT(*) FILTER (WHERE 'heavens_signin_started' = ANY(f.steps)) AS heavens_signin_started,
  COUNT(*) FILTER (WHERE 'heavens_checkout_started' = ANY(f.steps)) AS heavens_checkout_started,
  COUNT(*) FILTER (WHERE 'viewed_product' = ANY(f.steps)) AS shop_viewed,
  COUNT(*) FILTER (WHERE 'configured_product' = ANY(f.steps)) AS shop_configured,
  COUNT(*) FILTER (WHERE 'started_checkout' = ANY(f.steps) OR 'initiated_checkout' = ANY(f.steps)) AS shop_checkout,
  COUNT(*) FILTER (WHERE 'purchased' = ANY(f.steps)) AS purchased,
  CASE
    WHEN COUNT(*) > 0
    THEN ROUND((COUNT(*) FILTER (WHERE 'purchased' = ANY(f.steps))::numeric / COUNT(*)::numeric) * 100, 2)
    ELSE 0
  END AS purchase_rate_pct
FROM s
LEFT JOIN f ON f.session_id = s.session_id
GROUP BY 1, 2, 3, 4, 5
ORDER BY sessions DESC;

-- 4. Master Cross-Site Funnel Breakdown by utm_source (Rollup)
CREATE OR REPLACE VIEW public.v_master_funnel_by_source AS
SELECT
  utm_source,
  channel,
  SUM(sessions) AS sessions,
  SUM(hub_views) AS hub_views,
  SUM(hub_clicks) AS hub_clicks,
  CASE WHEN SUM(hub_views) > 0 THEN ROUND(SUM(hub_clicks)::numeric / SUM(hub_views)::numeric * 100, 1) ELSE 0 END AS hub_ctr_pct,
  SUM(heavens_landed) AS heavens_landed,
  SUM(heavens_entered_sky) AS heavens_entered_sky,
  CASE WHEN SUM(heavens_landed) > 0 THEN ROUND(SUM(heavens_entered_sky)::numeric / SUM(heavens_landed)::numeric * 100, 1) ELSE 0 END AS enter_sky_pct,
  SUM(heavens_shop_clicked) AS heavens_shop_clicked,
  SUM(shop_viewed) AS shop_viewed,
  SUM(shop_configured) AS shop_configured,
  SUM(shop_checkout) AS shop_checkout,
  SUM(purchased) AS purchased,
  CASE WHEN SUM(sessions) > 0 THEN ROUND(SUM(purchased)::numeric / SUM(sessions)::numeric * 100, 2) ELSE 0 END AS overall_cvr_pct
FROM public.v_social_attribution_summary
GROUP BY 1, 2
ORDER BY sessions DESC;
