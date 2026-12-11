#!/usr/bin/env node
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const API = 'https://graph.facebook.com/v21.0';
const CAMPAIGN_ID = '120251610414280718';
const ADSET_ID = '120251610414690718';

// Already uploaded canonical Maui images in act_4559503117619899
const HASHES = {
  mossAtlas: 'e6c7de2b279598387af5c438c23e2edf',
  maukaToMakai: '45272734326d4f20d7e46c26a5165f65',
  islandMapMoss: '815e1d8e73906633d35f58824aaa34d6',
};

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
    form.set(k, typeof v === 'string' ? v : JSON.stringify(v));
  }
  const res = await fetch(`${API}/${endpoint}`, { method: 'POST', body: form });
  const json = await res.json();
  if (!res.ok || json.error) {
    throw new Error(`Meta POST ${endpoint} failed (${res.status}): ${JSON.stringify(json.error || json)}`);
  }
  return json;
}

(async () => {
  const meta = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.config/pathfindr/meta.json'), 'utf8'));
  const token = meta.access_token;
  const acct = 'act_' + String(meta.ad_account_id).replace(/^act_/, '');
  const pageId = String(meta.page_id);

  // Idempotency guard: check existing ads on this ad set
  const existing = await metaGet(`${ADSET_ID}/ads?fields=id,name,status`, token);
  const existingNames = new Set((existing.data || []).map((a) => a.name));

  const specs = [
    {
      adName: 'Ad 1 | Maui Christmas 3-Card Carousel',
      creativeName: 'Maui Christmas 2026 | 3-Card Carousel',
      object_story_spec: {
        page_id: pageId,
        link_data: {
          message:
            'Give a Maui map built from the exact places they still talk about. Choose up to ten Maui spots and add your dates, family name, and memories, or pick our finished Mauka to Makai edition. Locally owned map maker based in Hawaiʻi. Order framed prints by Dec 10 or unframed prints by Dec 14 for US Christmas delivery.',
          link: 'https://www.pathfindr.world/prints/?utm_source=meta&utm_medium=paid_social&utm_campaign=maui_christmas_2026&utm_content=carousel_main',
          call_to_action: { type: 'SHOP_NOW' },
          child_attachments: [
            {
              link: 'https://www.pathfindr.world/prints/builder?island=maui&product=atlas&theme=moss&size=18x24&format=framed&frame=natural&utm_source=meta&utm_medium=paid_social&utm_campaign=maui_christmas_2026&utm_content=carousel_personal_atlas',
              image_hash: HASHES.mossAtlas,
              name: 'Your Maui places, on one map.',
              description: 'Personal Atlas · Framed or unframed',
              call_to_action: { type: 'SHOP_NOW' },
            },
            {
              link: 'https://www.pathfindr.world/prints/maui-guide?utm_source=meta&utm_medium=paid_social&utm_campaign=maui_christmas_2026&utm_content=carousel_mauka_to_makai',
              image_hash: HASHES.maukaToMakai,
              name: 'Mauka to Makai · Ready to gift',
              description: 'Ten iconic Maui places, already mapped',
              call_to_action: { type: 'SHOP_NOW' },
            },
            {
              link: 'https://www.pathfindr.world/prints/builder?island=maui&product=map&theme=moss&size=18x24&format=framed&frame=natural&utm_source=meta&utm_medium=paid_social&utm_campaign=maui_christmas_2026&utm_content=carousel_island_map',
              image_hash: HASHES.islandMapMoss,
              name: 'Maui Island Map · Land & ocean',
              description: 'Topography & underwater contours',
              call_to_action: { type: 'SHOP_NOW' },
            },
          ],
          multi_share_end_card: false,
          multi_share_optimized: false,
        },
      },
    },
    {
      adName: 'Ad 2 | Maui Personal Atlas Moss Framed',
      creativeName: 'Maui Christmas 2026 | Personal Atlas Moss Framed',
      object_story_spec: {
        page_id: pageId,
        link_data: {
          message:
            'Turn a Maui trip into something worth framing. Mark the beach, dinner, snorkel spot, or overlook you never want to forget, and preview your finished print before you order. Locally owned map maker based in Hawaiʻi. Order framed prints by Dec 10 or unframed prints by Dec 14 for US Christmas delivery.',
          link: 'https://www.pathfindr.world/prints/builder?island=maui&product=atlas&theme=moss&size=18x24&format=framed&frame=natural&utm_source=meta&utm_medium=paid_social&utm_campaign=maui_christmas_2026&utm_content=single_moss_atlas',
          image_hash: HASHES.mossAtlas,
          name: 'Your ten Maui places, on one map.',
          description: 'Custom Maui Personal Atlas · Preview before you order.',
          call_to_action: { type: 'SHOP_NOW' },
        },
      },
    },
    {
      adName: 'Ad 3 | Mauka to Makai Finished Maui Atlas',
      creativeName: 'Maui Christmas 2026 | Mauka to Makai Ready Edition',
      object_story_spec: {
        page_id: pageId,
        link_data: {
          message:
            'Short on time for Christmas shopping? Mauka to Makai features ten iconic Maui places with land and ocean depth contours, ready to order as shown or easy to personalize in minutes. Order framed prints by Dec 10 or unframed prints by Dec 14 for US Christmas delivery.',
          link: 'https://www.pathfindr.world/prints/maui-guide?utm_source=meta&utm_medium=paid_social&utm_campaign=maui_christmas_2026&utm_content=single_mauka_to_makai',
          image_hash: HASHES.maukaToMakai,
          name: 'Maui, already mapped. Ready to gift.',
          description: 'Ten Maui places, mapped and written · Ships from US.',
          call_to_action: { type: 'SHOP_NOW' },
        },
      },
    },
  ];

  const created = [];
  for (const spec of specs) {
    if (existingNames.has(spec.adName)) {
      created.push({ name: spec.adName, status: 'ALREADY_EXISTS' });
      continue;
    }
    const creative = await metaPost(`${acct}/adcreatives`, token, {
      name: spec.creativeName,
      object_story_spec: spec.object_story_spec,
    });
    const ad = await metaPost(`${acct}/ads`, token, {
      name: spec.adName,
      adset_id: ADSET_ID,
      creative: { creative_id: creative.id },
      status: 'PAUSED',
    });
    created.push({ id: ad.id, creativeId: creative.id, name: spec.adName, status: 'PAUSED' });
  }

  console.log(JSON.stringify({ campaignId: CAMPAIGN_ID, adsetId: ADSET_ID, ads: created }, null, 2));
})();
