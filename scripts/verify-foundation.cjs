'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'foundation/production-manifest.json')));
for (const file of manifest.files) {
  const name = path.resolve(root, 'foundation/production', file.path);
  if (!name.startsWith(path.join(root, 'foundation/production') + path.sep)) throw Error('Invalid snapshot path');
  const bytes = fs.readFileSync(name);
  for (const algorithm of ['sha1', 'sha256']) {
    if (crypto.createHash(algorithm).update(bytes).digest('hex') !== file[algorithm]) throw Error('Snapshot mismatch: ' + file.path);
  }
  if (bytes.length !== file.bytes) throw Error('Snapshot size mismatch: ' + file.path);
}
for (const required of ['public/index.html', 'public/game/index.html', 'public/prints/builder.html', 'api/prints.js', 'api/print-places.js', 'api/print-webhook.js', 'vercel.json']) {
  if (!manifest.files.some(file => file.path === required)) throw Error('Incomplete combined-site snapshot: ' + required);
}
console.log(`Verified ${manifest.files.length} production source files from ${manifest.deploymentId}. No network calls or production changes.`);
