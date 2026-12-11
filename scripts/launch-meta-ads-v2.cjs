#!/usr/bin/env node
'use strict';

/**
 * Finishes attaching all 6 v2 ads (via stage-meta-ads-v2.cjs) and activates:
 *   - Campaign 1: Pathfindr | Maui Christmas Gifts | Dec 2026 (120251610414280718)
 *       - Ad Set 1A: Cold US West + HI ($10/day)
 *       - Ad Set 1B: Warm 495 Past Maui Guests | MAHALO20 ($5/day)
 *   - Campaign 2: Pathfindr | Maui Geology Studio | Dec 2026 (120251702940950718)
 *       - Ad Set 2A: Cold US West + HI ($7/day)
 *
 * Protected by the existing $100 account spend cap on act_4559503117619899.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const API = 'https://graph.facebook.com/v21.0';
const ROOT = path.resolve(__dirname, '..');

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

(async () => {
  // 1. Run staging script to ensure all audiences, ad sets, and all 6 ads exist
  const stageOut = execFileSync('node', [path.join(ROOT, 'scripts/stage-meta-ads-v2.cjs')], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const staged = JSON.parse(stageOut);

  const meta = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.config/pathfindr/meta.json'), 'utf8'));
  const token = meta.access_token;

  const toActivate = [];
  if (staged.campaign1?.id) toActivate.push({ type: 'campaign', id: staged.campaign1.id });
  if (staged.campaign1?.coldAdset?.id) {
    toActivate.push({ type: 'adset', id: staged.campaign1.coldAdset.id });
    for (const a of staged.campaign1.coldAdset.ads || []) if (a.id) toActivate.push({ type: 'ad', id: a.id });
  }
  if (staged.campaign1?.warmAdset?.id) {
    toActivate.push({ type: 'adset', id: staged.campaign1.warmAdset.id });
    for (const a of staged.campaign1.warmAdset.ads || []) if (a.id) toActivate.push({ type: 'ad', id: a.id });
  }
  if (staged.campaign2?.id) toActivate.push({ type: 'campaign', id: staged.campaign2.id });
  if (staged.campaign2?.geoAdset?.id) {
    toActivate.push({ type: 'adset', id: staged.campaign2.geoAdset.id });
    for (const a of staged.campaign2.geoAdset.ads || []) if (a.id) toActivate.push({ type: 'ad', id: a.id });
  }

  // Activate ads first, then adsets, then campaigns
  const order = { ad: 1, adset: 2, campaign: 3 };
  toActivate.sort((a, b) => order[a.type] - order[b.type]);

  const activated = [];
  for (const item of toActivate) {
    await metaPost(item.id, token, { status: 'ACTIVE' });
    const check = await metaGet(`${item.id}?fields=id,name,status,effective_status`, token);
    activated.push({ type: item.type, ...check });
  }

  console.log(JSON.stringify({ launched: true, count: activated.length, activated }, null, 2));
})();
