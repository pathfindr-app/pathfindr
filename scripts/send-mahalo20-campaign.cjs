#!/usr/bin/env node
'use strict';
/**
 * High-deliverability batch sender for the MAHALO20 Maui launch.
 * Defaults to DRY RUN. Supports both sender accounts so each guest hears from
 * the address they already recognize:
 *   - --account uwphoto    (mauiunderwaterphoto@gmail.com via Keychain SMTP)
 *   - --account submerg5d  (submerg5d@gmail.com via Gmail plugin CLI)
 *
 * Usage:
 *   # Send 1 live test email:
 *   node scripts/send-mahalo20-campaign.cjs --test pathfindr.game@gmail.com --last-name Ricketts --send
 *
 *   # Dry-run validate a batch:
 *   node scripts/send-mahalo20-campaign.cjs --csv prints/launch/email-blast-recipients.csv --account uwphoto --limit 125
 *
 *   # Live paced send (randomized 15-30s delay, resumable sent log):
 *   node scripts/send-mahalo20-campaign.cjs --csv prints/launch/email-blast-recipients.csv --account uwphoto --limit 125 --send
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const TEMPLATE = path.resolve(__dirname, '../prints/campaigns/mahalo20-launch/email-christmas-2026.html');
const SUBJECT = 'A custom Maui map from your trip';
const FROM_UWPHOTO = '"Kyle - Maui Underwater Photo" <mauiunderwaterphoto@gmail.com>';
const FROM_UWPHOTO_EMAIL = 'mauiunderwaterphoto@gmail.com';

function arg(flag) {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : null;
}

function buildGreeting(lastName) {
  const clean = String(lastName || '').trim().replace(/[^a-zA-Z\u00C0-\u024Fʻ' -]/g, '');
  if (!clean || clean.length < 3 || /^(unknown|none|n\/a|guest|customer)$/i.test(clean)) {
    return { greeting: 'Aloha!', flagged: true };
  }
  return { greeting: `Aloha ${clean} Ohana!`, flagged: false };
}

function renderHtml(template, { lastName, customerId, account }) {
  const { greeting, flagged } = buildGreeting(lastName);
  const cid = encodeURIComponent(String(customerId || 'test'));
  const utmSource = account === 'submerg5d' ? 'aqua_adventure_email' : 'maui_underwater_photo';
  const footerReason = account === 'submerg5d'
    ? 'You are receiving this because you previously received Maui boat trip photos from Kyle.'
    : 'You are receiving this because you previously received photos from Maui Underwater Photo.';
  const html = template
    .replaceAll('{{greeting}}', greeting)
    .replaceAll('{{customer_id}}', cid)
    .replaceAll('{{utm_source}}', utmSource)
    .replaceAll('{{footer_reason}}', footerReason);
  if (/[—–]/.test(html.replace(/<style[\s\S]*?<\/style>/gi, ''))) {
    throw new Error('Em dash or en dash detected in customer-facing email copy.');
  }
  return { html, greeting, flagged };
}

function buildMime({ from, to, subject, html }) {
  const boundary = 'pf_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  const plain = html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<div class="preheader">[\s\S]*?<\/div>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>|<\/div>|<\/h1>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const msgId = `<pf.${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 10)}@mauiunderwaterphoto.gmail.com>`;
  return [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${subject}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: ${msgId}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="utf-8"',
    '',
    plain,
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="utf-8"',
    '',
    html,
    '',
    `--${boundary}--`,
    '',
  ].join('\r\n');
}

let cachedSmtpPassword = null;
function getSmtpPassword() {
  if (!cachedSmtpPassword) {
    cachedSmtpPassword = execFileSync('security', ['find-generic-password', '-s', 'uwphoto-gmail-password', '-w'], { encoding: 'utf8' }).trim();
    if (!cachedSmtpPassword || cachedSmtpPassword.length < 12) throw new Error('Keychain lookup for uwphoto-gmail-password failed.');
  }
  return cachedSmtpPassword;
}

function sendViaUwphotoSmtp({ to, subject, html }) {
  const pw = getSmtpPassword();
  const mime = buildMime({ from: FROM_UWPHOTO, to, subject, html });
  const py = [
    'import os, ssl, smtplib, sys',
    'msg = sys.stdin.buffer.read()',
    'ctx = ssl.create_default_context()',
    'with smtplib.SMTP_SSL("smtp.gmail.com", 465, context=ctx, timeout=45) as s:',
    '  s.login(os.environ["SMTP_USER"], os.environ["SMTP_PASS"])',
    '  s.sendmail(os.environ["SMTP_USER"], [os.environ["SMTP_TO"]], msg)',
  ].join('\n');
  execFileSync('python3', ['-c', py], {
    input: mime,
    env: { ...process.env, SMTP_USER: FROM_UWPHOTO_EMAIL, SMTP_PASS: pw, SMTP_TO: to },
    stdio: ['pipe', 'inherit', 'inherit'],
  });
}

function sendViaSubmerg5dGmail({ to, subject, html }) {
  const tmpFile = path.join(os.tmpdir(), `pf_mahalo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.html`);
  fs.writeFileSync(tmpFile, html, 'utf8');
  try {
    execFileSync('gmail', ['mutate', 'send', '--to', to, '--subject', subject, '--html', '--body-file', tmpFile], {
      env: { ...process.env, AGY_ACCOUNT: 'submerg5d@gmail.com' },
      stdio: ['pipe', 'pipe', 'pipe'],
      encoding: 'utf8',
    });
  } finally {
    try { fs.unlinkSync(tmpFile); } catch {}
  }
}

function deliver({ account, to, subject, html }) {
  if (account === 'submerg5d') return sendViaSubmerg5dGmail({ to, subject, html });
  return sendViaUwphotoSmtp({ to, subject, html });
}

function parseCsvLine(line) {
  const out = [];
  let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
    else if (ch === ',' && !q) { out.push(cur.trim()); cur = ''; }
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function parseCsv(filePath) {
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/).filter(l => l.trim());
  const headers = parseCsvLine(lines[0]).map(h => h.toLowerCase());
  const rows = [];
  for (const line of lines.slice(1)) {
    const cols = parseCsvLine(line);
    const row = Object.fromEntries(headers.map((h, i) => [h, cols[i] || '']));
    if (row.email && row.email.includes('@')) rows.push(row);
  }
  return rows;
}

(async () => {
  const template = fs.readFileSync(TEMPLATE, 'utf8');
  const account = (arg('--account') || 'uwphoto').toLowerCase();
  if (!['uwphoto', 'submerg5d'].includes(account)) throw new Error('Use --account uwphoto or --account submerg5d');

  const testTo = arg('--test');
  if (testTo) {
    const lastName = arg('--last-name') || 'Ricketts';
    const { html, greeting } = renderHtml(template, { lastName, customerId: 'kyle_test_v2', account });
    if (process.argv.includes('--send')) {
      deliver({ account, to: testTo, subject: SUBJECT, html });
      console.log(`Sent live test email via ${account} to ${testTo} | subject: "${SUBJECT}" | greeting: ${greeting}`);
    } else {
      console.log(`DRY RUN test email via ${account} -> ${testTo} | subject: "${SUBJECT}" | greeting: ${greeting}`);
    }
    return;
  }

  const csvPath = arg('--csv');
  if (!csvPath) {
    console.log('Specify --test <email> [--account uwphoto|submerg5d] [--send] or --csv <recipients.csv> [--account uwphoto|submerg5d] [--limit 125] [--send]');
    process.exit(1);
  }

  const allRows = parseCsv(csvPath);
  const matchingRows = allRows.filter(r => {
    const src = (r.source || '').toLowerCase();
    if (!src) return true;
    return account === 'submerg5d' ? src === 'aqua_adventure' : (src === 'uwphoto_2026' || src === 'both');
  });

  const logPath = path.resolve(__dirname, `../prints/launch/mahalo20-sent-log-${account}.json`);
  const sentLog = fs.existsSync(logPath) ? JSON.parse(fs.readFileSync(logPath, 'utf8')) : { sent: {}, failed: {} };
  if (!sentLog.failed) sentLog.failed = {};
  const pending = matchingRows.filter(r => !sentLog.sent[r.email.toLowerCase()]);
  const limit = Number(arg('--limit') || 300);
  const minDelayMs = Number(arg('--min-delay') || 10000);
  const maxDelayMs = Number(arg('--max-delay') || 18000);
  const batch = pending.slice(0, limit);
  let fallbackCount = 0, sentNow = 0, failedNow = 0;

  for (const r of batch) {
    const { html, greeting, flagged } = renderHtml(template, {
      lastName: r.last_name || r.lastname || '',
      customerId: r.customer_id || r.cid || r.email.split('@')[0],
      account,
    });
    if (flagged) fallbackCount++;
    if (process.argv.includes('--send')) {
      let delivered = false;
      for (let attempt = 1; attempt <= 3 && !delivered; attempt++) {
        try {
          deliver({ account, to: r.email, subject: SUBJECT, html });
          sentLog.sent[r.email.toLowerCase()] = { at: new Date().toISOString(), account, greeting, cid: r.customer_id || '' };
          delete sentLog.failed[r.email.toLowerCase()];
          fs.writeFileSync(logPath, JSON.stringify(sentLog, null, 2));
          sentNow++;
          delivered = true;
          console.log(`[${sentNow}/${batch.length}] SENT via ${account} -> ${greeting}`);
        } catch (err) {
          const msg = String(err.stderr || err.message || err);
          if (/Units per minute per user|RATE_LIMIT_EXCEEDED/i.test(msg) && attempt < 3) {
            console.warn(`[BACKOFF] ${account} hit per-minute API quota (attempt ${attempt}/3); waiting 65s before retrying...`);
            await new Promise(res => setTimeout(res, 65000));
            continue;
          }
          failedNow++;
          sentLog.failed[r.email.toLowerCase()] = { at: new Date().toISOString(), account, error: msg.slice(0, 240) };
          fs.writeFileSync(logPath, JSON.stringify(sentLog, null, 2));
          console.error(`[FAIL] via ${account} (${r.customer_id}):`, msg.slice(0, 200));
          if (/security policy|violates|daily user sending limit|authentication/i.test(msg)) {
            console.error(`STOPPING ${account} batch early due to policy/daily-limit/auth error.`);
            process.exitCode = 2;
            attempt = 99;
          }
        }
      }
      if (process.exitCode === 2) break;
      if (sentNow + failedNow < batch.length) {
        const wait = Math.round(minDelayMs + Math.random() * Math.max(0, maxDelayMs - minDelayMs));
        await new Promise(res => setTimeout(res, wait));
      }
    }
  }

  console.log(JSON.stringify({
    mode: process.argv.includes('--send') ? 'LIVE_SENT' : 'DRY_RUN',
    account,
    subject: SUBJECT,
    eligibleForAccount: matchingRows.length,
    alreadySent: matchingRows.length - pending.length,
    batchCount: batch.length,
    sentNow,
    failedNow,
    personalizedGreetings: batch.length - fallbackCount,
    fallbackGreetings: fallbackCount,
    pacingSeconds: `${(minDelayMs / 1000).toFixed(0)}-${(maxDelayMs / 1000).toFixed(0)}s random`,
  }, null, 2));
})();
