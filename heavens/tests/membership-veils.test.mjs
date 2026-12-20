import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  describeLockedFeatureContext,
  PENDING_BIRTH_AUTH_STORAGE_KEY,
} from "../src/ui/membership-veils.js";
import { HEAVENS_PRICING } from "../src/ui/entitlements.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HEAVENS_ROOT = path.resolve(__dirname, "..");

test("Early Access pricing matrix locks $3 one-time introductory rate, 10% lifetime store savings & Coming Soon monthly tier", () => {
  assert.equal(HEAVENS_PRICING.tiers.full_folio.priceCents, 300);
  assert.equal(HEAVENS_PRICING.tiers.full_folio.physicalDiscountPct, 10);
  assert.equal(HEAVENS_PRICING.tiers.full_folio.discountCode, "FOLIO10");
  assert.match(HEAVENS_PRICING.tiers.full_folio.introductoryNotice, /early access beta/i);
  assert.equal(HEAVENS_PRICING.tiers.daily_oracle.comingSoon, true);
});

test("describeLockedFeatureContext generates calm theme-specific and feature-specific copy", () => {
  const gildedCopy = describeLockedFeatureContext({
    featureKey: "all_finishes",
    presetId: "GILDED_OBSIDIAN",
    label: "Gilded Obsidian",
  });
  assert.match(gildedCopy, /Gilded Obsidian/);
  assert.match(gildedCopy, /Early Access/i);

  const multiBirthCopy = describeLockedFeatureContext({ featureKey: "unlimited_profiles" });
  assert.match(multiBirthCopy, /1 personal birth chart/i);
  assert.equal(PENDING_BIRTH_AUTH_STORAGE_KEY, "pathfindr_pending_birth_after_auth_v1");
});

test("index.html decouples Early Access & Birth Gate from the merch drawer with containerless App Store compliant markup", () => {
  const html = fs.readFileSync(path.join(HEAVENS_ROOT, "index.html"), "utf8");

  // Merch drawer no longer contains Folio Tiers / membership upsell tab
  assert.equal(html.includes('data-order-tab="membership"'), false);
  assert.equal(html.includes('id="order-pane-membership"'), false);

  // Dedicated minimal veils & feather-light theme preview whisper exist
  assert.ok(html.includes('id="heavens-upgrade-veil"'));
  assert.ok(html.includes('id="heavens-birth-gate-veil"'));
  assert.ok(html.includes('id="theme-preview-whisper"'));

  // Key copy & App Store disclosures present
  assert.ok(html.includes("$3 one-time"));
  assert.ok(html.includes("Early access beta introductory price"));
  assert.ok(html.includes("Guided Briefings"));
  assert.ok(html.includes("Coming Soon"));
  assert.ok(html.includes("One quiet step to your custom star map"));
  assert.ok(html.includes("Continue with Apple"));
  assert.ok(html.includes("Restore Purchases"));
  assert.ok(html.includes("Preview sample chart"));
  assert.ok(html.includes("Privacy Policy"));
  assert.ok(html.includes("Terms of Service"));
});

test("app.js uses calm theme previews and containerless upgrade/birth veils (never opening merch drawer for membership)", () => {
  const appSrc = fs.readFileSync(path.join(HEAVENS_ROOT, "src/app.js"), "utf8");
  assert.equal(appSrc.includes('heavensCommerceStudio.open({ tab: "membership"'), false);
  assert.equal(appSrc.includes('heavensCommerceStudio?.open?.({ tab: "membership"'), false);
  assert.ok(appSrc.includes("createHeavensMembershipVeils"));
  assert.ok(appSrc.includes("startLockedThemePreview"));
  assert.ok(appSrc.includes("endLockedThemePreview"));
  assert.ok(appSrc.includes("requiresBirthAccountGate"));
});

test("styles.css keeps upgrade veil, birth gate veil, and preview whisper strictly box-free & pill-free", () => {
  const css = fs.readFileSync(path.join(HEAVENS_ROOT, "styles.css"), "utf8");
  const idx = css.indexOf(".heavens-esoteric-veil {");
  assert.ok(idx !== -1, "Missing .heavens-esoteric-veil styles");
  const section = css.slice(idx);
  assert.ok(section.includes("backdrop-filter: blur("));
  assert.equal(section.includes("border-radius: 999px"), false, "Veil styles must not contain pills");
  assert.ok(section.includes(".theme-preview-whisper"));
});
