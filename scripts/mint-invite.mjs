#!/usr/bin/env node
'use strict';
/**
 * Mint a Pathfindr Map of the Heavens Free Early Access Invite Code
 * =================================================================
 * Grants STRICTLY the $3 Early Access Pass (`heavens_full_folio`),
 * never future recurring AI/subscription tiers.
 *
 * Usage:
 *   node scripts/mint-invite.mjs --code ELENA --seats 1 --name Elena
 *   node scripts/mint-invite.mjs --code ASTRODROP25 --seats 25 --handle @astroelena --name Elena
 *
 * Behavior:
 *   - If HEAVENS_SUPABASE_URL + HEAVENS_SUPABASE_SERVICE_ROLE_KEY are available
 *     and `public.invite_codes` exists, upserts the code directly into Supabase.
 *   - Always prints the exact `HEAVENS_INVITE_CODES` JSON entry (for env fallback),
 *     the direct claim URL (`pathfindr.world/?invite=CODE`), the personalized
 *     one-pager URL (`pathfindr.world/invite?...`), and a ready-to-send DM!
 */

const CODE_RE = /^[A-Z0-9_-]{3,40}$/;

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        out[k] = next;
        i++;
      } else {
        out[k] = 'true';
      }
    }
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const code = String(args.code || '').trim().toUpperCase();
  if (!CODE_RE.test(code)) {
    console.error('Usage: node scripts/mint-invite.mjs --code <CODE> [--seats 1] [--name "Elena"] [--handle "@elena"] [--label "..."]');
    console.error('Code must be 3-40 characters of A-Z, 0-9, -, _.');
    process.exit(1);
  }
  const seats = Math.max(1, Math.min(100000, Math.floor(Number(args.seats || 1) || 1)));
  const name = String(args.name || '').trim();
  const handle = String(args.handle || '').trim().replace(/^@/, '') || null;
  const label = String(args.label || (name ? `${name} Early Access Invite` : 'Creator & Astrologer Early Access')).trim();

  let dbSaved = false;
  if (process.env.HEAVENS_SUPABASE_URL && process.env.HEAVENS_SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const { createClient } = require('@supabase/supabase-js');
      const sb = createClient(process.env.HEAVENS_SUPABASE_URL, process.env.HEAVENS_SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { error } = await sb.from('invite_codes').upsert(
        { code, label, creator_handle: handle, max_uses: seats, is_active: true },
        { onConflict: 'code' }
      );
      if (!error) {
        dbSaved = true;
      } else {
        console.warn(`[info] Supabase invite_codes table not ready yet (${error.message}) — use HEAVENS_INVITE_CODES env fallback or run supabase/heavens/005_invite_codes.sql.`);
      }
    } catch (err) {
      console.warn(`[info] Skipped direct Supabase upsert: ${err.message}`);
    }
  }

  const directUrl = `https://www.pathfindr.world/?invite=${encodeURIComponent(code)}`;
  const onePagerParams = new URLSearchParams({ invite: code });
  if (name) onePagerParams.set('name', name);
  if (seats > 1) onePagerParams.set('seats', String(seats));
  const onePagerUrl = `https://www.pathfindr.world/invite?${onePagerParams.toString()}`;

  const envSnippet = JSON.stringify({
    [code]: {
      maxUses: seats,
      label,
      ...(handle ? { creatorHandle: handle } : {}),
    },
  });

  const greet = name ? `Hey ${name}` : 'Hey';
  const dm = [
    `${greet} — we're building Pathfindr (pathfindr.world), an interactive live sky & astrology instrument focused on education, real NASA-benchmarked math, and genuine wonder.`,
    ``,
    `You can try the live sky right now with no account and no download. Right now we're opening Early Access for free in this phase (daily readings, detailed daily readings, multiple birth charts, all 10 themes with more coming soon, live compass, Natal Wheel, and Leda's intro lessons — normally $3 one-time once this batch is claimed):`,
    directUrl,
    ``,
    `We're reaching out specifically because we'd love your feedback — and if you dig it, feel free to share this overview with your community while spots are still open: ${onePagerUrl}`,
  ].join('\n');

  console.log('\n=== PATHFINDR INVITE MINTED ===');
  console.log(`Code:           ${code}`);
  console.log(`Seats:          ${seats}`);
  console.log(`Scope:          $3 Early Access Pass ONLY (heavens_full_folio)`);
  console.log(`Supabase DB:    ${dbSaved ? 'SAVED to public.invite_codes' : 'Not yet written (use HEAVENS_INVITE_CODES env or apply 005_invite_codes.sql)'}`);
  console.log(`Direct Claim:   ${directUrl}`);
  console.log(`One-Pager URL:  ${onePagerUrl}`);
  console.log(`\nEnv Entry:\n${envSnippet}`);
  console.log(`\n--- READY-TO-PASTE DM ---\n${dm}\n`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
