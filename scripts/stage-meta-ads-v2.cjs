#!/usr/bin/env node
'use strict';

/**
 * Stages upgraded Pathfindr Maui Meta Ads (v2) as PAUSED drafts in act_4559503117619899.
 * - Creates/populates Custom Audience from prints/launch/meta-custom-audience-maui-guests.csv (SHA-256 hashed)
 * - Creates Website Visitors (30d) Custom Audience from Pixel 2536987270098224
 * - Uploads all 13 canonical v2 creatives from output/meta-ads-v2/creatives/
 * - Populates Campaign 1 (existing 120251610414280718):
 *     - Ad Set 1A (existing 120251610414690718): Cold US West + HI ($10/day, PAUSED)
 *     - Ad Set 1B (new): Warm 495 Past Guests + Site Visitors ($5/day, PAUSED, with MAHALO20 auto-apply)
 * - Stages Campaign 2 (new): Pathfindr | Maui Geology Studio | Dec 2026 ($7/day, PAUSED)
 *
 * Everything is created PAUSED (zero spend). Flip to ACTIVE only after explicit owner approval.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const API = 'https://graph.facebook.com/v21.0';
const PIXEL_ID = '2536987270098224';
const CAMPAIGN1_ID = '120251610414280718';
const CAMPAIGN1_COLD_ADSET_ID = '120251610414690718';

const ROOT = path.resolve(__dirname, '..');
const CREATIVES_DIR = path.join(ROOT, 'output/meta-ads-v2/creatives');
const AUDIENCE_CSV = path.join(ROOT, 'prints/launch/meta-custom-audience-maui-guests.csv');

const US_WEST_HI_REGIONS = [
  { key: '3844', name: 'Alaska', country: 'US' },
  { key: '3845', name: 'Arizona', country: 'US' },
  { key: '3847', name: 'California', country: 'US' },
  { key: '3848', name: 'Colorado', country: 'US' },
  { key: '3854', name: 'Hawaii', country: 'US' },
  { key: '3871', name: 'Nevada', country: 'US' },
  { key: '3880', name: 'Oregon', country: 'US' },
  { key: '3890', name: 'Washington', country: 'US' },
];

function sha256(val) {
  const clean = String(val || '').trim().toLowerCase();
  if (!clean) return '';
  return crypto.createHash('sha256').update(clean).digest('hex');
}

async function metaGet(endpoint, token) {
  const sep = endpoint.includes('?') ? '&' : '?';
  const res = await fetch(`${API}/${endpoint}${sep}access_token=${encodeURIComponent(token)}`);
  const json = await res.json();
  if (!res.ok || json.error) {
    throw new Error(`Meta GET ${endpoint} failed (${res.status}): ${JSON.stringify(json.error || json)}`);
  }
  return json;
}

async function metaPost(endpoint, token, bodyObj) {
  const form = new URLSearchParams();
  form.set('access_token', token);
  for (const [k, v] of Object.entries(bodyObj)) {
    if (v === undefined || v === null) continue;
    form.set(k, typeof v === 'string' ? v : JSON.stringify(v));
  }
  const res = await fetch(`${API}/${endpoint}`, { method: 'POST', body: form });
  const json = await res.json();
  if (!res.ok || json.error) {
    throw new Error(`Meta POST ${endpoint} failed (${res.status}): ${JSON.stringify(json.error || json)}`);
  }
  return json;
}

async function uploadImage(acct, token, filePath) {
  const buf = fs.readFileSync(filePath);
  const form = new FormData();
  form.append('access_token', token);
  form.append('filename', new Blob([buf], { type: 'image/jpeg' }), path.basename(filePath));
  const res = await fetch(`${API}/${acct}/adimages`, { method: 'POST', body: form });
  const json = await res.json();
  if (!res.ok || json.error) {
    throw new Error(`Image upload ${path.basename(filePath)} failed: ${JSON.stringify(json.error || json)}`);
  }
  const first = Object.values(json.images || {})[0];
  if (!first || !first.hash) throw new Error(`No image hash returned for ${path.basename(filePath)}`);
  return first.hash;
}

function parseAudienceCsv(csvPath) {
  const lines = fs.readFileSync(csvPath, 'utf8').split(/\r?\n/).slice(1).filter(Boolean);
  const rows = [];
  for (const line of lines) {
    const cols = line.match(/(".*?"|[^,]*)(?=,|$)/g) || [];
    const clean = cols.map((c) => c.replace(/^"|"$/g, '').trim());
    const [email, fn, ln, country] = clean;
    if (!email || !email.includes('@')) continue;
    rows.push([
      sha256(email),
      sha256(fn),
      sha256(ln),
      sha256(country || 'us'),
    ]);
  }
  return rows;
}

async function ensureCustomerAudience(acct, token) {
  const name = 'Maui Photo Guests | 495 | Dec 2026';
  const existing = await metaGet(`${acct}/customaudiences?fields=id,name,subtype&limit=50`, token);
  let aud = (existing.data || []).find((a) => a.name === name);
  let created = false;
  if (!aud) {
    try {
      const res = await metaPost(`${acct}/customaudiences`, token, {
        name,
        subtype: 'CUSTOM',
        description: '495 past Maui underwater photography guests (UWPhoto 2026 + Aqua Adventure)',
        customer_file_source: 'USER_PROVIDED_ONLY',
      });
      aud = { id: res.id, name };
      created = true;
    } catch (err) {
      return {
        id: null,
        name,
        needsTos: err.message.includes('1870090'),
        tosUrl: `https://business.facebook.com/ads/manage/customaudiences/tos/?act=${acct.replace(/^act_/, '')}`,
        error: err.message,
      };
    }
  }

  const data = parseAudienceCsv(AUDIENCE_CSV);
  const uploadRes = await metaPost(`${aud.id}/users`, token, {
    payload: {
      schema: ['EMAIL', 'FN', 'LN', 'COUNTRY'],
      data,
    },
  });
  return { id: aud.id, name, created, uploadedRows: data.length, numReceived: uploadRes.num_received };
}

async function ensureWebsiteAudience(acct, token) {
  const name = 'Pathfindr Site Visitors | 30d';
  const existing = await metaGet(`${acct}/customaudiences?fields=id,name,subtype&limit=50`, token);
  const found = (existing.data || []).find((a) => a.name === name);
  if (found) return { id: found.id, name, created: false };

  try {
    const res = await metaPost(`${acct}/customaudiences`, token, {
      name,
      subtype: 'WEBSITE',
      retention_days: 30,
      rule: {
        inclusions: {
          operator: 'or',
          rules: [
            {
              event_sources: [{ id: PIXEL_ID, type: 'pixel' }],
              retention_seconds: 30 * 86400,
              filter: {
                operator: 'and',
                filters: [{ field: 'url', operator: 'i_contains', value: 'pathfindr.world/prints' }],
              },
            },
          ],
        },
      },
      prefill: true,
    });
    return { id: res.id, name, created: true };
  } catch (err) {
    return { id: null, name, error: err.message };
  }
}

async function ensureAd(acct, token, adsetId, existingAds, spec) {
  const hit = existingAds.find((a) => a.name === spec.adName);
  if (hit) return { id: hit.id, name: hit.name, status: hit.status, existed: true };
  const creative = await metaPost(`${acct}/adcreatives`, token, {
    name: spec.creativeName,
    object_story_spec: spec.object_story_spec,
  });
  const ad = await metaPost(`${acct}/ads`, token, {
    name: spec.adName,
    adset_id: adsetId,
    creative: { creative_id: creative.id },
    status: 'PAUSED',
  });
  return { id: ad.id, creativeId: creative.id, name: spec.adName, status: 'PAUSED', existed: false };
}

function buildMemoriesAds(pageId, hashes, { warm }) {
  const codeParam = warm ? '&code=MAHALO20' : '';
  const suffix = warm ? ' | Warm MAHALO20' : '';
  const utmCamp = warm ? 'maui_memories_v2_warm' : 'maui_memories_v2';

  const carouselMessage = warm
    ? 'A custom Maui map from your trip — framed in time for Christmas. Build a Personal Atlas with your pinned beaches, stories & family name, or choose the clean Standalone Island Map. 9 colorways, framed or unframed. Use code MAHALO20 for 20% off (auto-applied at link). Order framed by Dec 10 or unframed by Dec 14 for US Christmas delivery.'
    : 'Two ways to frame Maui for Christmas: build a Personal Atlas with your pinned beaches, stories & family name, or choose the clean Standalone Island Map with pure topography and ocean depth. 9 colorways, framed or unframed. Locally made in Hawaiʻi — order framed by Dec 10 or unframed by Dec 14 for US Christmas delivery.';

  const heroMessage = warm
    ? 'Turn your Maui trip into something worth framing. Mark the beaches, snorkel spots & dinners you still talk about, preview your finished print live, and save 20% with code MAHALO20 (auto-applied). Order framed by Dec 10 or unframed by Dec 14 for US Christmas delivery.'
    : 'Give a Maui map built from the exact places they still talk about. Choose Personal Atlas (with your pinned spots & stories) or the clean Standalone Island Map in 9 colorways. Locally made in Hawaiʻi — order framed by Dec 10 or unframed by Dec 14 for US Christmas delivery.';

  const u = (pathQ, content) =>
    `https://www.pathfindr.world${pathQ}&utm_source=meta&utm_medium=paid_social&utm_campaign=${utmCamp}&utm_content=${content}${codeParam}`;

  return [
    {
      adName: `V2 | Maui Custom Memories 6-Card Carousel${suffix}`,
      creativeName: `Maui Memories V2 | 6-Card Carousel${suffix}`,
      object_story_spec: {
        page_id: pageId,
        link_data: {
          message: carouselMessage,
          link: u('/prints/builder?island=maui&product=atlas&theme=moss&size=18x24&format=framed&frame=natural', '01-closeup-moss-atlas'),
          call_to_action: { type: 'SHOP_NOW' },
          child_attachments: [
            {
              link: u('/prints/builder?island=maui&product=atlas&theme=moss&size=18x24&format=framed&frame=natural', '01-closeup-moss-atlas'),
              image_hash: hashes['mem-01-closeup-moss-atlas.jpg'],
              name: 'Option 1 · Personal Atlas (Moss)',
              description: warm ? '20% off with MAHALO20 · Framed or unframed' : 'Your pinned Maui spots & custom stories below the map',
              call_to_action: { type: 'SHOP_NOW' },
            },
            {
              link: u('/prints/builder?island=maui&product=atlas&theme=pacific&size=18x24&format=framed&frame=natural', '02-room-scale-pacific'),
              image_hash: hashes['mem-02-room-scale-pacific.jpg'],
              name: 'True 18×24 Scale · Pacific',
              description: 'Calibrated 18×24 size above an 84" living room sofa',
              call_to_action: { type: 'SHOP_NOW' },
            },
            {
              link: u('/prints/builder?island=maui&product=atlas&theme=moss&size=18x24&format=framed&frame=natural', '03-detail-memories-macro'),
              image_hash: hashes['mem-03-detail-memories-macro.jpg'],
              name: 'Up Close · Pins & Custom Stories',
              description: 'Add up to 10 favorite places, notes & family name',
              call_to_action: { type: 'SHOP_NOW' },
            },
            {
              link: u('/prints/builder?island=maui&product=map&theme=rosewood&size=18x24&format=framed&frame=natural', '04-closeup-rosewood-standalone'),
              image_hash: hashes['mem-04-closeup-rosewood-standalone.jpg'],
              name: 'Option 2 · Standalone Map (Rosewood)',
              description: 'Just the island · pure topography & ocean depth',
              call_to_action: { type: 'SHOP_NOW' },
            },
            {
              link: u('/prints/builder?island=maui&product=atlas&theme=orange-sunshine&size=18x24&format=framed&frame=brown', '05-closeup-orange-atlas'),
              image_hash: hashes['mem-05-closeup-orange-atlas.jpg'],
              name: 'Personal Atlas · Orange Sunshine',
              description: 'Warm sunset palette in Walnut wood frame',
              call_to_action: { type: 'SHOP_NOW' },
            },
            {
              link: u('/prints/builder?island=maui&product=map&theme=clay&size=18x24&format=framed&frame=black', '06-closeup-terracotta-standalone'),
              image_hash: hashes['mem-06-closeup-terracotta-standalone.jpg'],
              name: 'Standalone Map · Terracotta',
              description: 'Clean island-only edition in Matte Black frame',
              call_to_action: { type: 'SHOP_NOW' },
            },
          ],
          multi_share_end_card: false,
          multi_share_optimized: false,
        },
      },
    },
    {
      adName: `V2 | Maui Personal Atlas Moss 4:5 Hero${suffix}`,
      creativeName: `Maui Memories V2 | Moss 4:5 Vertical Hero${suffix}`,
      object_story_spec: {
        page_id: pageId,
        link_data: {
          message: heroMessage,
          link: u('/prints/builder?island=maui&product=atlas&theme=moss&size=18x24&format=framed&frame=natural', 'hero-4x5-moss-closeup'),
          image_hash: hashes['hero-4x5-moss-closeup.jpg'],
          name: warm ? 'Your Maui, mapped · 20% off (MAHALO20)' : 'Your Maui, mapped with your memories',
          description: 'Personal Atlas or Standalone Map · 9 colorways · Ships from US',
          call_to_action: { type: 'SHOP_NOW' },
        },
      },
    },
  ];
}

function buildGeologyAds(pageId, hashes) {
  const u = (edition, content) =>
    `https://www.pathfindr.world/prints/studio?edition=${edition}&utm_source=meta&utm_medium=paid_social&utm_campaign=maui_geology_studio&utm_content=${content}`;

  const msg =
    'Maui’s volcanic terrain, sculpted from original USGS geological surveys and lidar relief. Printed at true 300 DPI — available framed (20×28) or as a gallery statement print up to 36×42. Order framed by Dec 10 or unframed by Dec 14 for US Christmas delivery.';

  return [
    {
      adName: 'V2 | Maui Geology 5-Card Carousel',
      creativeName: 'Maui Geology V2 | 5-Card Carousel',
      object_story_spec: {
        page_id: pageId,
        link_data: {
          message: msg,
          link: u('haleakala-geology', '01-closeup-haleakala'),
          call_to_action: { type: 'SHOP_NOW' },
          child_attachments: [
            {
              link: u('haleakala-geology', '01-closeup-haleakala'),
              image_hash: hashes['geo-01-closeup-haleakala.jpg'],
              name: 'Haleakalā Crater · 1978 USGS Relief',
              description: '24×28 & 36×42 archival print · 300 DPI',
              call_to_action: { type: 'SHOP_NOW' },
            },
            {
              link: u('west-maui-geology', '02-room-pair-scale'),
              image_hash: hashes['geo-02-room-pair-scale.jpg'],
              name: 'True 20×28 Scale · West & South Maui',
              description: 'Calibrated 20×28 pair above an 84" living room sofa',
              call_to_action: { type: 'SHOP_NOW' },
            },
            {
              link: u('west-maui-geology', '03-detail-west-maui-macro'),
              image_hash: hashes['geo-03-detail-west-maui-macro.jpg'],
              name: 'Up Close · 2.4× Sculpted Lidar Relief',
              description: 'Every canyon, lava flow & coastline printed at 300 DPI',
              call_to_action: { type: 'SHOP_NOW' },
            },
            {
              link: u('west-maui-geology', '04-closeup-west-maui'),
              image_hash: hashes['geo-04-closeup-west-maui.jpg'],
              name: 'West Maui · Kapalua to Lāhainā',
              description: '20×28 framed in Walnut or unframed cotton rag',
              call_to_action: { type: 'SHOP_NOW' },
            },
            {
              link: u('south-maui-geology', '05-closeup-south-maui'),
              image_hash: hashes['geo-05-closeup-south-maui.jpg'],
              name: 'South Maui · Kīhei to Mākena',
              description: '20×28 framed in Natural Oak or archival print',
              call_to_action: { type: 'SHOP_NOW' },
            },
          ],
          multi_share_end_card: false,
          multi_share_optimized: false,
        },
      },
    },
    {
      adName: 'V2 | West Maui Geology 4:5 Hero',
      creativeName: 'Maui Geology V2 | West Maui 4:5 Hero',
      object_story_spec: {
        page_id: pageId,
        link_data: {
          message: msg,
          link: u('west-maui-geology', 'hero-4x5-west-maui-closeup'),
          image_hash: hashes['hero-4x5-west-maui-closeup.jpg'],
          name: 'West Maui · Kapalua to Lāhainā',
          description: '20×28 framed or cotton rag · 300 DPI USGS relief',
          call_to_action: { type: 'SHOP_NOW' },
        },
      },
    },
  ];
}

(async () => {
  const meta = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.config/pathfindr/meta.json'), 'utf8'));
  const token = meta.access_token;
  const acct = 'act_' + String(meta.ad_account_id).replace(/^act_/, '');
  const pageId = String(meta.page_id);

  // 1. Custom Audiences
  const guestAud = await ensureCustomerAudience(acct, token);
  const webAud = await ensureWebsiteAudience(acct, token);

  // 2. Reuse already-uploaded image hashes (upload only if missing)
  const existingImgs = (await metaGet(`${acct}/adimages?fields=name,hash&limit=50`, token)).data || [];
  const imgByName = new Map(existingImgs.map((i) => [i.name, i.hash]));
  const files = [
    'mem-01-closeup-moss-atlas.jpg',
    'mem-02-room-scale-pacific.jpg',
    'mem-03-detail-memories-macro.jpg',
    'mem-04-closeup-rosewood-standalone.jpg',
    'mem-05-closeup-orange-atlas.jpg',
    'mem-06-closeup-terracotta-standalone.jpg',
    'hero-4x5-moss-closeup.jpg',
    'geo-01-closeup-haleakala.jpg',
    'geo-02-room-pair-scale.jpg',
    'geo-03-detail-west-maui-macro.jpg',
    'geo-04-closeup-west-maui.jpg',
    'geo-05-closeup-south-maui.jpg',
    'hero-4x5-west-maui-closeup.jpg',
  ];
  const hashes = {};
  for (const f of files) {
    hashes[f] = imgByName.get(f) || (await uploadImage(acct, token, path.join(CREATIVES_DIR, f)));
  }

  // 3. Campaign 1 — Ad Set 1A (existing Cold US West + HI, $10/day, PAUSED)
  const existingColdAds = (await metaGet(`${CAMPAIGN1_COLD_ADSET_ID}/ads?fields=id,name,status`, token)).data || [];
  const coldAds = [];
  for (const spec of buildMemoriesAds(pageId, hashes, { warm: false })) {
    coldAds.push(await ensureAd(acct, token, CAMPAIGN1_COLD_ADSET_ID, existingColdAds, spec));
  }

  // 4. Campaign 1 — Ad Set 1B (Warm Retargeting: 495 Past Photo Guests + 30d Site Visitors, $5/day, PAUSED)
  const c1Adsets = (await metaGet(`${CAMPAIGN1_ID}/adsets?fields=id,name,status`, token)).data || [];
  const warmAdsetName = 'Maui Gifts | Warm Guests (495) + Site Visitors | MAHALO20';
  let warmAdset = c1Adsets.find((a) => a.name === warmAdsetName);
  const customAudiences = [];
  if (guestAud.id) customAudiences.push({ id: guestAud.id });
  if (webAud.id) customAudiences.push({ id: webAud.id });

  let warmAds = [];
  if (!warmAdset && customAudiences.length > 0) {
    const created = await metaPost(`${acct}/adsets`, token, {
      name: warmAdsetName,
      campaign_id: CAMPAIGN1_ID,
      daily_budget: '500', // $5.00/day
      billing_event: 'IMPRESSIONS',
      optimization_goal: 'OFFSITE_CONVERSIONS',
      bid_strategy: 'LOWEST_COST_WITHOUT_CAP',
      promoted_object: {
        pixel_id: PIXEL_ID,
        custom_event_type: 'PURCHASE',
      },
      targeting: {
        custom_audiences: customAudiences,
        geo_locations: { countries: ['US'] },
        age_min: 18,
        age_max: 65,
        publisher_platforms: ['facebook', 'instagram'],
        facebook_positions: ['feed'],
        instagram_positions: ['stream'],
        targeting_automation: { advantage_audience: 0 },
      },
      status: 'PAUSED',
    });
    warmAdset = { id: created.id, name: warmAdsetName, status: 'PAUSED', created: true };
  }
  if (warmAdset) {
    const existingWarmAds = (await metaGet(`${warmAdset.id}/ads?fields=id,name,status`, token)).data || [];
    for (const spec of buildMemoriesAds(pageId, hashes, { warm: true })) {
      warmAds.push(await ensureAd(acct, token, warmAdset.id, existingWarmAds, spec));
    }
  }

  // 5. Campaign 2 — Maui Geology Studio Editions ($7/day, PAUSED)
  const allCampaigns = (await metaGet(`${acct}/campaigns?fields=id,name,status&limit=50`, token)).data || [];
  const c2Name = 'Pathfindr | Maui Geology Studio | Dec 2026';
  let c2 = allCampaigns.find((c) => c.name === c2Name);
  if (!c2) {
    const created = await metaPost(`${acct}/campaigns`, token, {
      name: c2Name,
      objective: 'OUTCOME_SALES',
      status: 'PAUSED',
      special_ad_categories: [],
      is_adset_budget_sharing_enabled: false,
    });
    c2 = { id: created.id, name: c2Name, status: 'PAUSED', created: true };
  }
  const c2Adsets = (await metaGet(`${c2.id}/adsets?fields=id,name,status`, token)).data || [];
  const geoAdsetName = 'Maui Geology | US West + HI | 25+';
  let geoAdset = c2Adsets.find((a) => a.name === geoAdsetName);
  if (!geoAdset) {
    const created = await metaPost(`${acct}/adsets`, token, {
      name: geoAdsetName,
      campaign_id: c2.id,
      daily_budget: '700', // $7.00/day
      billing_event: 'IMPRESSIONS',
      optimization_goal: 'OFFSITE_CONVERSIONS',
      bid_strategy: 'LOWEST_COST_WITHOUT_CAP',
      promoted_object: {
        pixel_id: PIXEL_ID,
        custom_event_type: 'PURCHASE',
      },
      targeting: {
        age_min: 25,
        age_max: 65,
        flexible_spec: [
          {
            interests: [
              { id: '6003315529591', name: 'Hawaiian Islands' },
              { id: '6003469138687', name: 'Hawaii' },
            ],
          },
        ],
        geo_locations: {
          regions: US_WEST_HI_REGIONS,
          location_types: ['frequently_in', 'home', 'recent'],
        },
        publisher_platforms: ['facebook', 'instagram'],
        facebook_positions: ['feed'],
        instagram_positions: ['stream'],
        targeting_automation: { advantage_audience: 1, individual_setting: { geo: 0 } },
      },
      status: 'PAUSED',
    });
    geoAdset = { id: created.id, name: geoAdsetName, status: 'PAUSED', created: true };
  }
  const existingGeoAds = (await metaGet(`${geoAdset.id}/ads?fields=id,name,status`, token)).data || [];
  const geoAds = [];
  for (const spec of buildGeologyAds(pageId, hashes)) {
    geoAds.push(await ensureAd(acct, token, geoAdset.id, existingGeoAds, spec));
  }

  console.log(
    JSON.stringify(
      {
        adAccount: acct,
        guestAudience: guestAud,
        websiteAudience: webAud,
        uploadedImages: Object.keys(hashes).length,
        campaign1: {
          id: CAMPAIGN1_ID,
          status: 'PAUSED',
          coldAdset: { id: CAMPAIGN1_COLD_ADSET_ID, dailyBudgetUsd: 10, ads: coldAds },
          warmAdset: warmAdset ? { id: warmAdset.id, dailyBudgetUsd: 5, ads: warmAds } : { skipped: 'waiting_for_custom_audience_tos' },
        },
        campaign2: {
          id: c2.id,
          name: c2.name,
          status: 'PAUSED',
          geoAdset: { id: geoAdset.id, dailyBudgetUsd: 7, ads: geoAds },
        },
      },
      null,
      2
    )
  );
})();
