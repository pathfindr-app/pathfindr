'use strict';
const crypto = require('node:crypto');

function itemDescriptor(productKind) {
  if (productKind === 'heavens_tarot') {
    return {
      noun: 'tarot card',
      orderNoun: 'tarot card order',
      reviewNoun: 'tarot card order',
      brand: 'Map of the Heavens · Pathfindr',
    };
  }
  if (productKind === 'heavens_tee') {
    return {
      noun: 'heavyweight tee',
      orderNoun: 'heavyweight tee order',
      reviewNoun: 'heavyweight tee order',
      brand: 'Map of the Heavens · Pathfindr',
    };
  }
  if (productKind === 'heavens_poster') {
    return {
      noun: 'celestial plate',
      orderNoun: 'celestial plate order',
      reviewNoun: 'celestial plate',
      brand: 'Map of the Heavens · Pathfindr',
    };
  }
  return {
    noun: 'print',
    orderNoun: 'print order',
    reviewNoun: 'print',
    brand: 'Pathfindr Print Shop',
  };
}

async function request(path, body, key = process.env.PRINTS_RESEND_KEY, idempotency) {
  if (!key) throw Error('Email service is not configured.');
  const response = await fetch('https://api.resend.com/' + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
      ...(idempotency ? { 'Idempotency-Key': idempotency } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error('Email service request failed (' + response.status + ').');
  return response.json();
}

async function sendReceipt({ to, id, url, title, sandbox, physical = false, waiting = false, summary, productKind, isHeavens = false }) {
  if (!to) throw Error('The paid order has no receipt email.');
  const desc = itemDescriptor(productKind);
  const heavensPhysical = Boolean(physical && (isHeavens || ['heavens_tarot', 'heavens_tee', 'heavens_poster'].includes(productKind)));
  const accessSection = heavensPhysical
    ? `Follow your order status and live carrier tracking here:
${url}

Keep this link private. It shows your private order status and receipt.`
    : `Your order includes the high-resolution digital artwork. Download it and follow your order here:
${url}

Keep this link private. It gives access to your purchased artwork.`;
  const text = physical
    ? `Your ${title} ${desc.orderNoun} has been received. ${waiting ? 'We’re checking your artwork before production. We’ll email you when it ships.' : 'It has been sent to our production partner.'}

${accessSection}
Order: ${id}${summary ? '\n' + summary : ''}

For help, reply to this email. For a damaged or incorrect ${desc.noun}, include photos of the item and packaging.
${desc.brand}`
    : `Your digital map is ready.

Download your high-resolution artwork here:
${url}

Keep this link private. It gives access to your purchased artwork.
Order: ${id}${summary ? '\n' + summary : ''}

For help, reply to this email. For a damaged or incorrect print, include photos of the print and packaging.
Pathfindr Print Shop`;
  return request(
    'emails',
    {
      from: 'Pathfindr Print Shop <printshop@pathfindr.world>',
      to: [to],
      reply_to: 'help@pathfindr.world',
      headers: { 'Auto-Submitted': 'auto-generated' },
      subject: (sandbox ? 'Test order: ' : '') + 'Your ' + title + (physical ? ' ' + desc.orderNoun : ' map is ready'),
      text,
    },
    undefined,
    (physical ? 'physical' : 'digital') + '-receipt/' + id
  );
}

function verify(raw, headers, secret = process.env.PRINTS_RESEND_WEBHOOK_SECRET) {
  if (!secret) throw Error('Missing webhook secret');
  const id = headers['svix-id'], stamp = headers['svix-timestamp'];
  if (!id || !/^\d+$/.test(stamp || '') || Math.abs(Date.now() / 1000 - Number(stamp)) > 300) throw Error('Invalid webhook timestamp');
  const expected = crypto.createHmac('sha256', Buffer.from(secret.replace(/^whsec_/, ''), 'base64')).update(id + '.' + stamp + '.' + raw).digest();
  const good = String(headers['svix-signature'] || '').split(' ').some((s) => {
    const [v, b] = s.split(',');
    const got = Buffer.from(b || '', 'base64');
    return v === 'v1' && got.length === expected.length && crypto.timingSafeEqual(got, expected);
  });
  if (!good) throw Error('Invalid webhook signature');
  return JSON.parse(raw);
}

async function forward(event) {
  if (event.type !== 'email.received') return { ignored: true };
  const id = event.data?.email_id;
  if (!/^[a-f\d-]{36}$/i.test(id || '')) throw Error('Invalid received email id');
  const email = await request('emails/receiving/' + id, undefined, process.env.PRINTS_RESEND_RECEIVING_KEY);
  const aliases = ['help@pathfindr.world', 'hello@pathfindr.world', 'privacy@pathfindr.world', 'printshop@pathfindr.world'];
  const recipients = [...(email.to || []), ...(email.received_for || [])].map((a) => (String(a).match(/<([^>]+)>/)?.[1] || String(a)).trim().toLowerCase());
  if (!recipients.some((a) => aliases.includes(a))) return { ignored: true };
  const isPrivacy = recipients.includes('privacy@pathfindr.world');
  const isGeneral = recipients.includes('hello@pathfindr.world');
  const prefix = isPrivacy ? '[Privacy] ' : isGeneral ? '[Pathfindr] ' : '[Printshop] ';
  const source = String(email.from || '').replace(/[\r\n]/g, '');
  return request(
    'emails',
    {
      from: 'Pathfindr Support <help@pathfindr.world>',
      headers: { 'Auto-Submitted': 'auto-generated' },
      to: ['pathfindr.game@gmail.com'],
      reply_to: source,
      subject: prefix + String(email.subject || 'Customer message').slice(0, 180),
      text: `Received for ${email.to.join(', ')}\nFrom: ${source}\n\n${email.text || String(email.html || '').replace(/<[^>]+>/g, ' ')}\n\nOriginal message and attachments: https://resend.com/emails/receiving/${id}\nUse your configured domain sender when replying to customers.`,
      ...(email.raw?.download_url ? { attachments: [{ filename: 'original-message.eml', path: email.raw.download_url }] } : {}),
    },
    undefined,
    'support-forward/' + id
  );
}

async function sendReview({ id, title, size, url, sandbox, productKind, supplier }) {
  const desc = itemDescriptor(productKind);
  const supplierTag = supplier ? ` [${supplier}]` : '';
  return request(
    'emails',
    {
      from: 'Pathfindr Print Shop <printshop@pathfindr.world>',
      to: [process.env.PRINTS_REVIEW_EMAIL || 'pathfindr.game@gmail.com'],
      reply_to: 'help@pathfindr.world',
      subject: (sandbox ? 'TEST — ' : '') + `Review paid ${desc.reviewNoun}${supplierTag}: ${title} · ${size}`,
      text: `Payment received for ${title} (${size})${supplier ? ` via ${supplier}` : ''}. The order is being held for your review.

Review the exact saved artwork and approve production here:
${url}

Order: ${id}
Keep this private link to yourself. Opening it does not approve production.`,
    },
    undefined,
    'review/' + id
  );
}

async function sendShipping({ id, shipmentId, to, title, tracking, number, carrier, sandbox, productKind, delivered = false }) {
  if (!to) throw Error('Order has no customer email.');
  const desc = itemDescriptor(productKind);
  const verb = delivered ? 'has been delivered' : 'has shipped';
  const bodyLead = delivered ? `Your ${title} ${desc.noun} has been delivered.` : `Your ${title} ${desc.noun} is on its way.`;
  return request(
    'emails',
    {
      from: 'Pathfindr Print Shop <printshop@pathfindr.world>',
      to: [to],
      reply_to: 'help@pathfindr.world',
      subject: (sandbox ? 'Test order: ' : '') + `Your ${title} ${desc.noun} ${verb}`,
      text: `${bodyLead}

${tracking ? 'Track your delivery: ' + tracking : 'Tracking is not available for this shipment.'}${carrier ? '\nCarrier: ' + carrier : ''}${number ? '\nTracking number: ' + number : ''}

Order: ${id}
Questions? Reply to this email.
${desc.brand}`,
    },
    undefined,
    (delivered ? 'delivered/' : 'shipped/') + id + '/' + shipmentId
  );
}

module.exports = { request, sendReceipt, sendReview, sendShipping, verify, forward, itemDescriptor };
