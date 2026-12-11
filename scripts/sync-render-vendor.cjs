// One pinned Three.js module for the cinematic renderer and lazy legacy fallback.
// Copy only the addon dependency graph used by the game; keep upstream notices intact.
const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const root = path.join(__dirname, ".."),
  three = path.join(root, "node_modules/three");
const version = JSON.parse(
  fs.readFileSync(path.join(three, "package.json"), "utf8"),
).version;
if (version !== "0.160.1")
  throw Error(
    `Review renderer compatibility before changing pinned Three.js ${version}`,
  );
const files = {};
function copy(source, target) {
  const bytes = fs.readFileSync(source),
    dest = path.join(root, "vendor", target);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, bytes);
  files[target] = crypto.createHash("sha256").update(bytes).digest("hex");
}
copy(path.join(three, "build/three.module.js"), "three.module.js");
copy(path.join(three, "LICENSE"), "three-LICENSE.txt");
for (const [source, target] of [
  ["earcut/dist/earcut.min.js", "earcut.min.js"],
  ["earcut/LICENSE", "earcut-LICENSE.txt"],
])
  copy(path.join(root, "node_modules", source), target);
const seen = new Set();
function addon(rel) {
  if (seen.has(rel)) return;
  seen.add(rel);
  const source = path.join(three, "examples/jsm", rel),
    text = fs.readFileSync(source, "utf8");
  copy(source, path.join("three-addons", rel));
  for (const match of text.matchAll(/from\s+['"](\.[^'"]+\.js)['"]/g))
    addon(path.normalize(path.join(path.dirname(rel), match[1])));
}
for (const name of [
  "EffectComposer",
  "RenderPass",
  "UnrealBloomPass",
  "OutputPass",
  "ShaderPass",
])
  addon(`postprocessing/${name}.js`);
addon("shaders/FXAAShader.js");
addon("loaders/GLTFLoader.js");
fs.writeFileSync(
  path.join(root, "vendor/render-manifest.json"),
  JSON.stringify(
    { three: version, source: "npm:three@0.160.1", files },
    null,
    2,
  ) + "\n",
);
console.log(`Pinned renderer: one Three.js module, ${seen.size} addon files`);
