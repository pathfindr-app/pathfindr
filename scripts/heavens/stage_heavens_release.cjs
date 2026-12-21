#!/usr/bin/env node
/**
 * Safe Zero-Regression Production Staging Script for Map of the Heavens (/heavens/)
 * =================================================================================
 * 1. Fetches the complete live file manifest (with SHA-1 UIDs) of the CURRENT
 *    production deployment on Vercel (`www.pathfindr.world`).
 * 2. Reconstructs a 100% byte-identical snapshot of EVERY existing production file
 *    (game, homepage, /prints storefront, /api/* functions, prints/server/*, vercel.json)
 *    matching against local files by SHA-1 first and downloading any newer/missing
 *    production files directly from Vercel's v7 deployment-files API.
 * 3. Verifies EVERY existing production file's SHA-1 matches live production byte-for-byte.
 * 4. Overlays ONLY the clean static public assets of `heavens/` into `public/heavens/`
 *    (excluding `qa/`, `tests/`, `REVIEW.md`, `NOTES_BACKLOG.md`).
 * 5. Verifies zero private files (`server`, `launch`, `.env*`, `.vercel`) exist inside `public/`.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '../..');
const TEAM_ID = 'team_fptUQFiIyAloFOhREMxZieJV';
const PROJECT_ID = 'prj_pfRpovzCrM4HQZ7OmZqPmIa1z7he';
const PROJECT_NAME = 'pathfindralpha';
const POSITIONAL_ARGS = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
const RAW_DEPLOYMENT_ARG = POSITIONAL_ARGS[0] || 'auto';
const OUT_DIR = path.resolve(POSITIONAL_ARGS[1] || path.join(os.tmpdir(), 'pathfindr-heavens-release'));

function sha1Buf(buf) {
  return crypto.createHash('sha1').update(buf).digest('hex');
}

function sha1File(p) {
  return sha1Buf(fs.readFileSync(p));
}

function readAuthJsonToken() {
  const candidates = [
    process.env.APPDATA ? path.join(process.env.APPDATA, 'com.vercel.cli', 'Data', 'auth.json') : null,
    process.env.APPDATA ? path.join(process.env.APPDATA, 'com.vercel.cli', 'auth.json') : null,
    path.join(os.homedir(), 'AppData', 'Roaming', 'com.vercel.cli', 'Data', 'auth.json'),
    path.join(os.homedir(), 'AppData', 'Local', 'com.vercel.cli', 'Data', 'auth.json'),
    path.join(os.homedir(), 'Library/Application Support/com.vercel.cli/auth.json'),
    path.join(os.homedir(), '.local/share/com.vercel.cli/auth.json'),
    path.join(os.homedir(), '.config/com.vercel.cli/auth.json'),
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const data = JSON.parse(fs.readFileSync(p, 'utf8'));
      if (data.token) return data.token.trim();
    }
  }
  return '';
}

function refreshVercelCliAuth() {
  const bin = process.platform === 'win32' ? 'vercel.cmd' : 'vercel';
  require('node:child_process').execFileSync(bin, ['whoami'], {
    stdio: 'ignore',
    shell: process.platform === 'win32',
  });
}

function getVercelToken() {
  if (process.env.VERCEL_TOKEN) return process.env.VERCEL_TOKEN.trim();
  const tok = readAuthJsonToken();
  if (tok) return tok;
  try {
    refreshVercelCliAuth();
  } catch {}
  const refreshed = readAuthJsonToken();
  if (refreshed) return refreshed;
  throw new Error('Could not locate Vercel CLI auth token.');
}

async function resolveLatestProdDeploymentId(token) {
  const data = await vercelGetJson(
    `/v6/deployments?projectId=${PROJECT_ID}&target=production&state=READY&limit=1`,
    token
  );
  const uid = data?.deployments?.[0]?.uid;
  if (!uid) throw new Error('Could not resolve current READY production deployment ID from Vercel.');
  return uid;
}

function patchPermissionsPolicyInVercelConfig(prodCfg) {
  const targetPolicy = 'geolocation=(self), camera=(self), microphone=()';
  const cfg = JSON.parse(JSON.stringify(prodCfg || {}));
  let updated = false;

  if (Array.isArray(cfg.routes)) {
    const catchAll = cfg.routes.find((r) => r && r.headers && (r.src === '/(.*)' || r.continue));
    if (catchAll) {
      catchAll.headers['Permissions-Policy'] = targetPolicy;
      updated = true;
    } else {
      cfg.routes.unshift({
        src: '/(.*)',
        headers: {
          'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'strict-origin-when-cross-origin',
          'Permissions-Policy': targetPolicy,
        },
        continue: true,
      });
      updated = true;
    }

    // Ensure Heavens HTML/JS/MJS/CSS/JSON + sw.js always revalidate on every deploy
    const revalidateHeader = { 'Cache-Control': 'public, max-age=0, must-revalidate' };
    const revalidateRoutes = [
      { src: '^/heavens/?$', headers: revalidateHeader, continue: true },
      { src: '^/heavens/sw\\.js$', headers: revalidateHeader, continue: true },
      { src: '^/heavens/(.*\\.(?:html|js|mjs|css|json))$', headers: revalidateHeader, continue: true },
    ];
    for (let i = revalidateRoutes.length - 1; i >= 0; i--) {
      const rr = revalidateRoutes[i];
      const existing = cfg.routes.find((r) => r && r.src === rr.src && r.continue);
      if (existing) {
        existing.headers = { ...(existing.headers || {}), ...revalidateHeader };
      } else {
        cfg.routes.splice(1, 0, { src: rr.src, headers: { ...revalidateHeader }, continue: true });
      }
    }
    const rootRoute = cfg.routes.find((r) => r && r.src === '^/$');
    if (rootRoute) {
      rootRoute.headers = { ...(rootRoute.headers || {}), ...revalidateHeader };
    }

    // Retire stale /heavens1/ duplicate with clean 308 redirects to /heavens/
    cfg.routes = cfg.routes.filter((r) => !['^/heaven1/?$', '^/heavens1$', '^/heavens1/?$', '^/heavens1/$', '^/heavens1/(.+)$'].includes(r?.src));
    const heavenRedirectIdx = cfg.routes.findIndex((r) => r && r.src === '^/heaven/?$');
    const insertAt = heavenRedirectIdx >= 0 ? heavenRedirectIdx + 1 : 1;
    cfg.routes.splice(
      insertAt,
      0,
      { src: '^/heaven1/?$', status: 308, headers: { Location: '/heavens/' } },
      { src: '^/heavens1/?$', status: 308, headers: { Location: '/heavens/' } },
      { src: '^/heavens1/(.+)$', status: 308, headers: { Location: '/heavens/$1' } }
    );
  } else {
    if (!Array.isArray(cfg.headers)) cfg.headers = [];
    const rootRule = cfg.headers.find((h) => h && (h.source === '/(.*)' || h.source === '/:path*') && Array.isArray(h.headers));
    if (rootRule) {
      const existing = rootRule.headers.find((kv) => String(kv.key).toLowerCase() === 'permissions-policy');
      if (existing) existing.value = targetPolicy;
      else rootRule.headers.push({ key: 'Permissions-Policy', value: targetPolicy });
      updated = true;
    } else {
      cfg.headers.push({
        source: '/(.*)',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: targetPolicy },
        ],
      });
      updated = true;
    }
  }

  if (!updated) throw new Error('Failed updating Permissions-Policy in vercel.json');
  return cfg;
}

async function vercelGetJson(urlPath, token) {
  const sep = urlPath.includes('?') ? '&' : '?';
  const url = `https://api.vercel.com${urlPath}${sep}teamId=${TEAM_ID}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(`Vercel API ${res.status} on ${urlPath}: ${await res.text()}`);
  }
  return res.json();
}

async function downloadDeploymentFile(deploymentId, uid, token) {
  const cacheDir = path.join(os.tmpdir(), 'pathfindr-vercel-cache');
  fs.mkdirSync(cacheDir, { recursive: true });
  const cachePath = path.join(cacheDir, uid);
  if (fs.existsSync(cachePath)) {
    const buf = fs.readFileSync(cachePath);
    if (sha1Buf(buf) === uid) return buf;
  }

  const url = `https://api.vercel.com/v7/deployments/${deploymentId}/files/${uid}?teamId=${TEAM_ID}`;
  let lastErr;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const ct = res.headers.get('content-type') || '';
      let buf;
      if (ct.includes('application/json')) {
        const json = await res.json();
        if (typeof json.data === 'string') {
          buf = Buffer.from(json.data, 'base64');
        } else {
          throw new Error(`Unexpected JSON payload: ${Object.keys(json).join(',')}`);
        }
      } else {
        buf = Buffer.from(await res.arrayBuffer());
      }
      if (sha1Buf(buf) !== uid) {
        throw new Error(`SHA-1 mismatch`);
      }
      fs.writeFileSync(cachePath, buf);
      return buf;
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }
  throw new Error(`Failed downloading uid=${uid} after 5 attempts: ${lastErr?.message || lastErr}`);
}

function flattenTree(nodes, prefix = '') {
  const files = [];
  for (const node of nodes || []) {
    const rel = prefix ? `${prefix}/${node.name}` : node.name;
    if (node.type === 'directory') {
      files.push(...flattenTree(node.children, rel));
    } else if (node.type === 'file') {
      files.push({ rel, uid: node.uid, mode: node.mode });
    }
  }
  return files;
}

function buildLocalShaIndex() {
  const index = new Map();
  // 1. Index existing baseline snapshot if present
  const baselinePath = path.join(ROOT, 'prints/launch/production-baseline.json');
  if (fs.existsSync(baselinePath)) {
    const b = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
    for (const [, hash, source] of b.sourceFiles || []) {
      const abs = path.resolve(ROOT, source);
      if (!index.has(hash) && fs.existsSync(abs)) {
        try {
          if (sha1File(abs) === hash) index.set(hash, abs);
        } catch {}
      }
    }
  }
  // 2. Index workspace + /tmp/pathfindr-* staging directories for quick local SHA-1 hits (safe read-only)
  const scanRoots = [
    'api', 'engine', 'prints', 'vendor', 'data', 'assets', 'public', 'sounds', 'Music', 'output/maui-memories-carousel-v1',
  ];
  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.name === 'node_modules' || ent.name === '.git' || ent.name === '.vercel') continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        walk(full);
      } else if (ent.isFile()) {
        try {
          const st = fs.statSync(full);
          if (st.size > 30 * 1024 * 1024) continue;
          const h = sha1File(full);
          if (!index.has(h)) index.set(h, full);
        } catch {}
      }
    }
  }
  for (const r of scanRoots) walk(path.join(ROOT, r));
  // Also scan existing temp pathfindr-* baseline/stage folders (excluding OUT_DIR)
  const tmpRoots = Array.from(new Set([os.tmpdir(), process.platform !== 'win32' ? '/tmp' : null].filter(Boolean)));
  for (const tmpRoot of tmpRoots) {
    try {
      for (const ent of fs.readdirSync(tmpRoot, { withFileTypes: true })) {
        if (ent.isDirectory() && ent.name.startsWith('pathfindr-')) {
          const full = path.join(tmpRoot, ent.name);
          if (path.resolve(full) !== OUT_DIR) walk(full);
        }
      }
    } catch {}
  }
  // Also root-level files
  for (const ent of fs.readdirSync(ROOT, { withFileTypes: true })) {
    if (ent.isFile()) {
      const full = path.join(ROOT, ent.name);
      try {
        const st = fs.statSync(full);
        if (st.size <= 30 * 1024 * 1024) {
          const h = sha1File(full);
          if (!index.has(h)) index.set(h, full);
        }
      } catch {}
    }
  }
  return index;
}

function copyHeavensPublic(destHeavensDir, publicSubPrefix = 'heavens/') {
  const srcRoot = path.join(ROOT, 'heavens');
  const copied = [];

  function copyFileRel(relPath) {
    const src = path.join(srcRoot, relPath);
    const dst = path.join(destHeavensDir, relPath);
    if (!fs.existsSync(src)) throw new Error(`Missing heavens public asset: ${src}`);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
    copied.push(`${publicSubPrefix}${relPath}`);
  }

  function copyDirRel(relDir) {
    const absDir = path.join(srcRoot, relDir);
    if (!fs.existsSync(absDir)) throw new Error(`Missing heavens dir: ${absDir}`);
    for (const ent of fs.readdirSync(absDir, { withFileTypes: true })) {
      if (ent.name.startsWith('.')) continue;
      const childRel = path.posix.join(relDir, ent.name);
      if (ent.isDirectory()) {
        copyDirRel(childRel);
      } else if (ent.isFile()) {
        copyFileRel(childRel);
      }
    }
  }

  copyFileRel('index.html');
  if (fs.existsSync(path.join(srcRoot, 'heavens1.html'))) copyFileRel('heavens1.html');
  copyFileRel('styles.css');
  for (const ent of fs.readdirSync(srcRoot, { withFileTypes: true })) {
    if (ent.isFile() && ent.name.endsWith('.css') && ent.name !== 'styles.css') {
      copyFileRel(ent.name);
    }
  }
  if (fs.existsSync(path.join(srcRoot, 'manifest.json'))) copyFileRel('manifest.json');
  if (fs.existsSync(path.join(srcRoot, 'sw.js'))) copyFileRel('sw.js');
  copyDirRel('src');
  copyDirRel('data');
  copyDirRel('assets');
  return copied;
}

async function main() {
  let token = getVercelToken();
  let deploymentId = RAW_DEPLOYMENT_ARG;
  if (!deploymentId || deploymentId === 'auto' || deploymentId === 'latest') {
    try {
      deploymentId = await resolveLatestProdDeploymentId(token);
    } catch (err) {
      if (/403|401|invalidToken/i.test(String(err?.message || ''))) {
        refreshVercelCliAuth();
        token = getVercelToken();
        deploymentId = await resolveLatestProdDeploymentId(token);
      } else {
        throw err;
      }
    }
  }
  const DEPLOYMENT_ID = deploymentId;
  console.log(`[stage] Fetching live production file tree for ${DEPLOYMENT_ID}...`);
  let tree;
  try {
    tree = await vercelGetJson(`/v6/deployments/${DEPLOYMENT_ID}/files`, token);
  } catch (err) {
    if (/403|401|invalidToken/i.test(String(err?.message || ''))) {
      refreshVercelCliAuth();
      token = getVercelToken();
      tree = await vercelGetJson(`/v6/deployments/${DEPLOYMENT_ID}/files`, token);
    } else {
      throw err;
    }
  }
  const srcNode = tree.find((n) => n.name === 'src' && n.type === 'directory');
  if (!srcNode) throw new Error('Deployment file tree missing top-level "src" directory.');
  const prodFiles = flattenTree(srcNode.children, '');
  console.log(`[stage] Live production has ${prodFiles.length} source files.`);

  // Auto-detect whether live deployment serves static output from `public/` or root `.`
  const relSet = new Set(prodFiles.map((f) => f.rel));
  const usesPublicRoot = relSet.has('public/index.html') && relSet.has('public/prints/index.html');
  const webPrefix = usesPublicRoot ? 'public/' : '';
  const heavensPrefix = `${webPrefix}heavens/`;
  console.log(`[stage] Live serving root: ${usesPublicRoot ? 'public/' : '.'}`);

  // Sanity-check key production invariants
  for (const must of [
    'vercel.json',
    `${webPrefix}index.html`,
    `${webPrefix}prints/index.html`,
    `${webPrefix}vendor/three.module.js`,
    'api/prints.js',
    'api/print-webhook.js',
  ]) {
    if (!relSet.has(must)) throw new Error(`Live production snapshot missing expected file: ${must}`);
  }

  const localIndex = buildLocalShaIndex();
  console.log(`[stage] Indexed ${localIndex.size} local files by SHA-1.`);

  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  let fromLocal = 0;
  let fromVercel = 0;
  const toDownload = [];

  for (const f of prodFiles) {
    if (path.isAbsolute(f.rel) || f.rel.split('/').includes('..')) {
      throw new Error(`Unsafe path in production manifest: ${f.rel}`);
    }
    const dest = path.join(OUT_DIR, f.rel);
    const localHit = localIndex.get(f.uid);
    if (localHit) {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(localHit, dest);
      fromLocal++;
    } else {
      toDownload.push(f);
    }
  }

  console.log(`[stage] Matched ${fromLocal} files locally; downloading ${toDownload.length} files from Vercel...`);

  // Download missing/newer production files with polite concurrency = 4
  const CONCURRENCY = 4;
  let cursor = 0;
  async function worker() {
    while (cursor < toDownload.length) {
      const f = toDownload[cursor++];
      const buf = await downloadDeploymentFile(DEPLOYMENT_ID, f.uid, token);
      const gotSha = sha1Buf(buf);
      if (gotSha !== f.uid) {
        throw new Error(`SHA-1 mismatch downloading ${f.rel}: expected ${f.uid}, got ${gotSha}`);
      }
      const dest = path.join(OUT_DIR, f.rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, buf);
      fromVercel++;
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, Math.max(1, toDownload.length)) }, worker));

  // Verify 100% SHA-1 match of ALL existing production files before overlaying heavens/
  for (const f of prodFiles) {
    const dest = path.join(OUT_DIR, f.rel);
    if (sha1File(dest) !== f.uid) {
      throw new Error(`Existing production file failed SHA-1 verification: ${f.rel}`);
    }
  }
  console.log(`[stage] Verified ALL ${prodFiles.length} live production files byte-for-byte (${fromLocal} local, ${fromVercel} downloaded).`);

  // Overlay ONLY ${heavensPrefix}** (and optional launch commerce/auth/legal files or merged vercel.json when requested)
  const withLaunchCommerce = process.argv.includes('--with-launch-commerce');
  const withVercelJson = process.argv.includes('--with-vercel-json') || process.argv.includes('--allow-vercel-json');
  const withPrivacy = process.argv.includes('--with-privacy') || withVercelJson;
  const heavensDest = path.join(OUT_DIR, `${webPrefix}heavens`);
  fs.rmSync(heavensDest, { recursive: true, force: true });
  const heavensCopied = copyHeavensPublic(heavensDest, heavensPrefix);
  console.log(`[stage] Overlaid ${heavensCopied.length} static heavens/ files into ${heavensPrefix}.`);

  const allowedAltered = new Set();
  if (withVercelJson) {
    const dstVercel = path.join(OUT_DIR, 'vercel.json');
    if (!fs.existsSync(dstVercel)) throw new Error(`Missing production vercel.json in stage: ${dstVercel}`);
    const prodCfg = JSON.parse(fs.readFileSync(dstVercel, 'utf8'));
    const patchedCfg = patchPermissionsPolicyInVercelConfig(prodCfg);
    fs.writeFileSync(dstVercel, JSON.stringify(patchedCfg, null, 2) + '\n');
    allowedAltered.add('vercel.json');
    console.log(`[stage] Patched Permissions-Policy cleanly inside live production vercel.json (preserved outputDirectory/env/functions/routes/headers).`);
  }
  if (withPrivacy && !withLaunchCommerce) {
    const srcPriv = path.join(ROOT, 'website/privacy.html');
    const privRel = `${webPrefix}website/privacy.html`;
    const dstPriv = path.join(OUT_DIR, privRel);
    if (!fs.existsSync(srcPriv)) throw new Error(`Missing website/privacy.html: ${srcPriv}`);
    fs.mkdirSync(path.dirname(dstPriv), { recursive: true });
    fs.copyFileSync(srcPriv, dstPriv);
    allowedAltered.add(privRel);
    console.log(`[stage] Overlaid ${privRel} (Sky Sight on-device sensor disclosure).`);
  }
  if (withLaunchCommerce) {
    const launchOverlays = [
      ['api/prints.js', 'api/prints.js'],
      ['prints/server/commerce.cjs', 'prints/server/commerce.cjs'],
      ['prints/server/supplier-catalog.cjs', 'prints/server/supplier-catalog.cjs'],
      ['config.js', `${webPrefix}config.js`],
      ['auth.js', `${webPrefix}auth.js`],
      ['payments.js', `${webPrefix}payments.js`],
      ['ads.js', `${webPrefix}ads.js`],
      ['vendor/supabase.js', `${webPrefix}vendor/supabase.js`],
      ['vendor/capacitor.js', `${webPrefix}vendor/capacitor.js`],
      ['website/privacy.html', `${webPrefix}website/privacy.html`],
      ['website/terms.html', `${webPrefix}website/terms.html`],
      ['website/styles.css', `${webPrefix}website/styles.css`],
    ];
    for (const [srcRel, dstRel] of launchOverlays) {
      const srcAbs = path.join(ROOT, srcRel);
      const dstAbs = path.join(OUT_DIR, dstRel);
      if (!fs.existsSync(srcAbs)) throw new Error(`Missing launch overlay source: ${srcRel}`);
      fs.mkdirSync(path.dirname(dstAbs), { recursive: true });
      fs.copyFileSync(srcAbs, dstAbs);
      allowedAltered.add(dstRel);
    }
    console.log(`[stage] Overlaid ${launchOverlays.length} launch commerce/auth/legal files.`);
  }

  // Re-verify ALL existing non-overlaid production files remained untouched!
  for (const f of prodFiles) {
    if (f.rel.startsWith(heavensPrefix) || allowedAltered.has(f.rel)) continue;
    const dest = path.join(OUT_DIR, f.rel);
    if (sha1File(dest) !== f.uid) {
      throw new Error(`Non-overlaid production file altered: ${f.rel}`);
    }
  }

  // Verify zero private directories/files leaked into public web output!
  function checkPublic(dir) {
    if (!fs.existsSync(dir)) return;
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, item.name);
      if (/^(server|launch|\.env.*|\.vercel)$/.test(item.name)) {
        throw new Error(`Private content in public output: ${p}`);
      }
      if (item.isDirectory()) checkPublic(p);
    }
  }
  checkPublic(heavensDest);
  if (usesPublicRoot) checkPublic(path.join(OUT_DIR, 'public'));

  // Write .vercel/project.json linking to pathfindralpha
  fs.mkdirSync(path.join(OUT_DIR, '.vercel'), { recursive: true });
  fs.writeFileSync(
    path.join(OUT_DIR, '.vercel/project.json'),
    JSON.stringify({ orgId: TEAM_ID, projectId: PROJECT_ID, projectName: PROJECT_NAME })
  );

  console.log(`[stage] SUCCESS! Ready to deploy candidate from ${OUT_DIR}`);
  console.log(`[stage] Live production preserved: ${prodFiles.length} files byte-identical (outside ${heavensPrefix}); added: ${heavensCopied.length} ${heavensPrefix} files.`);
}

main().catch((err) => {
  console.error('[stage] FAILED:', err.message || err);
  process.exit(1);
});
