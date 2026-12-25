/**
 * Mobile Build Script for Pathfindr (Astro Tool)
 *
 * Packages the Pathfindr Astro Tool (heavens/) as the primary Capacitor mobile app
 * inside dist/ while keeping the Pathfindr OpenStreetMap road game web-only.
 *
 * Security & Compliance Guarantees:
 * - Stamps releaseBuild = true in dist/config.js (unless --debug-ads / PATHFINDR_DEBUG_ADS=true)
 *   so production store builds NEVER ship with AdMob test mode enabled.
 * - Excludes heavens/qa/, heavens/tests/, markdown docs, game.js, prints/server, prints/launch.
 * - Runs a fail-closed post-build scanner over every file in dist/ to ensure ZERO secrets,
 *   keystores, .env files, signing info, or server modules ever enter the mobile bundle.
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

const DEBUG_ADS =
  process.argv.includes('--debug-ads') ||
  process.env.PATHFINDR_DEBUG_ADS === 'true';

// Core native bridge, vendor & legal files copied into dist/
const CORE_FILES = [
  'auth-callback.html',
  'config.js',
  'consent.js',
  'auth.js',
  'payments.js',
  'vendor/three.module.js',
  'vendor/three-LICENSE.txt',
  'vendor/supabase.js',
  'vendor/capacitor.js',
  'website/privacy.html',
  'website/terms.html',
  'website/data-retention.html',
  'website/styles.css',
  'prints/catalog-ssot.js',
  'prints/catalog-ssot.mjs',
  'prints/merch-engine.js',
  'prints/assets/mockups/tarot-blender-duo-v2.jpg',
  'data/countries-110m.json',
];

// Additional vendor subdirectories required by Map of the Heavens (Three.js postprocessing/bloom)
const VENDOR_DIRS = [
  'vendor/three-addons',
];

// Subdirectories & non-runtime backup files inside heavens/ that must NEVER ship in mobile builds
const HEAVENS_EXCLUDED_DIRS = new Set(['qa', 'tests', 'server', '__pycache__', 'node_modules']);
const HEAVENS_EXCLUDED_FILES = new Set(['heavens1.html']);

// Forbidden patterns checked against every relative path in dist/ (fail-closed)
const FORBIDDEN_DIST_PATTERNS = [
  /(^|\/)\.env(\.|$)/i,
  /ANDROID_SIGNING_INFO\.md$/i,
  /keystore\.properties$/i,
  /key\.properties$/i,
  /\.(keystore|jks|p8|p12|mobileprovision|cer|pem)$/i,
  /(^|\/)prints\/server(\/|$)/i,
  /(^|\/)prints\/launch(\/|$)/i,
  /(^|\/)heavens\/server(\/|$)/i,
  /(^|\/)heavens\/qa(\/|$)/i,
  /(^|\/)heavens\/tests(\/|$)/i,
  /(^|\/)heavens\/heavens1\.html$/i,
  /(^|\/)ads\.js$/i,
  /(^|\/)game\.js$/i,
  /\.editor-sync-key$/i,
];

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function copyFile(relSrc, relDest = relSrc) {
  const srcPath = path.join(ROOT, relSrc);
  const destPath = path.join(DIST, relDest);

  if (!fs.existsSync(srcPath)) {
    console.log(`  Skipped (not found): ${relSrc}`);
    return false;
  }

  ensureDir(path.dirname(destPath));
  fs.copyFileSync(srcPath, destPath);
  return true;
}

function copyDirRecursive(relDir, excludeRootSubdirs = new Set(), skipMarkdown = false) {
  const srcPath = path.join(ROOT, relDir);
  const destPath = path.join(DIST, relDir);

  if (!fs.existsSync(srcPath)) {
    throw new Error(`Required directory missing: ${relDir}`);
  }

  ensureDir(destPath);

  let copiedCount = 0;
  const entries = fs.readdirSync(srcPath, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;

    const childRel = path.join(relDir, entry.name);
    if (entry.isDirectory()) {
      if (excludeRootSubdirs.has(entry.name)) {
        console.log(`  Excluded non-runtime dir: ${childRel}`);
        continue;
      }
      copiedCount += copyDirRecursive(childRel, excludeRootSubdirs, skipMarkdown);
    } else {
      if (skipMarkdown && entry.name.endsWith('.md')) {
        continue;
      }
      if (HEAVENS_EXCLUDED_FILES.has(entry.name)) {
        console.log(`  Excluded non-runtime file: ${childRel}`);
        continue;
      }
      copyFile(childRel);
      copiedCount += 1;
    }
  }
  return copiedCount;
}

function copyHeavensDir(relDir) {
  return copyDirRecursive(relDir, HEAVENS_EXCLUDED_DIRS, true);
}

function writeMobileRootEntrypoint() {
  // CRITICAL (Capacitor 8 iOS CapacitorRouter.swift):
  // Any extensionless path (like "/heavens/") is routed back to "/index.html" by CapacitorRouter!
  // Routing explicitly to "/heavens/index.html" ensures CapacitorRouter serves dist/heavens/index.html
  // (pathExtension == "html") while keeping location.pathname under "/heavens/" for all scripts.
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta http-equiv="refresh" content="0;url=/heavens/index.html" />
  <title>Pathfindr</title>
  <style>
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      background: #040b11;
      color: #f6d479;
      font-family: Georgia, serif;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    a { color: #f6d479; }
  </style>
  <script>
    (function () {
      var target = '/heavens/index.html' + (window.location.search || '') + (window.location.hash || '');
      window.location.replace(target);
    })();
  </script>
</head>
<body>
  <noscript><a href="/heavens/index.html">Open Pathfindr</a></noscript>
</body>
</html>
`;
  fs.writeFileSync(path.join(DIST, 'index.html'), html, 'utf8');
  console.log('  Generated: dist/index.html -> /heavens/index.html (CapacitorRouter extension-safe)');
}

function sanitizeDistHeavensIndex() {
  const indexPath = path.join(DIST, 'heavens/index.html');
  if (!fs.existsSync(indexPath)) return;
  let html = fs.readFileSync(indexPath, 'utf8');
  // 1) Strip web-only root-relative telemetry/Vercel/AdMob scripts & missing root favicons so native WKWebView boots ad-free with zero 404 noise.
  html = html
    .replace(/\s*<link[^>]*href=["']\/favicon[^"']*["'][^>]*>\r?\n?/gi, '\n')
    .replace(/\s*<script>window\.va=window\.va\|\|function\(\)\{\(window\.vaq=window\.vaq\|\|\[\]\)\.push\(arguments\)\};<\/script>\r?\n?/g, '\n')
    .replace(/\s*<script[^>]*src=["']\/_vercel\/insights\/script\.js["'][^>]*><\/script>\r?\n?/g, '\n')
    .replace(/\s*<script[^>]*src=["']\/prints\/telemetry\.js["'][^>]*><\/script>\r?\n?/g, '\n')
    .replace(/\s*<script[^>]*src=["']\/analytics-providers\.js["'][^>]*><\/script>\r?\n?/g, '\n')
    .replace(/\s*<script[^>]*src=["']\.\.\/ads\.js(?:\?[^"']*)?["'][^>]*><\/script>\r?\n?/g, '\n');

  // 2) Strip web-only PWA install drawer ("App Store Coming Soon" / "Google Play"), "Coming Soon" monthly tier, and physical FOLIO10 coupon tile from native dist/
  html = html
    .replace(/<!--(?:(?!-->)[\s\S])*?COMING SOON DRAWER(?:(?!-->)[\s\S])*?-->\s*\r?\n?/i, '')
    .replace(/<div id="heavens-pwa-backdrop"[^>]*><\/div>\s*\r?\n?/i, '')
    .replace(/<section id="heavens-pwa-drawer"[\s\S]*?<\/section>\s*\r?\n?/i, '')
    .replace(/<p class="veil-coming-inline">[\s\S]*?<\/p>\s*\r?\n?/gi, '')
    .replace(/<figure class="veil-feature-tile"[^>]*>(?:(?!<\/figure>)[\s\S])*?FOLIO10(?:(?!<\/figure>)[\s\S])*?<\/figure>\s*\r?\n?/gi, '')
    .replace(/\s*<li>(?:(?!<\/li>)[\s\S])*?FOLIO10(?:(?!<\/li>)[\s\S])*?<\/li>\r?\n?/gi, '\n')
    .replace(/<!--(?:(?!-->)[\s\S])*?(?:FOLIO10|Google Play)(?:(?!-->)[\s\S])*?-->\s*\r?\n?/gi, '');

  // 3) Native iOS brand & Guideline 2.2 / 3.1.1 / 4.8 copy sanitization (strictly inside dist/ — zero changes to web/desktop repo files!)
  html = html
    .replace(/<div class="veil-invite-block">/g, '<div class="veil-invite-block" hidden>')
    .replace(/title="Install (?:Pathfindr|Map of the Heavens) App or join Native App Store waitlist"/gi, 'title="Pathfindr"')
    .replace(/Map of the Heavens/gi, 'Pathfindr')
    .replace(/Unlock the Full Folio/gi, 'Unlock Pathfindr Pass')
    .replace(/Full Folio/gi, 'Pathfindr Pass')
    .replace(/Folio Tiers\s*&amp;\s*Upgrades/gi, 'Pathfindr Pass &amp; Upgrades')
    .replace(/Introductory early access pass\. One-time unlock with no subscription\./gi, 'One-time lifetime unlock. No subscription.')
    .replace(/Early Access Pass/gi, 'Pathfindr Pass')
    .replace(/Unlock Early Access/gi, 'Unlock Pathfindr Pass')
    .replace(/Early Access/gi, 'Pathfindr Pass')
    .replace(/All 10 Themes\s*&middot;\s*More Coming Soon/gi, 'All 10 Sky Themes Included')
    .replace(/Archival Free\s*&middot;\s*9 Unlock\s*&middot;\s*More coming soon/gi, 'Archival Free &middot; 9 Unlock')
    .replace(/\s*\(more coming soon\)/gi, '')
    .replace(/all 6 Leda lessons\s*&amp;\s*10% store savings\s*\(<code>FOLIO10<\/code>\)/gi, 'and all 6 Leda lessons')
    .replace(/up to 10 saved birth charts\s*&amp;\s*10% lifetime store savings\?/gi, 'up to 10 saved birth charts &amp; all 6 Leda lessons?')
    .replace(/\s*,\s*and 10% lifetime store savings/gi, ', and all 6 Leda lessons')
    .replace(/FOLIO10 \(10% lifetime off\)/gi, 'Promo code (optional)')
    .replace(/\s*<span class="coming-soon-pill">[\s\S]*?<\/span>/gi, '')
    .replace(/<button\s+id="btn-(?:top-guide|mobile-guide|launch-guided-tour|msheet-guide)"([^>]*)>/gi, (full, attrs) => {
      const cleaned = attrs
        .replace(/\bis-coming-soon-disabled\b/g, '')
        .replace(/\s+disabled\b/gi, '')
        .replace(/\s+aria-disabled="true"/gi, '');
      return `<button id="${full.match(/id="([^"]+)"/i)[1]}"${cleaned} hidden>`;
    })
    .replace(/(id="btn-(?:upgrade|birth-gate)-apple"[\s\S]*?)<span>Apple<\/span>/g, '$1<span>Continue with Apple</span>');

  fs.writeFileSync(indexPath, html, 'utf8');
  console.log('  Sanitized dist/heavens/index.html (native iOS ad-free, Pathfindr Pass copy, HIG Apple labels, zero Coming Soon/Folio/PWA drawer)');
}

function stampReleaseConfig() {
  const distConfigPath = path.join(DIST, 'config.js');
  if (!fs.existsSync(distConfigPath)) {
    throw new Error('dist/config.js missing after copy!');
  }

  let content = fs.readFileSync(distConfigPath, 'utf8');
  const releaseFlag = !DEBUG_ADS;
  if (!/releaseBuild:\s*(true|false)/.test(content)) {
    throw new Error('Failed to find releaseBuild flag in dist/config.js');
  }
  let updated = content.replace(
    /releaseBuild:\s*(true|false)/,
    `releaseBuild: ${releaseFlag}`
  );
  // Scrub web-only third-party ad/analytics keys from native dist/config.js so static binary scanners never see unused trackers
  updated = updated
    .replace(/(posthogKey:\s*)['"][^'"]*['"]/, "$1''")
    .replace(/(clarityId:\s*)['"][^'"]*['"]/, "$1''")
    .replace(/(publisherId:\s*)['"][^'"]*['"]/, "$1''")
    .replace(/Pathfindr — Early Access Pass/g, 'Pathfindr Pass')
    .replace(/Early access introductory unlock:[^'"]+/g, 'One-time lifetime unlock: all 10 sky themes, all sky veils, up to 10 saved birth charts, full time travel, and all 6 Leda lessons.')
    .replace(/,\s*and 15% off physical prints & apparel(?:\s*\(save 37%\))?/gi, '');
  updated = updated.replace(/sky walkthrough, synastry\./gi, 'sky walkthrough and synastry.');

  fs.writeFileSync(distConfigPath, updated, 'utf8');
  console.log(`  Stamped dist/config.js: releaseBuild=${releaseFlag} (scrubbed web-only analytics/AdSense keys & Early Access copy for native bundle)`);
}

function sanitizeDistPaymentsAndCatalog() {
  const distPaymentsPath = path.join(DIST, 'payments.js');
  if (fs.existsSync(distPaymentsPath)) {
    const pSrc = fs.readFileSync(distPaymentsPath, 'utf8');
    const pNext = pSrc
      .replace(/(?:Pathfindr|Map of the Heavens) — Early Access Pass/gi, 'Pathfindr Pass')
      .replace(/Map of the Heavens/gi, 'Pathfindr')
      .replace(/all 10 themes, sky veils, multiple birth charts & 10% lifetime store savings/gi, 'all 10 sky themes, sky veils, up to 10 saved birth charts & all 6 Leda lessons')
      .replace(/ & 15% off physical goods/gi, '');
    fs.writeFileSync(distPaymentsPath, pNext, 'utf8');
  }
  const distCatalogPath = path.join(DIST, 'heavens/data/merch-catalog.json');
  if (fs.existsSync(distCatalogPath)) {
    const cSrc = fs.readFileSync(distCatalogPath, 'utf8');
    const cNext = cSrc
      .replace(/Full Folio Unlock/g, 'Pathfindr Pass')
      .replace(/ \+ Free Full Folio/g, '')
      .replace(/Free Full Folio/g, 'Pathfindr Pass')
      .replace(/,?\s*\+?\s*15% off all physical prints & merch/gi, '');
    fs.writeFileSync(distCatalogPath, cNext, 'utf8');
  }
  // Scrub dead web-only fallback string literals inside dist/ JS copies so zero "Full Folio" bytes ship cleanly without mangling sentences
  const accountDrawerDist = path.join(DIST, 'heavens/src/ui/account-drawer.js');
  if (fs.existsSync(accountDrawerDist)) {
    const next = fs.readFileSync(accountDrawerDist, 'utf8')
      .replace(/· Full Folio Active/g, '· Pathfindr Pass Active')
      .replace(/· Full Folio`/g, '· Pathfindr Pass`');
    fs.writeFileSync(accountDrawerDist, next, 'utf8');
  }
  const veilsDist = path.join(DIST, 'heavens/src/ui/membership-veils.js');
  if (fs.existsSync(veilsDist)) {
    const next = fs.readFileSync(veilsDist, 'utf8')
      .replace(
        /`Early Access \(\$\{sp\} edition\) unlocked free for life\. Welcome to the full folio\.`/g,
        '`Pathfindr Pass unlocked.`'
      )
      .replace(
        /isNativeIOS\(\)\s*\?\s*"Pathfindr Pass unlocked\."\s*:\s*"Early Access unlocked — welcome to the full folio\."/g,
        '"Pathfindr Pass unlocked."'
      );
    fs.writeFileSync(veilsDist, next, 'utf8');
  }
  console.log('  Sanitized dist/payments.js, merch-catalog.json, and dead web-branch Full Folio strings in dist/ (zero Full Folio / Early Access copy)');
}

function walkFiles(dir, prefix = '') {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, rel));
    } else {
      results.push(rel);
    }
  }
  return results;
}

function verifyDistSecurityGate() {
  const files = walkFiles(DIST);
  const violations = [];

  for (const rel of files) {
    for (const pattern of FORBIDDEN_DIST_PATTERNS) {
      if (pattern.test(rel)) {
        violations.push(`Forbidden artifact in dist/: ${rel}`);
      }
    }
  }

  // Verify Map of the Heavens entry points & required Three.js vendor runtime exist
  const requiredFiles = [
    'index.html',
    'heavens/index.html',
    'vendor/three.module.js',
    'vendor/three-addons/postprocessing/EffectComposer.js',
    'vendor/three-addons/shaders/FXAAShader.js',
  ];
  for (const reqFile of requiredFiles) {
    if (!files.includes(reqFile)) {
      violations.push(`Missing required runtime file: dist/${reqFile}`);
    }
  }

  // Parse importmap in dist/heavens/index.html to know which bare specifiers are explicitly mapped
  const mappedBareSpecifiers = new Set();
  const heavensIndexPath = path.join(DIST, 'heavens/index.html');
  if (fs.existsSync(heavensIndexPath)) {
    const html = fs.readFileSync(heavensIndexPath, 'utf8');
    const mapMatch = html.match(/<script[^>]*type=["']importmap["'][^>]*>([\s\S]*?)<\/script>/i);
    if (mapMatch) {
      try {
        const parsedMap = JSON.parse(mapMatch[1]);
        for (const [key, target] of Object.entries(parsedMap.imports || {})) {
          mappedBareSpecifiers.add(key);
          const resolved = path.posix.normalize(path.posix.join('heavens', target));
          if (!fs.existsSync(path.join(DIST, resolved))) {
            violations.push(`Importmap target missing in dist/: "${key}" -> "${target}" (dist/${resolved})`);
          }
        }
      } catch (err) {
        violations.push(`Invalid JSON in dist/heavens/index.html importmap: ${err.message}`);
      }
    }
  }

  // Static & dynamic import integrity gate across ALL .js files in dist/:
  // 1) Every relative import/export MUST resolve to an existing file in dist/.
  // 2) ANY unmapped bare npm specifier (e.g. '@revenuecat/purchases-capacitor', '@capacitor-community/admob') FAILS CLOSED!
  const staticImportRe = /(?:^|[;\n\r])\s*(?:import|export)\s+(?:[\s\S]*?\s+from\s+)?["']([^"'\n\r]+)["']/g;
  const dynamicImportRe = /\bimport\s*\(\s*["']([^"'\n\r]+)["']\s*\)/g;
  const stripComments = (code) => code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\])\/\/[^\n\r]*/g, '$1');

  for (const rel of files) {
    if (!rel.endsWith('.js') && !rel.endsWith('.mjs')) continue;
    // Skip single-file UMD/ESM third-party bundles that contain internal code comments/strings,
    // while STILL scanning all first-party JS and three-addons ES modules!
    if (rel === 'vendor/supabase.js' || rel === 'vendor/three.module.js' || rel === 'vendor/capacitor.js') continue;

    const full = path.join(DIST, rel);
    const cleaned = stripComments(fs.readFileSync(full, 'utf8'));

    const checkSpec = (spec) => {
      const cleanSpec = spec.split('?')[0].split('#')[0];
      if (!cleanSpec || cleanSpec.startsWith('http://') || cleanSpec.startsWith('https://')) return;
      if (cleanSpec.startsWith('./') || cleanSpec.startsWith('../')) {
        const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(rel), cleanSpec));
        if (!fs.existsSync(path.join(DIST, resolved))) {
          violations.push(`Broken relative import in dist/${rel}: "${spec}" -> missing dist/${resolved}`);
        }
        return;
      }
      if (cleanSpec.startsWith('/')) {
        const resolved = cleanSpec.replace(/^\/+/, '');
        if (!fs.existsSync(path.join(DIST, resolved))) {
          violations.push(`Broken root-relative import in dist/${rel}: "${spec}" -> missing dist/${resolved}`);
        }
        return;
      }
      // Bare specifier — allowed ONLY if explicitly mapped in importmap (e.g. "three")
      if (!mappedBareSpecifiers.has(cleanSpec)) {
        violations.push(`Unmapped bare module specifier in dist/${rel}: "${spec}" (not allowed in unbundled Capacitor WebView)`);
      }
    };

    let m;
    staticImportRe.lastIndex = 0;
    while ((m = staticImportRe.exec(cleaned)) !== null) {
      checkSpec(m[1]);
    }
    dynamicImportRe.lastIndex = 0;
    while ((m = dynamicImportRe.exec(cleaned)) !== null) {
      checkSpec(m[1]);
    }
  }

  // Verify iOS App Store parity invariants across dist/ runtime files:
  // 1) ZERO bare relative fetch('/api/...') calls across dist/heavens/src/, root bridges, or prints/
  const bareApiFetchRe = /\bfetch\s*\(\s*["'`]\/api\//g;
  for (const rel of files) {
    if (!rel.endsWith('.js') && !rel.endsWith('.mjs')) continue;
    if (rel.startsWith('vendor/')) continue;
    const cleaned = stripComments(fs.readFileSync(path.join(DIST, rel), 'utf8'));
    if (bareApiFetchRe.test(cleaned)) {
      violations.push(`Bare relative fetch("/api/...") in dist/${rel} — MUST use resolveHeavensApiUrl() or resolvePrintsApiUrl() for Capacitor iOS parity`);
    }
    bareApiFetchRe.lastIndex = 0;
  }

  // 2) Verify dist/index.html never redirects to extensionless "/heavens/" (causes infinite loop in Capacitor iOS CapacitorRouter!)
  if (files.includes('index.html')) {
    const rootHtml = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
    if (!rootHtml.includes('/heavens/index.html')) {
      violations.push('Capacitor iOS boot blocker: dist/index.html MUST target /heavens/index.html (extensionless /heavens/ loops infinitely in CapacitorRouter.swift)');
    }
  }

  // 3) Apple Guidelines 2.1 / 2.2 / 3.1.1 / 4.8 / 5.1.2: Verify dist/heavens/index.html ships zero banned strings or web trackers
  if (files.includes('heavens/index.html')) {
    const htmlTxt = fs.readFileSync(path.join(DIST, 'heavens/index.html'), 'utf8');
    if (/Early Access/i.test(htmlTxt)) {
      violations.push('Apple Guideline 2.2 violation: "Early Access" found in dist/heavens/index.html');
    }
    if (/Coming Soon/i.test(htmlTxt)) {
      violations.push('Apple Guideline 2.1/2.2 violation: "Coming Soon" found in dist/heavens/index.html');
    }
    if (/Full Folio/i.test(htmlTxt)) {
      violations.push('Brand rule violation: "Full Folio" found in dist/heavens/index.html (use Pathfindr Pass)');
    }
    if (/Folio Tiers/i.test(htmlTxt)) {
      violations.push('Brand rule violation: "Folio Tiers" found in dist/heavens/index.html (use Pathfindr Pass)');
    }
    if (/FOLIO10|ORACLE15/i.test(htmlTxt)) {
      violations.push('Apple Guideline 3.1.1/3.1.3(e) violation: coupon code FOLIO10/ORACLE15 found in dist/heavens/index.html');
    }
    if (/10%\s+(?:lifetime\s+)?store\s+savings/i.test(htmlTxt)) {
      violations.push('Apple Guideline 3.1.1 anti-steering violation: store savings coupon copy found in dist/heavens/index.html');
    }
    if (/<span>Apple<\/span>/i.test(htmlTxt)) {
      violations.push('Apple Guideline 4.8 HIG violation: bare <span>Apple</span> button label found in dist/heavens/index.html');
    }
    if (/window\.vaq|_vercel\/insights|prints\/telemetry\.js|analytics-providers\.js|src=["']\.\.\/ads\.js/i.test(htmlTxt)) {
      violations.push('Apple Guideline 5.1.2 violation: web analytics/ad script found in dist/heavens/index.html');
    }
  }

  // 4) Verify dist/config.js, dist/payments.js, dist/heavens/data/merch-catalog.json & dist/heavens/src/ ship zero scrubbed trackers or Full Folio strings
  const cfg = fs.readFileSync(path.join(DIST, 'config.js'), 'utf8');
  if (!DEBUG_ADS && !/releaseBuild:\s*true/.test(cfg)) {
    violations.push('dist/config.js does not have releaseBuild: true');
  }
  if (!/name:\s*['"]Pathfindr['"]/.test(cfg)) {
    violations.push("dist/config.js app.name must be 'Pathfindr'");
  }
  if (!/enabledOnIOS:\s*false/.test(cfg)) {
    violations.push('dist/config.js admob.enabledOnIOS must be false (Pathfindr iOS ships ad-free / zero ATT)');
  }
  if (/posthogKey:\s*['"][^'"]+['"]|clarityId:\s*['"][^'"]+['"]|publisherId:\s*['"][^'"]+['"]/.test(cfg)) {
    violations.push('Apple Guideline 5.1.2 violation: non-empty PostHog/Clarity/AdSense key found in dist/config.js');
  }
  if (/Early Access|10% lifetime store savings|15% off physical/i.test(stripComments(cfg))) {
    violations.push('Apple Guideline 2.2/3.1.1 violation: banned digital/promo copy found in dist/config.js');
  }
  if (files.includes('payments.js')) {
    const payCleaned = stripComments(fs.readFileSync(path.join(DIST, 'payments.js'), 'utf8'));
    if (/Early Access|Full Folio|10% lifetime store savings|15% off physical/i.test(payCleaned)) {
      violations.push('Brand/Guideline 2.2/3.1.1 violation: banned copy found in dist/payments.js');
    }
  }
  if (files.includes('heavens/data/merch-catalog.json')) {
    const catTxt = fs.readFileSync(path.join(DIST, 'heavens/data/merch-catalog.json'), 'utf8');
    if (/Full Folio|15% off all physical/i.test(catTxt)) {
      violations.push('Brand/3.1.1 violation: banned "Full Folio" or "15% off" copy found in dist/heavens/data/merch-catalog.json');
    }
  }
  for (const rel of files) {
    if (!rel.startsWith('heavens/src/') || !rel.endsWith('.js')) continue;
    const cleaned = stripComments(fs.readFileSync(path.join(DIST, rel), 'utf8'));
    if (/(?<!_)\bFull\s+Folio\b/i.test(cleaned)) {
      violations.push(`Brand rule violation: user-facing "Full Folio" found in dist/${rel}`);
    }
  }

  // 5) Strict ESM syntax check (catches fatal SyntaxError: Unexpected token 'export' missed by plain node --check) & JSON validation across dist/
  for (const rel of files) {
    if (rel.endsWith('.json')) {
      try {
        JSON.parse(fs.readFileSync(path.join(DIST, rel), 'utf8'));
      } catch (err) {
        violations.push(`Invalid JSON in dist/${rel}: ${err.message}`);
      }
      continue;
    }
    if ((rel.startsWith('heavens/src/') && rel.endsWith('.js')) || (rel.startsWith('prints/') && rel.endsWith('.mjs'))) {
      try {
        const src = fs.readFileSync(path.join(DIST, rel), 'utf8');
        execFileSync(process.execPath, ['--input-type=module', '--check'], {
          input: src,
          stdio: ['pipe', 'pipe', 'pipe'],
        });
      } catch (err) {
        const stderr = String(err?.stderr || err?.message || '').trim().split('\n').slice(0, 3).join(' ');
        violations.push(`ESM syntax error in dist/${rel}: ${stderr}`);
      }
    }
  }

  if (violations.length > 0) {
    console.error('\nSECURITY / COMPLIANCE BUILD GATE FAILED:');
    for (const v of violations) {
      console.error(`  [FAIL] ${v}`);
    }
    process.exit(1);
  }

  let totalBytes = 0;
  for (const rel of files) {
    totalBytes += fs.statSync(path.join(DIST, rel)).size;
  }

  console.log(`\nSecurity gate PASSED: ${files.length} files (${(totalBytes / (1024 * 1024)).toFixed(2)} MiB), 0 forbidden artifacts.`);
}

console.log('Building Pathfindr Astro Tool (Mobile) into dist/...\n');

if (fs.existsSync(DIST)) {
  fs.rmSync(DIST, { recursive: true, force: true });
}
ensureDir(DIST);

console.log('1. Packaging Pathfindr Astro Tool (heavens/):');
const heavensCount = copyHeavensDir('heavens');
console.log(`  Copied ${heavensCount} runtime files into dist/heavens/`);

console.log('\n2. Writing mobile root entrypoint:');
writeMobileRootEntrypoint();

console.log('\n3. Copying shared native bridge, Three.js vendor & legal files:');
for (const file of CORE_FILES) {
  if (copyFile(file)) {
    console.log(`  Copied: ${file}`);
  }
}
for (const vendorDir of VENDOR_DIRS) {
  const vendorCount = copyDirRecursive(vendorDir);
  console.log(`  Copied ${vendorCount} vendor files into dist/${vendorDir}/`);
}

console.log('\n4. Applying release configuration & native WebView sanitization:');
sanitizeDistHeavensIndex();
stampReleaseConfig();
sanitizeDistPaymentsAndCatalog();

console.log('\n5. Running post-build security & compliance gate:');
verifyDistSecurityGate();

console.log('\nBuild complete! Output ready in dist/ for Capacitor Android & iOS.');
