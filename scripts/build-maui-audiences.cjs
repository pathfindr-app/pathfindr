#!/usr/bin/env node
'use strict';
/**
 * Builds two private, gitignored audience CSVs in prints/launch/:
 *   1. meta-custom-audience-maui-guests.csv   (Meta Ads Manager format: email,fn,ln,country)
 *   2. email-blast-recipients.csv             (MAHALO20 sender format: email,last_name,greeting,source,customer_id)
 *
 * Combines:
 *   - prints/launch/Aqua_Adventure_Photo_Contacts.csv (from submerg5d@gmail.com)
 *   - ~/Desktop/DOCS and ~/Desktop UWPhoto receipt/delivery logs (2026 mauiunderwaterphoto@gmail.com)
 *
 * Excludes bounced, internal, test, and system addresses. Never prints customer PII to stdout.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const AQUA_CSV = path.join(ROOT, 'prints/launch/Aqua_Adventure_Photo_Contacts.csv');
const OUT_META = path.join(ROOT, 'prints/launch/meta-custom-audience-maui-guests.csv');
const OUT_EMAIL = path.join(ROOT, 'prints/launch/email-blast-recipients.csv');

const EXCLUDED_RE = /(mauiunderwaterphoto|pathfindr|submerg5d|example\.com|noreply|no-reply|mailer-daemon|postmaster|aquaadventure|dropbox\.com|stripe\.com|prodigi\.com|google\.com|resend\.com|venmo\.com|zellepay|bounce)/i;
const BAD_NAME_RE = /^(unknown|none|n\/a|guest|customer|not specified|sent|verified|emailed|email|nature|best of|family|ohana|group|pax|mail|admin|info|support|hello|team|photos|photo|maui|hawaii|test|delivery|receipt|status|phone|missing|mx|couple|lanikaiguy|gridst|yo|tim|thor|harry|ean|rimi|gogi|ryan|chase|no|yes)$/i;

function parseCsvLine(line) {
  const out = [];
  let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (q && line[i + 1] === '"') { cur += '"'; i++; }
      else q = !q;
    } else if (ch === ',' && !q) {
      out.push(cur.trim()); cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function csvCell(val) {
  const s = String(val || '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function cleanNamePart(raw) {
  const s = String(raw || '')
    .replace(/\b(ohana|family|group|party|crew|pax|couple|missing|phone)\b/gi, '')
    .replace(/[^a-zA-Z\u00C0-\u024Fʻ' -]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s || s.length < 3 || s.length > 26) return '';
  if (BAD_NAME_RE.test(s)) return '';
  const parts = s.split(' ').filter(Boolean);
  if (parts.length > 2) return '';
  // If two words remain (e.g. "Hanan Alsakka" or "Yo Krahulic"), use the last word as the surname
  const surname = parts.length === 2 ? parts[1] : parts[0];
  if (!surname || surname.length < 3 || BAD_NAME_RE.test(surname)) return '';
  return surname[0].toUpperCase() + surname.slice(1);
}

function splitFullName(full) {
  const cleaned = String(full || '')
    .replace(/<[^>]*>/g, '')
    .replace(/"/g, '')
    .replace(/\b(ohana|family)\b/gi, '')
    .replace(/[^a-zA-Z\u00C0-\u024Fʻ' -]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return { fn: '', ln: '' };
  const parts = cleaned.split(' ').filter(Boolean);
  if (parts.length === 1) {
    const ln = cleanNamePart(parts[0]);
    return { fn: '', ln };
  }
  const fn = cleanNamePart(parts[0]);
  const ln = cleanNamePart(parts[parts.length - 1]);
  return { fn, ln };
}

function isValidEmail(email) {
  if (!email || email.length > 180) return false;
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) return false;
  if (EXCLUDED_RE.test(email)) return false;
  return true;
}

const contacts = new Map(); // email -> { email, fn, ln, sources: Set }

function upsert(emailRaw, { fn = '', ln = '', source }) {
  const email = String(emailRaw || '').trim().toLowerCase();
  if (!isValidEmail(email)) return false;
  let rec = contacts.get(email);
  if (!rec) {
    rec = { email, fn: '', ln: '', sources: new Set() };
    contacts.set(email, rec);
  }
  rec.sources.add(source);
  if (!rec.fn && fn) rec.fn = fn;
  if (!rec.ln && ln) rec.ln = ln;
  return true;
}

// 1. Parse Aqua_Adventure_Photo_Contacts.csv (excluding bounced rows)
let aquaTotal = 0, aquaBounced = 0, aquaKept = 0;
if (fs.existsSync(AQUA_CSV)) {
  const lines = fs.readFileSync(AQUA_CSV, 'utf8').split(/\r?\n/).filter(l => l.trim());
  const headers = parseCsvLine(lines[0]);
  const emailIdx = headers.indexOf('Email');
  const nameIdx = headers.indexOf('Name from email header');
  const noteIdx = headers.indexOf('Notes');

  for (const line of lines.slice(1)) {
    aquaTotal++;
    const cols = parseCsvLine(line);
    const email = (cols[emailIdx] || '').trim().toLowerCase();
    const note = cols[noteIdx] || '';
    if (/delivery failed|bounce|address not found/i.test(note)) {
      aquaBounced++;
      continue;
    }
    const { fn, ln } = splitFullName(cols[nameIdx] || '');
    if (upsert(email, { fn, ln, source: 'aqua_adventure' })) aquaKept++;
  }
}

// 2. Parse local 2026 UWPhoto delivery & intake receipts
let uwFiles = 0, uwKept = 0;
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
for (const dir of ['/Users/bradleyarakaki/Desktop/DOCS', '/Users/bradleyarakaki/Desktop']) {
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) {
    if (!/^uwphoto.*(receipt|delivery|intake)/i.test(f) || !/\.(md|txt|log)$/i.test(f)) continue;
    uwFiles++;
    const lines = fs.readFileSync(path.join(dir, f), 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const matches = line.match(EMAIL_RE);
      if (!matches) continue;
      for (const emailRaw of matches) {
        let ln = '';
        // Pattern A: "Sending email to Glass Ohana <email>"
        let m = line.match(/Sending email to\s+([^<|]+?)\s*</i);
        if (m) ln = cleanNamePart(m[1]);
        // Pattern B: "EMAILED_VERIFIED | Ackel Ohana | email"
        if (!ln) {
          m = line.match(/EMAILED_VERIFIED\s*\|\s*([^|]+?)\s*\|/i);
          if (m) ln = cleanNamePart(m[1]);
        }
        // Pattern C: "McDowell | 4 pax | email"
        if (!ln && line.includes('|')) {
          const first = line.split('|')[0].replace(/^[-*\s]+/, '').trim();
          if (first && !first.includes('@') && !/^\d/.test(first)) ln = cleanNamePart(first);
        }
        // Pattern D: "... verified in Gmail Sent Mail ✓ (Laurence)"
        if (!ln) {
          m = line.match(/\(([A-Za-z][A-Za-z' -]{1,24})\)\s*$/);
          if (m) ln = cleanNamePart(m[1]);
        }
        // Pattern E: "- Smith: email" or "- Smith (email)"
        if (!ln) {
          m = line.match(/^[-*]\s+([A-Za-z][A-Za-z' -]{1,24})\s*[:(]/);
          if (m) ln = cleanNamePart(m[1]);
        }
        if (upsert(emailRaw, { ln, source: 'uwphoto_2026' })) uwKept++;
      }
    }
  }
}

// Sort cleanly: newer UWPhoto 2026 guests first (warmest), then Aqua Adventure
const list = [...contacts.values()].sort((a, b) => {
  const aNew = a.sources.has('uwphoto_2026') ? 0 : 1;
  const bNew = b.sources.has('uwphoto_2026') ? 0 : 1;
  if (aNew !== bNew) return aNew - bNew;
  return a.email.localeCompare(b.email);
});

// Write Meta Custom Audience CSV (email,fn,ln,country)
const metaLines = ['email,fn,ln,country'];
const emailLines = ['email,last_name,greeting,source,customer_id'];

let withLastName = 0, fallbackGreeting = 0, bothSources = 0, uwOnly = 0, aquaOnly = 0;

for (const c of list) {
  const src = c.sources.has('uwphoto_2026') && c.sources.has('aqua_adventure')
    ? 'both'
    : c.sources.has('uwphoto_2026') ? 'uwphoto_2026' : 'aqua_adventure';
  if (src === 'both') bothSources++;
  else if (src === 'uwphoto_2026') uwOnly++;
  else aquaOnly++;

  const cid = 'pf_' + crypto.createHash('sha256').update(c.email).digest('hex').slice(0, 12);
  const greeting = c.ln ? `Aloha ${c.ln} Ohana!` : 'Aloha!';
  if (c.ln) withLastName++; else fallbackGreeting++;

  metaLines.push([c.email, c.fn.toLowerCase(), c.ln.toLowerCase(), 'us'].map(csvCell).join(','));
  emailLines.push([c.email, c.ln, greeting, src, cid].map(csvCell).join(','));
}

fs.writeFileSync(OUT_META, metaLines.join('\n') + '\n', 'utf8');
fs.writeFileSync(OUT_EMAIL, emailLines.join('\n') + '\n', 'utf8');

console.log('=== AUDIENCE BUILD SUMMARY (NO PII PRINTED) ===');
console.log(`Aqua Adventure CSV: ${aquaTotal} rows (${aquaBounced} bounced excluded, ${aquaKept} valid)`);
console.log(`UWPhoto 2026 local receipts: ${uwFiles} files scanned`);
console.log(`Combined deduplicated clean contacts: ${list.length}`);
console.log(`  - UWPhoto 2026 only: ${uwOnly}`);
console.log(`  - Aqua Adventure only: ${aquaOnly}`);
console.log(`  - Overlap (both): ${bothSources}`);
console.log(`Greetings: ${withLastName} personalized ("Aloha [LastName] Ohana!"), ${fallbackGreeting} safe fallback ("Aloha!")`);
console.log(`Wrote Meta Custom Audience CSV: ${OUT_META}`);
console.log(`Wrote Email Blast CSV: ${OUT_EMAIL}`);
