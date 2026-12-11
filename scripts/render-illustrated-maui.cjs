const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const { render } = require('../prints/illustrated-maui.js');

async function main() {
  const root = path.resolve(__dirname, '..');
  const data = require('../prints/data/maui.json');
  const layers = require('../prints/data/maui-story-layers.json');
  const hydro = require('../prints/data/maui-story-streams.json');
  const svg = render(data, layers, hydro);
  const directory = path.join(root, 'output/story-map');
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, 'maui-illustrated.svg'), svg);
  await sharp(Buffer.from(svg)).resize({ width: 1350 }).png().toFile(path.join(directory, 'maui-illustrated.png'));
  await sharp(Buffer.from(svg)).png().toFile(path.join(directory, 'maui-illustrated-full.png'));
  console.log(`Rendered ${layers.cells.length} tree-cover cells to output/story-map/maui-illustrated.svg and PNG proofs`);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
