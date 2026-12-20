#!/usr/bin/env node
/**
 * Pathfindr Map of the Heavens — TikTok Shop US / Printify Automated Fulfillment Worker
 * ====================================================================================
 * Processes custom birth-sky tee orders end-to-end:
 *   - Reads raw TikTok Shop / Printify order JSON payloads (`--order-file`), OR
 *     polls live `on-hold` orders from Printify Shop `30158966` (`--poll-live`), OR
 *     processes a direct `pathfindr.world/heavens` Stripe order (`--commerce-order`).
 *   - Extracts personalization note -> parses & geocodes with historical DST accuracy.
 *   - Generates print-ready 300 DPI Front & Back PNGs via pluggable template (`--template v6`).
 *   - Uploads 4500x5400 PNGs to Printify v1, creates custom Blueprint 706 / Monster Digital 29
 *     product draft, and logs exact payloads (`--dry-run`) or executes live (`PRINTIFY_API_TOKEN`).
 *   - Enforces file-backed idempotency ledger (`output/printify-orders/ledger.json`) so
 *     no order is ever double-rendered or double-submitted.
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createTeeRenderSession } from "./render-custom-heavens-tee.mjs";
import { DEFAULT_TEMPLATE_ID } from "./templates/tee/index.mjs";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, "..");

const {
  DEFAULT_SHOP_ID,
  OrderLedger,
  PrintifyClient,
  buildHeavensTeeFulfillmentJob,
} = require(path.join(ROOT, "prints/server/printify-fulfillment.cjs"));
const {
  QpmnClient,
  QpmnOrderLedger,
} = require(path.join(ROOT, "prints/server/qpmn-fulfillment.cjs"));
const {
  classifyOrderRoute,
  routeFulfillmentOrder,
} = require(path.join(ROOT, "prints/server/tiktok-fulfillment-router.cjs"));

function loadDotEnvLocal() {
  const envPath = path.join(ROOT, ".env.local");
  if (!fs.existsSync(envPath)) return {};
  const out = {};
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const k = trimmed.slice(0, eq).trim();
    let v = trimmed.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (!process.env[k] && v) process.env[k] = v;
    out[k] = v;
  }
  return out;
}

function parseCliArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-h" || a === "--help") {
      args.help = "true";
      continue;
    }
    if (!a.startsWith("--")) continue;
    const key = a.slice(2);
    const val = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "true";
    args[key] = val;
  }
  return args;
}

function printUsage() {
  console.log(`Usage: node scripts/run-printify-custom-worker.mjs [options]

Options:
  --order-file <path>      JSON file with order object or array (TikTok/Printify or Commerce order)
  --poll-live true         Poll live on-hold orders from Printify Shop (requires PRINTIFY_API_TOKEN)
  --dry-run true           Simulate uploads/products without hitting Printify API (default when token unset)
  --commerce-order true    Convert direct pathfindr.world/heavens Stripe order via buildHeavensTeeFulfillmentJob
  --mode <mode>            product_swap_ready (default) | cancel_and_recreate | submit_order
  --send-to-production     Auto-submit created order to Monster Digital production (submit/cancel modes)
  --template <id>          Pluggable tee template ID (default: ${DEFAULT_TEMPLATE_ID})
  --shop-id <id>           Printify shop ID (default: ${DEFAULT_SHOP_ID})
  --out-root <path>        Output folder for per-order artwork & worker reports
  --ledger <path>          Idempotency ledger JSON path
  --force true             Re-process order keys already marked complete in ledger
  -h, --help               Show this help text`);
}

async function main() {
  loadDotEnvLocal();
  const args = parseCliArgs(process.argv.slice(2));
  if (args.help === "true") {
    printUsage();
    return;
  }

  const apiToken = process.env.PRINTIFY_API_TOKEN || "";
  const shopId = args["shop-id"] || process.env.PRINTIFY_SHOP_ID || DEFAULT_SHOP_ID;
  const dryRun = args["dry-run"] === "true" || !apiToken;
  const templateId = args.template || DEFAULT_TEMPLATE_ID;
  const outRoot = path.resolve(args["out-root"] || path.join(ROOT, "output/printify-orders"));
  const ledgerPath = path.resolve(args.ledger || path.join(outRoot, "ledger.json"));
  const fulfillmentMode = args.mode || (args["commerce-order"] === "true" ? "submit_order" : "product_swap_ready");
  const autoSendToProduction = args["send-to-production"] === "true";
  const force = args.force === "true";

  const client = new PrintifyClient({ apiToken, shopId, dryRun });
  const ledger = new OrderLedger(ledgerPath);
  const qpmnClient = new QpmnClient({
    apiToken: process.env.QPMN_API_TOKEN || "",
    storeId: process.env.QPMN_STORE_ID || undefined,
    dryRun: dryRun || !process.env.QPMN_API_TOKEN,
  });
  const qpmnLedger = new QpmnOrderLedger(path.join(outRoot, "qpmn-ledger.json"));
  const channel = args.channel || (args["commerce-order"] === "true" ? "pathfindr_web_heavens" : "tiktok_shop");

  let orders = [];
  if (args["order-file"]) {
    const raw = JSON.parse(fs.readFileSync(path.resolve(args["order-file"]), "utf8"));
    const list = Array.isArray(raw) ? raw : Array.isArray(raw.orders) ? raw.orders : Array.isArray(raw.data) ? raw.data : [raw];
    orders = list.map((o) => {
      const kind = o?.design?.heavensProduct;
      if (kind === "heavens_tee") {
        return buildHeavensTeeFulfillmentJob(o, o.stripeSession || {});
      }
      if (kind === "heavens_poster" || kind === "heavens_tarot") {
        return o;
      }
      if (args["commerce-order"] === "true") {
        return buildHeavensTeeFulfillmentJob(o, o.stripeSession || {});
      }
      return o;
    });
  } else if (args["poll-live"] === "true") {
    if (dryRun) {
      throw new Error("--poll-live requires PRINTIFY_API_TOKEN in environment or .env.local.");
    }
    const pageData = await client.listOrders({ status: args.status || "on-hold", page: 1, limit: 25 });
    orders = Array.isArray(pageData?.data) ? pageData.data : [];
  } else {
    throw new Error(
      "Specify --order-file <orders.json> (for dry-run or batch processing) or --poll-live (with PRINTIFY_API_TOKEN)."
    );
  }

  console.error(
    `[printify-worker] mode=${dryRun ? "DRY-RUN" : "LIVE"} shopId=${shopId} orders=${orders.length} template=${templateId} fulfillmentMode=${fulfillmentMode}`
  );

  const hasTeeOrders = orders.some((o) => {
    try {
      return classifyOrderRoute(o).productKind === "heavens_tee";
    } catch {
      return true;
    }
  });
  const session = hasTeeOrders ? await createTeeRenderSession() : null;
  const results = [];
  try {
    for (const order of orders) {
      const orderId = String(order.id || order.external_id || `order-${results.length + 1}`);
      const res = await routeFulfillmentOrder(order, {
        channel,
        client,
        ledger,
        qpmnClient,
        qpmnLedger,
        renderTee: session ? (opts) => session.renderOrder(opts) : undefined,
        outDir: path.join(outRoot, orderId),
        templateId,
        fulfillmentMode,
        autoSendToProduction,
        force,
      });
      results.push(res);
    }
  } finally {
    if (session) await session.close();
  }

  const report = {
    ok: results.every((r) => r.ok || r.needsClarification),
    mode: dryRun ? "dry-run" : "live",
    shopId,
    templateId,
    processedCount: results.length,
    succeededCount: results.filter((r) => r.ok && !r.skippedDuplicate).length,
    skippedDuplicateCount: results.filter((r) => r.skippedDuplicate).length,
    needsClarificationCount: results.filter((r) => r.needsClarification).length,
    ledgerPath,
    results,
  };

  fs.mkdirSync(outRoot, { recursive: true });
  const reportPath = path.join(outRoot, `worker-report-${Date.now()}.json`);
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ reportPath, ...report }, null, 2));
}

if (path.resolve(process.argv[1] || "") === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error("[printify-worker] fatal:", err);
    process.exit(1);
  });
}
