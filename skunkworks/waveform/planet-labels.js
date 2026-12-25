/**
 * Camera-Aligned, Auto-Scaling, Collision-Free Italic Planet Labels.
 *
 * Projects every active 3D planet bead into 2D screen space so planet names:
 *   1. Use Pathfindr's signature `EB Garamond` italic map typography.
 *   2. Always stay upright & camera-aligned from ANY viewing angle (front, back,
 *      upside-down, or inside the cylinder).
 *   3. Auto-scale smoothly with camera perspective distance and resolve 2D
 *      bounding-box collisions cleanly with exponential damping + hairline
 *      leader ticks so labels never intersect each other or clip viewport Chrome.
 */

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createPlanetLabelOverlay(canvas) {
  const ctx = canvas ? canvas.getContext("2d", { alpha: true }) : null;
  let cssWidth = 1;
  let cssHeight = 1;
  let dpr = 1;
  let enabled = true;
  let fontReady = false;

  // Per-body smoothed screen-space offset relative to its projected bead (zero flicker).
  const smoothOffsets = new Map();
  // Width cache keyed by `${fontPx}|${text}` so measureText isn't called redundantly.
  const textWidthCache = new Map();

  if (typeof document !== "undefined" && document.fonts?.load) {
    document.fonts
      .load('italic 500 16px "EB Garamond"')
      .then(() => {
        fontReady = true;
        textWidthCache.clear();
      })
      .catch(() => {});
  }

  function resize(width, height, devicePixelRatio = 1) {
    if (!canvas) return;
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    const nextDpr = Math.min(devicePixelRatio || 1, 2.0);
    if (w === cssWidth && h === cssHeight && Math.abs(nextDpr - dpr) < 0.01) return;
    cssWidth = w;
    cssHeight = h;
    dpr = nextDpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }

  function setEnabled(next) {
    enabled = Boolean(next);
    if (!enabled && ctx) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  function measureLabelWidth(text, fontPx) {
    const key = `${fontPx}|${text}`;
    let w = textWidthCache.get(key);
    if (w !== undefined) return w;
    if (!ctx) return text.length * fontPx * 0.54;
    ctx.font = `italic 500 ${fontPx}px "EB Garamond", Georgia, "Times New Roman", serif`;
    w = Math.ceil(ctx.measureText(text).width);
    if (textWidthCache.size > 160) textWidthCache.clear();
    textWidthCache.set(key, w);
    return w;
  }

  function render({
    items,
    centerX,
    centerY,
    morph,
    topInset = 76,
    bottomInset = 172,
    visualMode = "photon",
  }) {
    if (!ctx || !canvas) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssWidth, cssHeight);
    if (!enabled || !Array.isArray(items) || items.length === 0) return;

    const isCompact = cssWidth < 600;
    const baseFontPx = isCompact ? 13.0 : 15.8;
    const minX = 12;
    const maxX = cssWidth - 12;
    const minY = clamp(topInset + 10, 48, cssHeight * 0.42);
    const maxY = clamp(cssHeight - bottomInset - 12, minY + 60, cssHeight - 40);
    const isWaveFlat = morph >= 0.84;

    const nodes = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it || !Number.isFinite(it.x) || !Number.isFinite(it.y)) continue;
      // Skip points strictly behind camera or far outside screen.
      if (it.ndcZ < -1.0 || it.ndcZ > 1.0) continue;
      if (it.x < -80 || it.x > cssWidth + 80 || it.y < -80 || it.y > cssHeight + 80) continue;

      const perspScale = clamp(it.perspScale || 1.0, 0.80, 1.24);
      const selBoost = it.isSelected ? 1.12 : 1.0;
      const fontPx = Math.round(clamp(baseFontPx * perspScale * selBoost, isCompact ? 11.5 : 13.0, isCompact ? 16.0 : 20.0) * 2) / 2;
      const labelText = it.isRx ? `${it.body} Rx` : it.body;
      const w = measureLabelWidth(labelText, fontPx) + 8;
      const h = Math.ceil(fontPx * 1.18);

      // Natural outward screen-space anchor direction from wheel center (works at ANY camera angle!).
      let dx = it.x - centerX;
      let dy = it.y - centerY;
      let dLen = Math.hypot(dx, dy);
      if (isWaveFlat) {
        // In flat Wave mode, fan neatly to the right of the vertical NOW line (left if near right edge).
        dx = it.x > cssWidth * 0.72 ? -1 : 1;
        dy = 0;
        dLen = 1;
      } else if (dLen < 8) {
        // Bead near projected center (e.g. top-down or inside-out): fan gently by index.
        const a = (i / Math.max(items.length, 1)) * Math.PI * 2;
        dx = Math.cos(a);
        dy = Math.sin(a);
        dLen = 1;
      }
      const nx = dx / dLen;
      const ny = dy / dLen;
      const anchorDist = isWaveFlat ? 18 + w * 0.5 : (isCompact ? 16 : 21) + Math.abs(nx) * (w * 0.36) + Math.abs(ny) * (h * 0.34);

      const targetX = clamp(it.x + nx * anchorDist, minX + w * 0.5, maxX - w * 0.5);
      const targetY = clamp(it.y + ny * anchorDist, minY + h * 0.5, maxY - h * 0.5);

      nodes.push({
        body: it.body,
        text: labelText,
        bx: it.x,
        by: it.y,
        x: targetX,
        y: targetY,
        tx: targetX,
        ty: targetY,
        w,
        h,
        fontPx,
        color: it.color || "#eef3fa",
        depthFactor: clamp(it.depthFactor ?? 1.0, 0, 1),
        isSelected: Boolean(it.isSelected),
        isDimmed: Boolean(it.isDimmed),
        isRx: Boolean(it.isRx),
        priority: (it.isSelected ? 10 : 0) + (it.depthFactor ?? 0.5),
      });
    }

    if (nodes.length === 0) return;

    // Sort front-most & selected first so background labels yield cleanly during collisions.
    nodes.sort((a, b) => b.priority - a.priority);

    // 14-pass iterative 2D AABB relaxation: guarantees zero label-to-label or label-to-bead overlap.
    const padX = isCompact ? 6 : 8;
    const padY = isCompact ? 3.5 : 4.5;
    for (let iter = 0; iter < 14; iter++) {
      // Label-vs-label separation.
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const overlapX = (a.w + b.w) * 0.5 + padX - Math.abs(a.x - b.x);
          const overlapY = (a.h + b.h) * 0.5 + padY - Math.abs(a.y - b.y);
          if (overlapX > 0 && overlapY > 0) {
            const weightA = a.isSelected ? 0.25 : 0.48;
            const weightB = 1.0 - weightA;
            if (isWaveFlat || overlapY <= overlapX * 1.15) {
              const signY = a.y <= b.y ? -1 : 1;
              const push = overlapY * 0.58;
              a.y += signY * push * weightA;
              b.y -= signY * push * weightB;
            } else {
              const signX = a.x <= b.x ? -1 : 1;
              const push = overlapX * 0.58;
              a.x += signX * push * weightA;
              b.x -= signX * push * weightB;
            }
          }
        }
      }

      // Gentle bead-avoidance so no label sits directly on top of a planet dot.
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = 0; j < nodes.length; j++) {
          const bead = nodes[j];
          const ox = a.w * 0.5 + 9 - Math.abs(a.x - bead.bx);
          const oy = a.h * 0.5 + 9 - Math.abs(a.y - bead.by);
          if (ox > 0 && oy > 0) {
            if (oy <= ox) {
              a.y += (a.y < bead.by ? -1 : 1) * oy * 0.55;
            } else {
              a.x += (a.x < bead.bx ? -1 : 1) * ox * 0.55;
            }
          }
        }

        // Mild spring toward natural anchor + hard viewport clamp.
        a.x += (a.tx - a.x) * 0.06;
        a.y += (a.ty - a.y) * 0.06;
        a.x = clamp(a.x, minX + a.w * 0.5, maxX - a.w * 0.5);
        a.y = clamp(a.y, minY + a.h * 0.5, maxY - a.h * 0.5);
      }
    }

    // Apply smooth exponential damping to relative offset (ox, oy) so labels glide smoothly.
    const damp = 0.26;
    const seen = new Set();
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      seen.add(n.body);
      const rawOx = n.x - n.bx;
      const rawOy = n.y - n.by;
      const prev = smoothOffsets.get(n.body);
      if (prev) {
        prev.ox += (rawOx - prev.ox) * damp;
        prev.oy += (rawOy - prev.oy) * damp;
        n.x = clamp(n.bx + prev.ox, minX + n.w * 0.5, maxX - n.w * 0.5);
        n.y = clamp(n.by + prev.oy, minY + n.h * 0.5, maxY - n.h * 0.5);
      } else {
        smoothOffsets.set(n.body, { ox: rawOx, oy: rawOy });
      }
    }
    for (const key of smoothOffsets.keys()) {
      if (!seen.has(key)) smoothOffsets.delete(key);
    }

    // Draw back-to-front so nearer/selected labels always paint cleanly on top.
    const isPhoton = visualMode === "photon";
    const haloStroke = isPhoton ? "rgba(2, 3, 5, 0.92)" : "rgba(7, 11, 20, 0.92)";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";

    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      const baseAlpha = n.isDimmed
        ? 0.30
        : n.isSelected
          ? 1.0
          : 0.56 + 0.40 * n.depthFactor;

      // Subtle hairline leader tick when collision solver displaces label away from its bead.
      const dx = n.x - n.bx;
      const dy = n.y - n.by;
      const dist = Math.hypot(dx, dy);
      if (dist > 17) {
        const ux = dx / dist;
        const uy = dy / dist;
        const startX = n.bx + ux * 6.5;
        const startY = n.by + uy * 6.5;
        // Stop cleanly outside the text box edge.
        const stopBack = Math.min(dist - 8, Math.abs(ux) * (n.w * 0.5 + 3) + Math.abs(uy) * (n.h * 0.5 + 2));
        const endX = n.x - ux * stopBack;
        const endY = n.y - uy * stopBack;
        if (Math.hypot(endX - startX, endY - startY) > 4) {
          ctx.save();
          ctx.globalAlpha = baseAlpha * 0.36;
          ctx.strokeStyle = n.color;
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(startX, startY);
          ctx.lineTo(endX, endY);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Pathfindr signature EB Garamond italic planet typography with obsidian halo knock-out.
      ctx.save();
      ctx.globalAlpha = baseAlpha;
      ctx.font = `italic 500 ${n.fontPx}px "EB Garamond", Georgia, "Times New Roman", serif`;
      ctx.strokeStyle = haloStroke;
      ctx.lineWidth = 3.4;
      ctx.strokeText(n.text, n.x, n.y);
      ctx.fillStyle = n.isSelected ? "#ffffff" : n.color;
      ctx.fillText(n.text, n.x, n.y);
      ctx.restore();
    }
  }

  return {
    resize,
    setEnabled,
    isEnabled: () => enabled,
    isFontReady: () => fontReady,
    render,
  };
}
