import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  PENDING_INVITE_STORAGE_KEY,
  normalizeClientInviteCode,
  captureInviteCodeFromLocation,
} from "../src/ui/membership-veils.js";

const require = createRequire(import.meta.url);
const {
  createHeavensRedeemInviteHandler,
  normalizeInviteCode,
  parseEnvInviteMap,
} = require("../../api/heavens-redeem-invite.js");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");

function createMockRes() {
  const headers = {};
  let body = "";
  return {
    statusCode: 200,
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    end(chunk = "") { body += String(chunk || ""); },
    get json() { return body ? JSON.parse(body) : null; },
    headers,
  };
}

function createFakeHeavensDb({
  users = {},
  transactions = [],
  rpcHandler = null,
  inviteCodesTableMissing = true,
} = {}) {
  const userMap = new Map(Object.entries(users));
  const txList = [...transactions];
  const userUpdates = [];

  return {
    userUpdates,
    txList,
    userMap,
    auth: {
      async getUser(token) {
        if (token === "valid-user-1") return { data: { user: { id: "u1", email: "elena@example.com" } }, error: null };
        if (token === "valid-user-2") return { data: { user: { id: "u2", email: "soren@example.com" } }, error: null };
        return { data: null, error: { message: "Invalid JWT" } };
      },
    },
    async rpc(fnName, params) {
      if (rpcHandler) return rpcHandler(fnName, params);
      return { data: null, error: { code: "PGRST202", message: "Could not find the function public.redeem_heavens_invite" } };
    },
    from(table) {
      if (table === "invite_codes" && inviteCodesTableMissing) {
        const missingErr = { code: "PGRST205", message: "Could not find the table public.invite_codes" };
        return {
          select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: missingErr }) }) }),
        };
      }
      if (table === "transactions") {
        return {
          select(_cols, opts) {
            const filters = {};
            const chain = {
              eq(col, val) { filters[col] = val; return chain; },
              like(col, pat) {
                filters[`like:${col}`] = pat;
                const prefix = pat.replace(/%$/, "");
                const matched = txList.filter((t) =>
                  (!filters.product_id || t.product_id === filters.product_id) &&
                  String(t[col] || "").startsWith(prefix)
                );
                return Promise.resolve({ count: matched.length, data: opts?.head ? null : matched, error: null });
              },
            };
            return chain;
          },
          async upsert(row) {
            const idx = txList.findIndex((t) => t.stripe_session_id === row.stripe_session_id);
            if (idx >= 0) txList[idx] = { ...txList[idx], ...row };
            else txList.push(row);
            return { data: row, error: null };
          },
        };
      }
      if (table === "users") {
        return {
          async upsert(row) {
            if (!userMap.has(row.id)) {
              userMap.set(row.id, {
                id: row.id,
                email: row.email || null,
                has_purchased: false,
                purchase_date: null,
                heavens_full_folio: false,
                heavens_daily_oracle_expires_at: null,
              });
            }
            return { data: userMap.get(row.id), error: null };
          },
          select() {
            return {
              eq(_col, val) {
                return {
                  async maybeSingle() {
                    return { data: userMap.get(val) || null, error: null };
                  },
                };
              },
            };
          },
          update(patch) {
            return {
              async eq(_col, val) {
                userUpdates.push({ id: val, patch });
                const cur = userMap.get(val) || { id: val };
                userMap.set(val, { ...cur, ...patch });
                return { data: userMap.get(val), error: null };
              },
            };
          },
        };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  };
}

test("Invite code normalization rejects invalid syntax and normalizes case cleanly", () => {
  assert.equal(normalizeInviteCode(" founder "), "FOUNDER");
  assert.equal(normalizeInviteCode("astro-25_ok"), "ASTRO-25_OK");
  assert.equal(normalizeInviteCode("ab"), null);
  assert.equal(normalizeInviteCode("bad code!"), null);
  assert.equal(normalizeClientInviteCode("elena_2026"), "ELENA_2026");
  assert.equal(PENDING_INVITE_STORAGE_KEY, "pathfindr_pending_invite_code_v1");

  const cap = captureInviteCodeFromLocation("?invite=founder_beta");
  assert.equal(cap.code, "FOUNDER_BETA");
  assert.equal(cap.capturedFromUrl, true);
});

