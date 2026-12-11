/**
 * Build script for Pathfindr
 * Copies web files to dist/ for Capacitor native builds
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
require('./sync-render-vendor.cjs');
require('./check-client-vendor.cjs');
require('./build-miami.cjs');

// Files to copy to dist
const FILES = [
    'index.html',
    'auth-callback.html',
    'game.js',
    'styles.css',
    'config.js',
    'auth.js',
    'payments.js',
    'ads.js',
    'analytics.js',
    'build-info.json',
    'Scanning.wav',
    'Scanning1.wav',
    'Found1.wav',
];

// Directories to copy
const DIRS = [
    'prints',
    'public',
    'Visual Assets',
    'Music',
    'engine',
    'data',
    'vendor',
    'sounds',
];

function ensureDir(dir) {
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
}

function copyFile(src, dest) {
    const srcPath = path.join(ROOT, src);
    const destPath = path.join(DIST, src);

    if (fs.existsSync(srcPath)) {
        ensureDir(path.dirname(destPath));
        fs.copyFileSync(srcPath, destPath);
        console.log(`  Copied: ${src}`);
    } else {
        console.log(`  Skipped (not found): ${src}`);
    }
}

function copyDir(src, dest) {
    const srcPath = path.join(ROOT, src);
    const destPath = path.join(DIST, src);

    if (!fs.existsSync(srcPath)) {
        console.log(`  Skipped dir (not found): ${src}`);
        return;
    }

    ensureDir(destPath);

    const entries = fs.readdirSync(srcPath, { withFileTypes: true });
    for (const entry of entries) {
        if (entry.name.startsWith('.')) continue;
        if (src === 'prints' && ['server','launch'].includes(entry.name)) continue;
        const srcEntry = path.join(src, entry.name);
        if (entry.isDirectory()) {
            copyDir(srcEntry);
        } else {
            copyFile(srcEntry);
        }
    }
    console.log(`  Copied dir: ${src}`);
}

console.log('Building Pathfindr for mobile...\n');

// Clean dist folder
if (fs.existsSync(DIST)) {
    fs.rmSync(DIST, { recursive: true });
}
ensureDir(DIST);

console.log('Copying files:');
FILES.forEach(file => copyFile(file));

console.log('\nCopying directories:');
DIRS.forEach(dir => copyDir(dir));

// Ship only playable standalone meshes, never Blender sources, photo references,
// dioramas, previews, or the source ZIP.
const landmarks = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/landmarks/washington-dc/manifest.json'), 'utf8'));
for (const item of landmarks.assets) copyFile(`assets/landmarks/washington-dc/${item.file}`);

console.log('\nBuild complete! Output in dist/');
