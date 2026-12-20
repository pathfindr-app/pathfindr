/**
 * Map of the Heavens — Binary Catalog Loader & Pure ArrayBuffer Parsers
 * =====================================================================
 * Pure ES module (works identically in browser via `fetch` and in Node unit tests
 * via `parseStarsBuffer`, `parseConstellationsBuffer`, `parseMilkyWayBuffer`).
 *
 * Strictly follows Little-Endian layouts frozen in `heavens/src/contracts.js`.
 */

import { CATALOG_FORMATS } from "../contracts.js";

function readMagic(view) {
  return String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3)
  );
}

function toDataView(input) {
  if (input instanceof ArrayBuffer) {
    return new DataView(input);
  }
  if (ArrayBuffer.isView(input)) {
    return new DataView(input.buffer, input.byteOffset, input.byteLength);
  }
  throw new TypeError("Expected ArrayBuffer or TypedArray view");
}

/**
 * Parse `stars.bin` ("HSTR", 16B header + count * 20B records).
 * Returns GPU-ready typed arrays in J2000.0 unit-sphere coordinates.
 */
export function parseStarsBuffer(buffer) {
  const view = toDataView(buffer);
  if (view.byteLength < 16) {
    throw new Error(`stars.bin truncated header: ${view.byteLength} bytes`);
  }
  const magic = readMagic(view);
  if (magic !== CATALOG_FORMATS.STARS_MAGIC) {
    throw new Error(`Invalid stars.bin magic: expected ${CATALOG_FORMATS.STARS_MAGIC}, got ${magic}`);
  }
  const version = view.getUint16(4, true);
  const count = view.getUint32(6, true);
  const expectedBytes = 16 + count * CATALOG_FORMATS.STARS_STRIDE;
  if (view.byteLength !== expectedBytes) {
    throw new Error(
      `stars.bin byte length mismatch: expected ${expectedBytes} for ${count} stars, got ${view.byteLength}`
    );
  }

  const positions = new Float32Array(count * 3);
  const mags = new Float32Array(count);
  const bvs = new Float32Array(count);
  const conEntityIdx = new Uint16Array(count);
  const flags = new Uint16Array(count);
  const tiers = new Uint8Array(count);

  let off = 16;
  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    positions[i3] = view.getFloat32(off, true);
    positions[i3 + 1] = view.getFloat32(off + 4, true);
    positions[i3 + 2] = view.getFloat32(off + 8, true);
    mags[i] = view.getInt16(off + 12, true) * 0.001;
    bvs[i] = view.getInt16(off + 14, true) * 0.001;
    conEntityIdx[i] = view.getUint16(off + 16, true);
    const fl = view.getUint16(off + 18, true);
    flags[i] = fl;
    tiers[i] = fl & 0x7;
    off += 20;
  }

  return {
    version,
    count,
    positions,
    mags,
    bvs,
    conEntityIdx,
    flags,
    tiers,
  };
}

/**
 * Parse `constellations.bin` ("HCON", 16B header + strokeCount*8B + vertexCount*6B).
 * Re-normalizes i16 quantized vertices back onto the canonical J2000.0 unit sphere.
 */
export function parseConstellationsBuffer(buffer) {
  const view = toDataView(buffer);
  if (view.byteLength < 16) {
    throw new Error(`constellations.bin truncated header: ${view.byteLength} bytes`);
  }
  const magic = readMagic(view);
  if (magic !== CATALOG_FORMATS.CONSTELLATIONS_MAGIC) {
    throw new Error(
      `Invalid constellations.bin magic: expected ${CATALOG_FORMATS.CONSTELLATIONS_MAGIC}, got ${magic}`
    );
  }
  const version = view.getUint16(4, true);
  const strokeCount = view.getUint32(6, true);
  const vertexCount = view.getUint32(10, true);
  const strokeBytes = strokeCount * 8;
  const vertexBytes = vertexCount * 6;
  const expectedBytes = 16 + strokeBytes + vertexBytes;
  if (view.byteLength !== expectedBytes) {
    throw new Error(
      `constellations.bin byte length mismatch: expected ${expectedBytes}, got ${view.byteLength}`
    );
  }

  const conEntityIdx = new Uint16Array(strokeCount);
  const weightClass = new Uint8Array(strokeCount);
  const flags = new Uint8Array(strokeCount);
  const vertOffset = new Uint32Array(strokeCount);
  const vertCount = new Uint32Array(strokeCount);

  let off = 16;
  for (let i = 0; i < strokeCount; i++) {
    conEntityIdx[i] = view.getUint16(off, true);
    weightClass[i] = view.getUint8(off + 2);
    flags[i] = view.getUint8(off + 3);
    vertOffset[i] = view.getUint32(off + 4, true);
    off += 8;
  }
  for (let i = 0; i < strokeCount; i++) {
    const nextOff = i + 1 < strokeCount ? vertOffset[i + 1] : vertexCount;
    vertCount[i] = nextOff - vertOffset[i];
  }

  const positions = new Float32Array(vertexCount * 3);
  const invScale = 1.0 / 32767.0;
  for (let i = 0; i < vertexCount; i++) {
    const rx = view.getInt16(off, true) * invScale;
    const ry = view.getInt16(off + 2, true) * invScale;
    const rz = view.getInt16(off + 4, true) * invScale;
    const len = Math.hypot(rx, ry, rz) || 1.0;
    const i3 = i * 3;
    positions[i3] = rx / len;
    positions[i3 + 1] = ry / len;
    positions[i3 + 2] = rz / len;
    off += 6;
  }

  return {
    version,
    strokeCount,
    vertexCount,
    strokes: {
      conEntityIdx,
      weightClass,
      flags,
      vertOffset,
      vertCount,
    },
    positions,
  };
}

