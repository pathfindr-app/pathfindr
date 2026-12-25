/**
 * Calm, Architectural, Camera-Aligned Planet Titles & Cardinal Directions Overlay.
 *
 * Design principles:
 *   1. Pathfindr signature `EB Garamond` italic map typography for planet titles,
 *      paired with crisp uppercase tracked cardinal direction callouts (`ASC`,
 *      `DSC`, `MC`, `IC` or `0° Ari`, `0° Can`, `0° Lib`, `0° Cap`) on their own
 *      clean visual tier.
 *   2. Generous breathing room AWAY from the glowing wheel & waves using crisp
 *      2-segment bent horological leader lines + terminal dot + horizontal shelf.
 *   3. Zero erratic darting: monotonic Y-slot distribution per hemisphere with
 *      sticky left/right hysteresis and slow frame-rate-independent critically
 *      damped glide (`1 - exp(-dt * 3.8)`).
 *   4. Always upright & camera-aligned from ANY orbit angle (front, back, steep
 *      polar, or zoomed inside-out).
 */

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createPlanetLabelOverlay(canvas) {
  const ctx = canvas ? canvas.getContext("2d", { alpha: true }) : null;
  let cssWidth = 1;
  let cssHeight = 1;
  let dpr = 1;
  let showTitles = true;
  let showDirections = true;
  let fontReady = false;
  let lastRenderNow = 0;

  // Per-body smoothed screen state (absolute calm glide + sticky hemisphere).
  const smoothState = new Map();
  // Width cache keyed by `${fontSpec}|${text}`.
  const textWidthCache = new Map();

  if (typeof document !== "undefined" && document.fonts?.load) {
    Promise.all([
      document.fonts.load('italic 500 16px "EB Garamond"'),
      document.fonts.load('500 11px "EB Garamond"'),
    ])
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
    showTitles = Boolean(next);
  }

  function setDirectionsEnabled(next) {
    showDirections = Boolean(next);
  }

  function measureTextW(text, fontSpec) {
    const key = `${fontSpec}|${text}`;
    let w = textWidthCache.get(key);
    if (w !== undefined) return w;
    if (!ctx) return text.length * 8;
    ctx.font = fontSpec;
    w = Math.ceil(ctx.measureText(text).width);
    if (textWidthCache.size > 200) textWidthCache.clear();
    textWidthCache.set(key, w);
    return w;
  }

  /**
   * Calm 1D monotonic slot spacing: pushes adjacent Y slots apart cleanly without
   * flipping order, keeping every title comfortably separated inside [minY, maxY].
   */
  function distributeVerticalSlots(list, minY, maxY, minGap) {
    if (list.length <= 1) {
      if (list.length === 1) list[0].slotY = clamp(list[0].rawY, minY, maxY);
      return;
    }
    list.sort((a, b) => a.rawY - b.rawY);
    const n = list.length;
    const effectiveGap = Math.min(minGap, (maxY - minY) / Math.max(n - 1, 1));
    for (let i = 0; i < n; i++) {
      list[i].slotY = clamp(list[i].rawY, minY, maxY);
    }
    // Forward pass (push downward).
    for (let i = 1; i < n; i++) {
      if (list[i].slotY < list[i - 1].slotY + effectiveGap) {
        list[i].slotY = list[i - 1].slotY + effectiveGap;
      }
    }
    // Clamp bottom & backward pass (push upward).
    if (list[n - 1].slotY > maxY) {
      list[n - 1].slotY = maxY;
      for (let i = n - 2; i >= 0; i--) {
        if (list[i].slotY > list[i + 1].slotY - effectiveGap) {
          list[i].slotY = list[i + 1].slotY - effectiveGap;
        }
      }
    }
    // Final gentle center if top overflowed.
    if (list[0].slotY < minY) {
      list[0].slotY = minY;
      for (let i = 1; i < n; i++) {
        if (list[i].slotY < list[i - 1].slotY + effectiveGap) {
          list[i].slotY = list[i - 1].slotY + effectiveGap;
        }
      }
    }
  }

  function drawCardinalDirections(directions, morph, minX, maxX, minY, maxY, visualMode) {
    if (!showDirections || !Array.isArray(directions) || directions.length === 0) return;
    // Fade cardinal wheel directions cleanly as Wheel/Helix flattens into Wave.
    let dirFade = 1.0;
    if (morph > 0.48) {
      const t = clamp((morph - 0.48) / 0.34, 0, 1);
      dirFade = 1.0 - t * t * (3.0 - 2.0 * t);
    }
    if (dirFade <= 0.02) return;

    const isCompact = cssWidth < 600;
    const fontPx = isCompact ? 10.5 : 11.5;
    const fontSpec = `500 ${fontPx}px "EB Garamond", Georgia, serif`;
    const haloStroke = visualMode === "photon" ? "rgba(2, 3, 5, 0.94)" : "rgba(7, 11, 20, 0.94)";

    ctx.save();
    ctx.font = fontSpec;
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";

    for (let i = 0; i < directions.length; i++) {
      const d = directions[i];
      if (!d || !Number.isFinite(d.x) || !Number.isFinite(d.y)) continue;
      if (d.ndcZ < -1.0 || d.ndcZ > 1.0) continue;
      if (d.x < minX - 24 || d.x > maxX + 24 || d.y < minY - 24 || d.y > maxY + 24) continue;

      const lx = clamp(d.x, minX + 18, maxX - 18);
      const ly = clamp(d.y, minY + 10, maxY - 10);
      const alpha = dirFade * (d.opacity ?? 0.92);

      // Subtle architectural cardinal tick line from outer ring edge to direction badge.
      if (Number.isFinite(d.anchorX) && Number.isFinite(d.anchorY)) {
        const dx = lx - d.anchorX;
        const dy = ly - d.anchorY;
        const dist = Math.hypot(dx, dy);
        if (dist > 10) {
          const ux = dx / dist;
          const uy = dy / dist;
          ctx.globalAlpha = alpha * 0.42;
          ctx.strokeStyle = d.color;
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(d.anchorX + ux * 4, d.anchorY + uy * 4);
          ctx.lineTo(lx - ux * 14, ly - uy * 10);
          ctx.stroke();
        }
      }

      // Crisp micro-diamond cardinal emblem beside the uppercase label.
      ctx.globalAlpha = alpha * 0.85;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.moveTo(lx, ly - 9);
      ctx.lineTo(lx + 2.5, ly - 6.5);
      ctx.lineTo(lx, ly - 4);
      ctx.lineTo(lx - 2.5, ly - 6.5);
      ctx.closePath();
      ctx.fill();

      // Tracked uppercase direction label (`ASC`, `DSC`, `MC`, `IC` / `0° ARI`, etc.).
      ctx.globalAlpha = alpha;
      ctx.textAlign = "center";
      ctx.strokeStyle = haloStroke;
      ctx.lineWidth = 3.2;
      ctx.strokeText(d.label, lx, ly + 4);
      ctx.fillStyle = d.color;
      ctx.fillText(d.label, lx, ly + 4);
    }
    ctx.restore();
  }

  function render({
    now = performance.now(),
    items,
    directions,
    centerX,
    centerY,
    wheelScreenR = 140,
    morph = 0,
    topInset = 76,
    bottomInset = 172,
    visualMode = "photon",
  }) {
    if (!ctx || !canvas) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    const dtSec = lastRenderNow > 0 ? clamp((now - lastRenderNow) / 1000, 0.001, 0.06) : 0.016;
    lastRenderNow = now;

    const isCompact = cssWidth < 600;
    const minX = isCompact ? 10 : 18;
    const maxX = cssWidth - (isCompact ? 10 : 18);
    const minY = clamp(topInset + 14, 52, cssHeight * 0.40);
    const maxY = clamp(cssHeight - bottomInset - 14, minY + 72, cssHeight - 48);

    // 1. Render dedicated Main Directions tier first so planet callouts stay cleanly above it.
    drawCardinalDirections(directions, morph, minX, maxX, minY, maxY, visualMode);

    if (!showTitles || !Array.isArray(items) || items.length === 0) return;

    const baseFontPx = isCompact ? 13.0 : 15.8;
    const isWaveFlat = morph >= 0.82;
    const safeWheelR = clamp(wheelScreenR || 135, isCompact ? 76 : 110, Math.min(cssWidth, cssHeight) * 0.36);
    // Generous breathing distance cleanly outside BOTH the glowing wheel AND the 12-zodiac collar!
    const calloutRadiusX = Math.min(
      cssWidth * 0.44,
      safeWheelR + (isCompact ? 62 : 185)
    );
    const calloutRadiusY = Math.min(
      (maxY - minY) * 0.48,
      safeWheelR + (isCompact ? 50 : 108)
    );
    const shelfLen = isCompact ? 9 : 14;
    const minRowGap = isCompact ? 24 : 28;

    const leftList = [];
    const rightList = [];

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it || !Number.isFinite(it.x) || !Number.isFinite(it.y)) continue;
      if (it.ndcZ < -1.0 || it.ndcZ > 1.0) continue;
      if (it.x < -80 || it.x > cssWidth + 80 || it.y < -80 || it.y > cssHeight + 80) continue;

      const perspScale = clamp(it.perspScale || 1.0, 0.84, 1.18);
      const selBoost = it.isSelected ? 1.10 : 1.0;
      const fontPx =
        Math.round(
          clamp(baseFontPx * perspScale * selBoost, isCompact ? 12.0 : 13.5, isCompact ? 15.5 : 19.0) * 2
        ) / 2;
      const fontSpec = `italic 500 ${fontPx}px "EB Garamond", Georgia, "Times New Roman", serif`;
      const text = it.isRx ? `${it.body} Rx` : it.body;
      const textW = measureTextW(text, fontSpec);

      // Determine left vs right hemisphere with 18px sticky hysteresis (prevents flipping at 12/6 o'clock).
      const prev = smoothState.get(it.body);
      let side = 1; // +1 = right, -1 = left
      if (isWaveFlat) {
        side = it.x > cssWidth * 0.68 ? -1 : 1;
      } else if (prev && Math.abs(it.x - centerX) < 18) {
        side = prev.side;
      } else {
        side = it.x >= centerX ? 1 : -1;
      }

      // Compute graceful outer Y anchor slightly expanded radially so labels fan cleanly.
      const dyFromCenter = it.y - centerY;
      const rawY = isWaveFlat
        ? it.y
        : centerY + dyFromCenter * (calloutRadiusY / Math.max(safeWheelR, 40));

      const entry = {
        body: it.body,
        text,
        fontSpec,
        fontPx,
        textW,
        bx: it.x,
        by: it.y,
        rawY,
        slotY: rawY,
        side,
        color: it.color || "#eef3fa",
        depthFactor: clamp(it.depthFactor ?? 1.0, 0, 1),
        isSelected: Boolean(it.isSelected),
        isDimmed: Boolean(it.isDimmed),
      };
      if (side < 0) leftList.push(entry);
      else rightList.push(entry);
    }

    distributeVerticalSlots(leftList, minY + 10, maxY - 10, minRowGap);
    distributeVerticalSlots(rightList, minY + 10, maxY - 10, minRowGap);

    const all = [...leftList, ...rightList];
    if (all.length === 0) return;

    // Slow, calm, frame-rate-independent critically damped glide (zero erratic jumping!).
    const dampAlpha = 1.0 - Math.exp(-dtSec * 3.8);
    const seen = new Set();
    const isPhoton = visualMode === "photon";
    const haloStroke = isPhoton ? "rgba(2, 3, 5, 0.94)" : "rgba(7, 11, 20, 0.94)";

    for (let i = 0; i < all.length; i++) {
      const n = all[i];
      seen.add(n.body);

      // Compute target elbow X & text anchor X with generous breathing room away from wheel/waves.
      let targetLabelX;
      if (isWaveFlat) {
        const railOffset = isCompact ? 56 : 112;
        if (n.side > 0) {
          targetLabelX = clamp(centerX + railOffset, centerX + 46, maxX - n.textW - 4);
        } else {
          targetLabelX = clamp(centerX - railOffset, minX + n.textW + 4, centerX - 46);
        }
      } else {
        // Gentle elliptical outer arc framing the wheel & zodiac collar cleanly.
        const ny = clamp((n.slotY - centerY) / Math.max(calloutRadiusY, 60), -0.96, 0.96);
        const arcX = Math.sqrt(Math.max(0.18, 1.0 - ny * ny * 0.58)) * calloutRadiusX;
        if (n.side > 0) {
          targetLabelX = clamp(centerX + arcX, centerX + safeWheelR * 0.78 + 26, maxX - n.textW - 4);
        } else {
          targetLabelX = clamp(centerX - arcX, minX + n.textW + 4, centerX - safeWheelR * 0.78 - 26);
        }
      }
      const targetLabelY = clamp(n.slotY, minY + 10, maxY - 10);

      let st = smoothState.get(n.body);
      if (!st) {
        st = { x: targetLabelX, y: targetLabelY, side: n.side };
        smoothState.set(n.body, st);
      } else {
        const dx = targetLabelX - st.x;
        const dy = targetLabelY - st.y;
        // Micro-deadband kills subpixel jitter when nearly stationary.
        if (Math.abs(dx) > 0.35) st.x += dx * dampAlpha;
        if (Math.abs(dy) > 0.35) st.y += dy * dampAlpha;
        st.side = n.side;
      }

      n.lx = clamp(st.x, minX + (n.side < 0 ? n.textW + 4 : 4), maxX - (n.side > 0 ? n.textW + 4 : 4));
      n.ly = clamp(st.y, minY + 10, maxY - 10);
    }

    // Post-damping vertical separation guarantee so crossing planets NEVER overlap even mid-glide.
    const enforcePostDampGap = (hemiList) => {
      if (hemiList.length <= 1) return;
      hemiList.sort((a, b) => a.ly - b.ly);
      const effGap = Math.min(minRowGap, (maxY - minY - 20) / Math.max(hemiList.length - 1, 1));
      for (let i = 1; i < hemiList.length; i++) {
        if (hemiList[i].ly < hemiList[i - 1].ly + effGap) {
          hemiList[i].ly = hemiList[i - 1].ly + effGap;
        }
      }
      if (hemiList[hemiList.length - 1].ly > maxY - 10) {
        hemiList[hemiList.length - 1].ly = maxY - 10;
        for (let i = hemiList.length - 2; i >= 0; i--) {
          if (hemiList[i].ly > hemiList[i + 1].ly - effGap) {
            hemiList[i].ly = hemiList[i + 1].ly - effGap;
          }
        }
      }
    };
    enforcePostDampGap(leftList);
    enforcePostDampGap(rightList);

    for (const key of smoothState.keys()) {
      if (!seen.has(key)) smoothState.delete(key);
    }

    // Draw back-to-front so front/selected labels always read cleanly on top.
    all.sort((a, b) => (a.isSelected ? 10 : a.depthFactor) - (b.isSelected ? 10 : b.depthFactor));

    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    for (let i = 0; i < all.length; i++) {
      const n = all[i];
      const baseAlpha = n.isDimmed
        ? 0.28
        : n.isSelected
          ? 1.0
          : 0.64 + 0.34 * n.depthFactor;

      // 2-segment bent architectural leader line: Bead -> Elbow -> Horizontal Shelf -> Italic Title.
      const shelfTipX = n.side > 0 ? n.lx - 6 : n.lx + 6;
      const elbowX = n.side > 0 ? shelfTipX - shelfLen : shelfTipX + shelfLen;
      const dxToElbow = elbowX - n.bx;
      const dyToElbow = n.ly - n.by;
      const distToElbow = Math.hypot(dxToElbow, dyToElbow);

      if (distToElbow > 8) {
        const ux = dxToElbow / distToElbow;
        const uy = dyToElbow / distToElbow;
        const startX = n.bx + ux * 7.5;
        const startY = n.by + uy * 7.5;

        ctx.save();
        ctx.strokeStyle = n.color;
        ctx.lineWidth = n.isSelected ? 1.15 : 0.85;
        ctx.globalAlpha = baseAlpha * (n.isSelected ? 0.62 : 0.36);
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(elbowX, n.ly);
        ctx.lineTo(shelfTipX, n.ly);
        ctx.stroke();

        // Crisp subtle terminal anchor dot at the elbow / shelf tip.
        ctx.fillStyle = n.color;
        ctx.globalAlpha = baseAlpha * (n.isSelected ? 0.85 : 0.50);
        ctx.beginPath();
        ctx.arc(startX, startY, 1.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Pathfindr signature EB Garamond italic planet title.
      ctx.save();
      ctx.globalAlpha = baseAlpha;
      ctx.font = n.fontSpec;
      ctx.textAlign = n.side > 0 ? "left" : "right";
      ctx.strokeStyle = haloStroke;
      ctx.lineWidth = 3.6;
      ctx.strokeText(n.text, n.lx, n.ly);
      ctx.fillStyle = n.isSelected ? "#ffffff" : n.color;
      ctx.fillText(n.text, n.lx, n.ly);
      ctx.restore();
    }
  }

  return {
    resize,
    setEnabled,
    setDirectionsEnabled,
    isEnabled: () => showTitles,
    isDirectionsEnabled: () => showDirections,
    isFontReady: () => fontReady,
    render,
  };
}