test("Env fallback grants STRICTLY heavens_full_folio ($3 edition) and enforces exact seat cap", async () => {
  const env = {
    HEAVENS_INVITE_CODES: JSON.stringify({
      ELENA: { maxUses: 1, label: "Elena Personal Invite", creatorHandle: "elena" },
    }),
  };
  const db = createFakeHeavensDb();
  const handler = createHeavensRedeemInviteHandler({ env, getHeavensDb: () => db });

  // 1. GET status check before claim
  const getRes1 = createMockRes();
  await handler({ method: "GET", url: "/api/heavens-redeem-invite?code=elena", headers: {} }, getRes1);
  assert.equal(getRes1.statusCode, 200);
  assert.equal(getRes1.json.valid, true);
  assert.equal(getRes1.json.seatsRemaining, 1);
  assert.equal(getRes1.json.tier, "full_folio");

  // 2. User 1 redeems -> succeeds, grants ONLY heavens_full_folio, NEVER touches heavens_daily_oracle_expires_at
  const postRes1 = createMockRes();
  await handler(
    {
      method: "POST",
      url: "/api/heavens-redeem-invite",
      headers: { authorization: "Bearer valid-user-1" },
      body: { code: "elena" },
    },
    postRes1
  );
  assert.equal(postRes1.statusCode, 200);
  assert.equal(postRes1.json.ok, true);
  assert.equal(postRes1.json.unlocked, true);
  assert.equal(postRes1.json.tier, "full_folio");
  assert.equal(postRes1.json.seatsRemaining, 0);

  // Verify strict $3-only DB update
  assert.equal(db.userUpdates.length, 1);
  assert.equal(db.userUpdates[0].patch.heavens_full_folio, true);
  assert.equal(db.userUpdates[0].patch.has_purchased, true);
  assert.equal("heavens_daily_oracle_expires_at" in db.userUpdates[0].patch, false, "MUST NOT touch Daily Oracle subscription expiry");
  assert.equal(db.txList.length, 1);
  assert.equal(db.txList[0].product_id, "heavens_full_folio");
  assert.equal(db.txList[0].amount, 0);

  // 3. User 1 re-submits -> idempotent alreadyUnlocked
  const postRes1Again = createMockRes();
  await handler(
    {
      method: "POST",
      url: "/api/heavens-redeem-invite",
      headers: { authorization: "Bearer valid-user-1" },
      body: { code: "ELENA" },
    },
    postRes1Again
  );
  assert.equal(postRes1Again.statusCode, 200);
  assert.equal(postRes1Again.json.alreadyUnlocked, true);
  assert.equal(db.txList.length, 1);

  // 4. User 2 tries exhausted 1-seat code -> rejected 409 INVITE_EXHAUSTED
  const postRes2 = createMockRes();
  await handler(
    {
      method: "POST",
      url: "/api/heavens-redeem-invite",
      headers: { authorization: "Bearer valid-user-2" },
      body: { code: "ELENA" },
    },
    postRes2
  );
  assert.equal(postRes2.statusCode, 409);
  assert.equal(postRes2.json.code, "INVITE_EXHAUSTED");
});