/**
 * Parse `milkyway.bin` ("HMWY", 16B header + pointCount * 8B).
 * Re-normalizes i16 unit-sphere vertices and unpacks radius (0.10..0.38 mm) & alpha (0..1).
 */
export function parseMilkyWayBuffer(buffer) {
  const view = toDataView(buffer);
  if (view.byteLength < 16) {
    throw new Error(`milkyway.bin truncated header: ${view.byteLength} bytes`);
  }
  const magic = readMagic(view);
  if (magic !== CATALOG_FORMATS.MILKYWAY_MAGIC) {
    throw new Error(
      `Invalid milkyway.bin magic: expected ${CATALOG_FORMATS.MILKYWAY_MAGIC}, got ${magic}`
    );
  }
  const version = view.getUint16(4, true);
  const count = view.getUint32(6, true);
  const expectedBytes = 16 + count * 8;
  if (view.byteLength !== expectedBytes) {
    throw new Error(
      `milkyway.bin byte length mismatch: expected ${expectedBytes} for ${count} points, got ${view.byteLength}`
    );
  }

  const positions = new Float32Array(count * 3);
  const sizesMm = new Float32Array(count);
  const alphas = new Float32Array(count);
  const sizeQ = new Uint8Array(count);
  const alphaQ = new Uint8Array(count);

  let off = 16;
  const invScale = 1.0 / 32767.0;
  for (let i = 0; i < count; i++) {
    const rx = view.getInt16(off, true) * invScale;
    const ry = view.getInt16(off + 2, true) * invScale;
    const rz = view.getInt16(off + 4, true) * invScale;
    const len = Math.hypot(rx, ry, rz) || 1.0;
    const i3 = i * 3;
    positions[i3] = rx / len;
    positions[i3 + 1] = ry / len;
    positions[i3 + 2] = rz / len;

    const sq = view.getUint8(off + 6);
    const aq = view.getUint8(off + 7);
    sizeQ[i] = sq;
    alphaQ[i] = aq;
    sizesMm[i] = 0.10 + (sq / 255.0) * 0.28;
    alphas[i] = aq / 255.0;
    off += 8;
  }

  return {
    version,
    count,
    positions,
    sizesMm,
    alphas,
    sizeQ,
    alphaQ,
  };
}

/**
 * Fetch and parse all 4 catalog assets in parallel in the browser.
 */
export async function loadCatalogs(baseUrl = "./data") {
  const cleanBase = String(baseUrl).replace(/\/+$/, "");

  async function fetchBinary(relPath) {
    const res = await fetch(`${cleanBase}/${relPath}`);
    if (!res.ok) {
      throw new Error(`Failed to fetch ${cleanBase}/${relPath}: HTTP ${res.status}`);
    }
    return res.arrayBuffer();
  }

  async function fetchJson(relPath) {
    const res = await fetch(`${cleanBase}/${relPath}`);
    if (!res.ok) {
      throw new Error(`Failed to fetch ${cleanBase}/${relPath}: HTTP ${res.status}`);
    }
    return res.json();
  }

  const [starsBuf, consBuf, mwBuf, meta] = await Promise.all([
    fetchBinary("stars.bin"),
    fetchBinary("constellations.bin"),
    fetchBinary("milkyway.bin"),
    fetchJson("sky_meta.json"),
  ]);

  const stars = parseStarsBuffer(starsBuf);
  const constellations = parseConstellationsBuffer(consBuf);
  const milkyway = parseMilkyWayBuffer(mwBuf);

  const constellationByEntity = new Map();
  const constellationByCode = new Map();
  for (const c of meta.constellations || []) {
    constellationByEntity.set(c.entityIndex, c);
    constellationByCode.set(c.iauCode.toLowerCase(), c);
  }

  const namedStarByIndex = new Map();
  for (const ns of meta.namedStars || []) {
    namedStarByIndex.set(ns.starIndex, ns);
  }

  return {
    stars,
    constellations,
    milkyway,
    meta,
    constellationByEntity,
    constellationByCode,
    namedStarByIndex,
  };
}