test("Migration 005 SQL, live /invite page, and vercel.json routes are wired consistently", () => {
  const sql = fs.readFileSync(path.join(REPO_ROOT, "supabase/heavens/005_invite_codes.sql"), "utf8");
  assert.ok(sql.includes("CREATE TABLE IF NOT EXISTS public.invite_codes"));
  assert.ok(sql.includes("CREATE OR REPLACE FUNCTION public.redeem_heavens_invite"));
  assert.ok(sql.includes("heavens_full_folio = TRUE"));
  assert.equal(/SET[\s\S]*heavens_daily_oracle_expires_at\s*=/.test(sql), false, "Migration 005 must never assign heavens_daily_oracle_expires_at");

  const inviteHtml = fs.readFileSync(path.join(REPO_ROOT, "invite/index.html"), "utf8");
  assert.ok(inviteHtml.includes("$3 one-time"));
  assert.ok(inviteHtml.includes("EARLY100"));
  assert.ok(/daily readings/i.test(inviteHtml));
  assert.ok(/detailed daily readings/i.test(inviteHtml));
  assert.ok(inviteHtml.includes("Multiple Birth Charts"));
  assert.ok(/all (?:10|ten) (?:sky )?themes/i.test(inviteHtml));
  assert.ok(inviteHtml.includes("Natal Wheel"));
  assert.ok(inviteHtml.includes("plate-bi-wheel.png"));
  assert.ok(inviteHtml.includes("plate-natal-wheel.png"));
  assert.ok(inviteHtml.includes("plate-birth-setup.jpg"));
  assert.ok(inviteHtml.includes("plate-multi-charts.jpg"));
  assert.ok(inviteHtml.includes("plate-detailed-reading.jpg"));
  assert.ok(inviteHtml.includes("plate-layer-rx.jpg"));
  assert.ok(inviteHtml.includes("tarot-theme-archival.jpg"));
  assert.ok(inviteHtml.includes("mobile-theme-archival.jpg"));
  assert.ok(inviteHtml.includes("craft-wall-tarot-couch.jpg"));
  assert.ok(inviteHtml.includes("craft-tee-storefront.jpg"));
  assert.ok(inviteHtml.includes("craft-storefront-mobile.jpg"));
  assert.ok(inviteHtml.includes("/api/heavens-redeem-invite?code="));
  // Anti-AI-Slop & product copy regression guards
  assert.equal(/up to 10/i.test(inviteHtml), false, "invite/index.html must not cap saved birth charts at 'up to 10'");
  assert.equal(/plate-veil-figures/i.test(inviteHtml), false, "invite/index.html must not display messy full constellation figures");
  assert.equal(/kickback/i.test(inviteHtml), false);
  assert.equal(/engraved plate/i.test(inviteHtml), false, "invite/index.html must not use 'engraved plate' copy");
  assert.equal(/<(?:em|i|strong|b)\b/i.test(inviteHtml), false, "invite/index.html must not contain AI italic or bold-sprinkling tags");
  assert.equal(/font-style\s*:\s*italic/i.test(inviteHtml), false, "invite/index.html must not contain font-style: italic");
  assert.equal(inviteHtml.includes("\u2014") || /&mdash;/i.test(inviteHtml), false, "invite/index.html must not contain em-dashes");
  assert.equal(inviteHtml.includes("#12110e") || inviteHtml.includes("#100f0d"), false, "invite/index.html must not use muddy brown #12110e/#100f0d");
  assert.equal(inviteHtml.includes("border-radius: 999px"), false, "invite/index.html must remain pill-free");
  // Cosmic themes strictly last in THEMES array
  const themeNames = [...inviteHtml.matchAll(/\{\s*name:\s*"([^"]+)",\s*slug:\s*"[^"]+",\s*orb:\s*"theme-/g)].map((m) => m[1]);
  assert.equal(themeNames.length, 10, "invite/index.html must list all 10 themes");
  assert.deepEqual(themeNames.slice(-2), ["Cosmic Rose", "Cosmic Emerald"], "Cosmic Rose and Cosmic Emerald must remain strictly last");

  const vercel = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "vercel.json"), "utf8"));
  const inviteRoute = (vercel.routes || []).find((r) => r.dest === "/invite/index.html");
  assert.ok(inviteRoute, "vercel.json must route /invite and /creators to /invite/index.html");
});

test("parseEnvInviteMap safely handles valid and malformed JSON", () => {
  assert.deepEqual(parseEnvInviteMap({ HEAVENS_INVITE_CODES: "not-json" }), {});
  const parsed = parseEnvInviteMap({
    HEAVENS_INVITE_CODES: JSON.stringify({ founder: { maxUses: 50, label: "Founder" } }),
  });
  assert.equal(parsed.FOUNDER.maxUses, 50);
  assert.equal(parsed.FOUNDER.label, "Founder");
});
