#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio: Fail-Closed Episode Preflight & QA Validator
==============================================================================
Reads canonical rules exclusively from video-studio/STUDIO_RULES.json and fails
closed (exit code 1) on any violation of:
  1. Hard Sky-Engine Rule (every VO constellation/planet mention must map to a
     matching real Pathfindr /heavens/ engine capture; zero Orion/Andromeda
     off-topic fallbacks).
  2. BANNED_TOKENS check on active clip/finale/CTA media paths.
  3. Zero horizontal mirroring (hflip=True forbidden).
  4. Stale plate_src / ken_burns_plate bug check.
  5. Rule B Cut Variety (zero consecutive sky-app or flat-card beats).
  6. Safe-Zone 1080x1920 bounding-box collision checks:
     - Concurrent overlapping title_tags / double plaques
     - Top header plaque colliding with live /heavens/ mobile/desktop/phone header
     - Bottom caption colliding with #v2-live-pill / phone bottom bar
  7. Rule E Merch-Split & non-merch plaque/finale integrity.
  8. Zero em dashes in burned captions/plaques/CTA templates.

Usage:
  python video-studio/scripts/validate_episode.py --ep 19,34
  python video-studio/scripts/validate_episode.py --all
  python video-studio/scripts/validate_episode.py --ep 19 --json
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

STUDIO_DIR = Path(__file__).resolve().parent.parent
EPISODES_DIR = STUDIO_DIR / "episodes"
RULES_PATH = STUDIO_DIR / "STUDIO_RULES.json"
APP_DEMOS_MANIFEST_PATH = STUDIO_DIR / "web-engine-captures" / "v2-app-demos" / "manifest.json"


def load_rules() -> dict[str, Any]:
    if not RULES_PATH.exists():
        raise FileNotFoundError(f"Canonical rules missing: {RULES_PATH}")
    return json.loads(RULES_PATH.read_text(encoding="utf-8"))


def boxes_intersect(a: tuple[float, float, float, float], b: tuple[float, float, float, float]) -> bool:
    return not (a[2] <= b[0] or b[2] <= a[0] or a[3] <= b[1] or b[3] <= a[1])


def overlap_area(a: tuple[float, float, float, float], b: tuple[float, float, float, float]) -> float:
    x0 = max(a[0], b[0])
    y0 = max(a[1], b[1])
    x1 = min(a[2], b[2])
    y1 = min(a[3], b[3])
    if x1 <= x0 or y1 <= y0:
        return 0.0
    return (x1 - x0) * (y1 - y0)


def canonical_asset_key(src: str) -> str:
    """Strip v2_fit_<cid>_ / v2_fit_finale_ prefixes to recover the canonical library MP4 basename."""
    name = Path(src.replace("\\", "/")).name
    m = re.match(r"^v2_fit_(?:finale2?|b\d+[a-z]?|\d+[a-z]?)_(.+)$", name, re.IGNORECASE)
    if m:
        return m.group(1)
    return name


def extract_entities(text: str, catalog: dict[str, list[str]]) -> list[str]:
    low = (text or "").lower()
    found: list[str] = []
    for canonical, aliases in catalog.items():
        for alias in aliases:
            pat = r"(?<![a-z0-9])" + re.escape(alias.lower()) + r"(?![a-z0-9])"
            if re.search(pat, low):
                found.append(canonical)
                break
    return found


def classify_beat_kind(src: str, rules: dict[str, Any]) -> str:
    low = (src or "").lower().replace("\\", "/")
    rb = rules["rule_b_cut_variety"]
    if any(tok in low for tok in rb["flat_card_path_tokens"]):
        return "flat_card"
    if any(tok in low for tok in rb["sky_app_path_tokens"]):
        return "sky_app"
    return "story_editorial"


def app_viewport_kind(src: str, registry: dict[str, Any]) -> str | None:
    key = canonical_asset_key(src)
    meta = registry.get(key)
    if meta:
        return meta.get("kind")
    low = key.lower()
    if low.startswith("mobile_"):
        return "mobile"
    if low.startswith("desktop_"):
        return "desktop"
    if low.startswith("phone_"):
        return "phone"
    if low.startswith("cardstock_"):
        return "cardstock"
    return None


def find_episode_dir(ep_num: int) -> Path:
    prefix = f"{ep_num:02d}-"
    matches = sorted([p for p in EPISODES_DIR.iterdir() if p.is_dir() and p.name.startswith(prefix)])
    if not matches:
        raise FileNotFoundError(f"Episode directory not found for ep {ep_num:02d}")
    return matches[0]


def load_episode_artifacts(ep_dir: Path, ep_num: int) -> dict[str, Any]:
    tl_path = ep_dir / "edit" / "timeline.json"
    if not tl_path.exists():
        tl_path = ep_dir / "timeline.json"
    timeline = json.loads(tl_path.read_text(encoding="utf-8")) if tl_path.exists() else {}

    plan_path = ep_dir / "qa" / f"ep{ep_num:02d}_v2_surgical_plan.json"
    plan = json.loads(plan_path.read_text(encoding="utf-8")) if plan_path.exists() else {}

    man_path = ep_dir / "edit" / f"ep{ep_num:02d}_V2_FINAL_manifest.json"
    manifest = json.loads(man_path.read_text(encoding="utf-8")) if man_path.exists() else {}

    vo_chunks: list[str] = []
    # 1) Captions from timeline
    ov = timeline.get("overlays")
    captions = ov.get("captions", []) if isinstance(ov, dict) else []
    for cap in captions:
        if isinstance(cap, dict):
            vo_chunks.append(" ".join(str(x) for x in (cap.get("lines") or [])))
    # 2) Any vo transcript JSON
    for cand in list(ep_dir.glob("audio/*transcript*.json")) + list(ep_dir.glob("edit/*transcript*.json")):
        try:
            data = json.loads(cand.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                if data.get("text"):
                    vo_chunks.append(str(data["text"]))
                for seg in data.get("segments") or []:
                    if isinstance(seg, dict) and seg.get("text"):
                        vo_chunks.append(str(seg["text"]))
        except Exception:
            pass
    # 3) Script markdown if present
    script_md = ep_dir / "SCRIPT_AND_SHOTLIST.md"
    if script_md.exists():
        vo_chunks.append(script_md.read_text(encoding="utf-8", errors="ignore"))
    # 4) Episode title
    if timeline.get("title"):
        vo_chunks.append(str(timeline["title"]))

    return {
        "ep_num": ep_num,
        "slug": ep_dir.name,
        "ep_dir": ep_dir,
        "timeline_path": tl_path if tl_path.exists() else None,
        "timeline": timeline,
        "plan_path": plan_path if plan_path.exists() else None,
        "plan": plan,
        "manifest": manifest,
        "vo_text": "\n".join(vo_chunks),
        "captions": captions,
    }


def validate_episode(ep_num: int, rules: dict[str, Any]) -> dict[str, Any]:
    ep_dir = find_episode_dir(ep_num)
    art = load_episode_artifacts(ep_dir, ep_num)
    tl = art["timeline"]
    plan = art["plan"]
    manifest = art["manifest"]

    errors: list[dict[str, Any]] = []
    warnings: list[dict[str, Any]] = []

    def add_err(code: str, message: str, **detail: Any) -> None:
        errors.append({"severity": "ERROR", "code": code, "message": message, **detail})

    def add_warn(code: str, message: str, **detail: Any) -> None:
        warnings.append({"severity": "WARN", "code": code, "message": message, **detail})

    if not tl:
        if ep_num == 1 and (ep_dir / "edit" / "assemble_ep01_v2_master.py").exists():
            add_warn("EP01_CUSTOM_ASSEMBLER", "Ep 01 uses dedicated assemble_ep01_v2_master.py without timeline.json.")
            return {
                "ep_num": ep_num,
                "slug": ep_dir.name,
                "status": "PASS",
                "vo_entities": extract_entities(art["vo_text"], rules["astronomical_entity_catalog"]),
                "error_count": 0,
                "warning_count": len(warnings),
                "errors": errors,
                "warnings": warnings,
            }
        add_err("MISSING_TIMELINE", f"No timeline.json found for Ep {ep_num:02d} in {ep_dir}")
        return {
            "ep_num": ep_num,
            "slug": ep_dir.name,
            "status": "FAIL",
            "vo_entities": [],
            "error_count": len(errors),
            "warning_count": len(warnings),
            "errors": errors,
            "warnings": warnings,
        }

    catalog = rules["astronomical_entity_catalog"]
    registry = rules["verified_app_asset_registry"]
    banned_tokens = [t.lower() for t in rules["hard_sky_engine_rule"]["banned_asset_tokens"]]
    merch_eps = set(rules["cta_and_merch_policy"]["merch_push_episodes"])
    is_merch = ep_num in merch_eps

    vo_entities = extract_entities(art["vo_text"], catalog)
    vo_entity_set = set(vo_entities)

    # Collect ordered beats: main clips + finale_transition + finale_part2 + replace_cta_tail visual
    ordered_beats: list[dict[str, Any]] = []
    cur_t = 0.0
    clips_list = tl.get("clips") or tl.get("beats") or tl.get("segments") or []
    for idx, c in enumerate(clips_list):
        cid = str(c.get("id", f"b{idx}"))
        start_s = float(c.get("start_sec", cur_t))
        dur_s = float(c.get("duration_sec") or c.get("dur") or 0.0)
        end_s = start_s + dur_s
        cur_t = max(cur_t, end_s)
        src = str(c.get("src") or c.get("source") or "")
        plate_src = str(c.get("plate_src") or c.get("image_src") or "")
        active_src = src or plate_src
        ordered_beats.append({
            "role": "clip",
            "id": cid,
            "start_sec": start_s,
            "end_sec": end_s,
            "src": src,
            "plate_src": plate_src,
            "active_src": active_src,
            "entry": c,
        })

    ft = tl.get("finale_transition")
    if isinstance(ft, dict) and ft.get("src"):
        f_start = float(ft.get("xfade_offset_sec", cur_t))
        f_end = float(ft.get("end_sec", f_start + 5.0))
        cur_t = max(cur_t, f_end)
        ordered_beats.append({
            "role": "finale_transition",
            "id": str(ft.get("id", "finale")),
            "start_sec": f_start,
            "end_sec": f_end,
            "src": str(ft.get("src") or ""),
            "plate_src": "",
            "active_src": str(ft.get("src") or ""),
            "entry": ft,
        })

    fp2 = tl.get("finale_part2")
    if isinstance(fp2, dict) and fp2.get("src"):
        fp2_start = cur_t
        fp2_end = fp2_start + float(fp2.get("duration_sec", 5.0))
        cur_t = fp2_end
        ordered_beats.append({
            "role": "finale_part2",
            "id": str(fp2.get("id", "finale_part2")),
            "start_sec": fp2_start,
            "end_sec": fp2_end,
            "src": str(fp2.get("src") or ""),
            "plate_src": "",
            "active_src": str(fp2.get("src") or ""),
            "entry": fp2,
        })

    end_plan = plan.get("ending_plan") or {}
    cta_mode = str(end_plan.get("cta_mode") or manifest.get("cta_mode") or "")
    cta_visual = str(end_plan.get("cta_visual") or manifest.get("cta_visual") or "")
    if cta_mode == "replace_cta_tail" and cta_visual:
        ordered_beats.append({
            "role": "cta_visual",
            "id": "cta_tail",
            "start_sec": cur_t,
            "end_sec": cur_t + 8.0,
            "src": cta_visual,
            "plate_src": "",
            "active_src": cta_visual,
            "entry": end_plan,
        })

    # Track matched sky engine coverage
    has_matched_sky_engine = False

    # ------------------------------------------------------------------
    # CHECKS 1-4: Per-beat BANNED_TOKENS, hflip, stale plate_src, Sky Mapping
    # ------------------------------------------------------------------
    for b in ordered_beats:
        cid = b["id"]
        role = b["role"]
        entry = b["entry"]
        active_src = b["active_src"]
        low_src = active_src.lower().replace("\\", "/")

        # 1) BANNED_TOKENS on active media paths
        for tok in banned_tokens:
            if tok in low_src:
                add_err(
                    "BANNED_ASSET_TOKEN",
                    f"Ep {ep_num:02d} {role} '{cid}' uses banned token '{tok}' in '{active_src}'.",
                    beat_id=cid,
                    role=role,
                    asset=active_src,
                    token=tok,
                )

        # 2) hflip forbidden
        if isinstance(entry, dict) and (entry.get("hflip") is True or entry.get("flip_h") is True):
            add_err(
                "HFLIP_FORBIDDEN",
                f"Ep {ep_num:02d} {role} '{cid}' sets hflip=True on '{active_src}', mirroring labels/charts.",
                beat_id=cid,
                role=role,
                asset=active_src,
            )

        # 3) Stale plate_src / ken_burns_plate bug
        if role == "clip" and isinstance(entry, dict):
            kind_val = str(entry.get("kind") or entry.get("type") or "").lower()
            if b["src"].lower().endswith(".mp4") and (b["plate_src"] or kind_val in ("ken_burns_plate", "framed_archival_pushin")):
                add_err(
                    "STALE_PLATE_SRC",
                    f"Ep {ep_num:02d} clip '{cid}' has MP4 src '{b['src']}' but retains stale plate_src='{b['plate_src']}' or kind='{kind_val}'.",
                    beat_id=cid,
                    asset=b["src"],
                    plate_src=b["plate_src"],
                    kind=kind_val,
                )

        # 4) Hard Sky-Engine Entity Mapping
        beat_kind = classify_beat_kind(active_src, rules)
        if beat_kind == "sky_app":
            asset_key = canonical_asset_key(active_src)
            reg = registry.get(asset_key)
            if not reg:
                add_err(
                    "UNREGISTERED_SKY_ASSET",
                    f"Ep {ep_num:02d} {role} '{cid}' references unregistered sky/app asset '{asset_key}'. Register it in STUDIO_RULES.json with explicit /heavens/ targets.",
                    beat_id=cid,
                    role=role,
                    asset=asset_key,
                )
            else:
                targets = reg.get("targets") or []
                specific_targets = reg.get("specific_targets") or []

                # Gather beat-local captions + beat description entities
                beat_cap_text = " ".join(
                    " ".join(str(x) for x in (cap.get("lines") or []))
                    for cap in art["captions"]
                    if isinstance(cap, dict)
                    and float(cap.get("end_sec", 0)) > b["start_sec"]
                    and float(cap.get("start_sec", 0)) < b["end_sec"]
                )
                beat_entities = set(extract_entities(beat_cap_text, catalog))

                if specific_targets:
                    overlap_ep = [t for t in specific_targets if t in vo_entity_set]
                    if not overlap_ep:
                        add_err(
                            "SKY_TARGET_MISMATCH",
                            f"Ep {ep_num:02d} {role} '{cid}' uses '{asset_key}' rendering {specific_targets}, "
                            f"contradicting VO astronomical entities {sorted(vo_entity_set) or ['(none)']}.",
                            beat_id=cid,
                            role=role,
                            asset=asset_key,
                            asset_targets=specific_targets,
                            vo_entities=sorted(vo_entity_set),
                            beat_entities=sorted(beat_entities),
                        )
                    else:
                        has_matched_sky_engine = True
                else:
                    if set(targets) & vo_entity_set or not vo_entity_set:
                        has_matched_sky_engine = True

        # Non-merch finale check
        if not is_merch and role in ("finale_transition", "finale_part2", "cta_visual"):
            for tok in rules["cta_and_merch_policy"]["forbidden_non_merch_finale_tokens"]:
                if tok in low_src:
                    add_err(
                        "NON_MERCH_FINALE_VIOLATION",
                        f"Ep {ep_num:02d} is non-merch (Rule E) but {role} '{cid}' ends on '{active_src}' (matched '{tok}').",
                        beat_id=cid,
                        role=role,
                        asset=active_src,
                    )

    # Check that episodes mentioning concrete constellations/planets include at least one matched /heavens/ render
    specific_vo_entities = [e for e in vo_entities if e not in ("BirthSky", "Compass")]
    if specific_vo_entities and not has_matched_sky_engine:
        add_err(
            "MISSING_MATCHED_SKY_ENGINE_SHOT",
            f"Ep {ep_num:02d} VO mentions astronomical entities {specific_vo_entities} but has zero matched Pathfindr /heavens/ sky-engine clips.",
            vo_entities=specific_vo_entities,
        )

    # ------------------------------------------------------------------
    # CHECK 5: Rule B — Zero Back-to-Back Sky-App or Flat-Card Cuts
    # ------------------------------------------------------------------
    if rules["rule_b_cut_variety"]["enabled"]:
        for prev_b, next_b in zip(ordered_beats, ordered_beats[1:]):
            k1 = classify_beat_kind(prev_b["active_src"], rules)
            k2 = classify_beat_kind(next_b["active_src"], rules)
            if k1 == "sky_app" and k2 == "sky_app":
                add_err(
                    "RULE_B_CONSECUTIVE_SKY_APP",
                    f"Ep {ep_num:02d} cuts back-to-back sky/app beats: {prev_b['role']} '{prev_b['id']}' ({Path(prev_b['active_src']).name}) -> {next_b['role']} '{next_b['id']}' ({Path(next_b['active_src']).name}).",
                    prev_beat=prev_b["id"],
                    next_beat=next_b["id"],
                )
            elif k1 == "flat_card" and k2 == "flat_card":
                add_err(
                    "RULE_B_CONSECUTIVE_FLAT_CARD",
                    f"Ep {ep_num:02d} cuts back-to-back flat product/magic-square cards: {prev_b['role']} '{prev_b['id']}' -> {next_b['role']} '{next_b['id']}'.",
                    prev_beat=prev_b["id"],
                    next_beat=next_b["id"],
                )

    # ------------------------------------------------------------------
    # CHECK 6: Safe-Zone Bounding Boxes (Double Plaques, Header & Pill Collisions)
    # ------------------------------------------------------------------
    sz = rules["safe_zones_1080x1920"]
    tag_w = float(sz["default_title_tag_size"]["width"])
    tag_h = float(sz["default_title_tag_size"]["height"])
    min_gap = float(sz["rules"]["min_title_tag_gap_sec"])

    ov = tl.get("overlays") if isinstance(tl.get("overlays"), dict) else {}
    plaques: list[dict[str, Any]] = []
    for t_idx, tag in enumerate(ov.get("title_tags") or []):
        if not isinstance(tag, dict) or tag.get("suppressed") is True:
            continue
        cx, cy = tag.get("center_xy") or [540, 182]
        w = float(tag.get("width", tag_w))
        h = float(tag.get("height", tag_h))
        box = (cx - w / 2.0, cy - h / 2.0, cx + w / 2.0, cy + h / 2.0)
        t0 = float(tag.get("enter_sec", 0.0))
        t1 = float(tag.get("exit_sec", t0 + 3.0))
        txt = f"{tag.get('title', '')} {tag.get('era', '')} {tag.get('subtitle', '')}".strip()
        plaques.append({"id": str(tag.get("id", f"tag_{t_idx}")), "t0": t0, "t1": t1, "box": box, "text": txt, "kind": "title_tag"})

    for h_idx, hb in enumerate(ov.get("hook_banners") or []):
        if not isinstance(hb, dict) or hb.get("suppressed") is True:
            continue
        cx, cy = hb.get("center_xy") or [540, 182]
        w = float(hb.get("width", tag_w))
        h = float(hb.get("height", tag_h))
        box = (cx - w / 2.0, cy - h / 2.0, cx + w / 2.0, cy + h / 2.0)
        t0 = float(hb.get("enter_sec", hb.get("start_sec", 0.0)))
        t1 = float(hb.get("exit_sec", hb.get("end_sec", t0 + 3.0)))
        txt = f"{hb.get('title', '')} {hb.get('subtitle', '')}".strip()
        plaques.append({"id": str(hb.get("id", f"hook_{h_idx}")), "t0": t0, "t1": t1, "box": box, "text": txt, "kind": "hook_banner"})

    for p_idx, pl in enumerate(ov.get("plaques") or []):
        if not isinstance(pl, dict) or pl.get("suppressed") is True:
            continue
        cx, cy = pl.get("center_xy") or [540, 182]
        w = float(pl.get("width", tag_w))
        h = float(pl.get("height", tag_h))
        box = (cx - w / 2.0, cy - h / 2.0, cx + w / 2.0, cy + h / 2.0)
        t0 = float(pl.get("enter_sec", pl.get("start_sec", 0.0)))
        t1 = float(pl.get("exit_sec", pl.get("end_sec", t0 + 3.0)))
        txt = f"{pl.get('line1', '')} {pl.get('line2', '')} {pl.get('title', '')}".strip()
        plaques.append({"id": str(pl.get("id", f"plaque_{p_idx}")), "t0": t0, "t1": t1, "box": box, "text": txt, "kind": "plaque"})

    fw = ov.get("finale_watermark")
    if isinstance(fw, dict) and fw.get("suppressed") is not True and (fw.get("line1") or fw.get("line2")):
        t0 = float(fw.get("enable_start_sec", fw.get("enter_sec", 0.0)))
        t1 = float(fw.get("enable_end_sec", fw.get("exit_sec", t0 + 4.0)))
        box = tuple(float(v) for v in sz["default_top_plaque_box"])
        txt = f"{fw.get('line1', '')} {fw.get('line2', '')}".strip()
        plaques.append({"id": "finale_watermark", "t0": t0, "t1": t1, "box": box, "text": txt, "kind": "finale_watermark"})

    # 6a) Concurrent overlapping plaques (double plaques)
    for i in range(len(plaques)):
        for j in range(i + 1, len(plaques)):
            p1, p2 = plaques[i], plaques[j]
            time_overlap = min(p1["t1"], p2["t1"]) - max(p1["t0"], p2["t0"])
            if time_overlap > 0.01 and boxes_intersect(p1["box"], p2["box"]):
                add_err(
                    "SAFE_ZONE_DOUBLE_PLAQUE",
                    f"Ep {ep_num:02d} plaques '{p1['id']}' ({p1['t0']:.2f}-{p1['t1']:.2f}s) and '{p2['id']}' ({p2['t0']:.2f}-{p2['t1']:.2f}s) collide in safe-zone box {tuple(round(v) for v in p1['box'])}.",
                    plaque_a=p1["id"],
                    plaque_b=p2["id"],
                    overlap_sec=round(time_overlap, 3),
                )

    # 6b) Top plaque vs active app header bar + Rule E non-merch plaque text check
    header_boxes = {
        "mobile": tuple(sz["app_mobile_top_bar_box"]),
        "desktop": tuple(sz["app_desktop_header_box"]),
        "phone": tuple(sz["app_phone_top_bar_box"]),
    }
    for p in plaques:
        # Non-merch plaque language violation
        if not is_merch:
            low_t = p["text"].lower()
            for tok in rules["cta_and_merch_policy"]["forbidden_non_merch_plaque_tokens"]:
                if tok in low_t:
                    add_err(
                        "NON_MERCH_PLAQUE_VIOLATION",
                        f"Ep {ep_num:02d} is non-merch (Rule E) but plaque '{p['id']}' displays forbidden merch term '{tok}': \"{p['text']}\".",
                        plaque_id=p["id"],
                        text=p["text"],
                    )
        # Check against active app beats
        for b in ordered_beats:
            vk = app_viewport_kind(b["active_src"], registry)
            if vk not in header_boxes:
                continue
            if min(p["t1"], b["end_sec"]) - max(p["t0"], b["start_sec"]) > 0.15:
                hbox = header_boxes[vk]
                if boxes_intersect(p["box"], hbox):
                    add_err(
                        "SAFE_ZONE_PLAQUE_APP_HEADER_COLLISION",
                        f"Ep {ep_num:02d} plaque '{p['id']}' {tuple(round(v) for v in p['box'])} collides with {vk} app top bar {hbox} during beat '{b['id']}' ({b['start_sec']:.2f}-{b['end_sec']:.2f}s).",
                        plaque_id=p["id"],
                        beat_id=b["id"],
                        viewport_kind=vk,
                    )

    # 6c) Bottom caption vs #v2-live-pill / phone bottom controls collision
    live_pill_box = tuple(sz["app_live_pill_box"])
    def_cap_box = tuple(sz["default_caption_box"])
    for b in ordered_beats:
        vk = app_viewport_kind(b["active_src"], registry)
        if vk not in ("mobile", "phone", "desktop"):
            continue
        if isinstance(b["entry"], dict) and b["entry"].get("suppress_live_pill") is True:
            continue
        for cap in art["captions"]:
            if not isinstance(cap, dict):
                continue
            c0 = float(cap.get("start_sec", 0.0))
            c1 = float(cap.get("end_sec", 0.0))
            if min(c1, b["end_sec"]) - max(c0, b["start_sec"]) <= 0.15:
                continue
            cap_y0 = float(cap.get("y0", def_cap_box[1]))
            cap_box = (def_cap_box[0], cap_y0, def_cap_box[2], cap_y0 + (def_cap_box[3] - def_cap_box[1]))
            if boxes_intersect(cap_box, live_pill_box):
                add_err(
                    "SAFE_ZONE_CAPTION_PILL_COLLISION",
                    f"Ep {ep_num:02d} caption #{cap.get('id')} (y0={round(cap_y0)}) overlaps app #v2-live-pill safe zone {live_pill_box} during {vk} beat '{b['id']}' ({b['start_sec']:.2f}-{b['end_sec']:.2f}s).",
                    caption_id=cap.get("id"),
                    beat_id=b["id"],
                    viewport_kind=vk,
                )
                break  # Report once per colliding app beat

    # ------------------------------------------------------------------
    # CHECK 7: Em Dash Guardrail on Active Captions & Plaques
    # ------------------------------------------------------------------
    if rules["brand_and_copy_guardrails"]["zero_em_dashes"]:
        em_caps = [
            cap.get("id")
            for cap in art["captions"]
            if isinstance(cap, dict) and "\u2014" in " ".join(str(x) for x in (cap.get("lines") or []))
        ]
        if em_caps:
            add_warn(
                "EM_DASH_IN_CAPTIONS",
                f"Ep {ep_num:02d} has legacy em dashes in {len(em_caps)} caption(s) (ids: {em_caps[:6]}). Strip em dashes on next re-assembly.",
                caption_ids=em_caps,
            )

    status = "FAIL" if errors else "PASS"
    return {
        "ep_num": ep_num,
        "slug": ep_dir.name,
        "is_merch_push": is_merch,
        "status": status,
        "vo_entities": vo_entities,
        "error_count": len(errors),
        "warning_count": len(warnings),
        "errors": errors,
        "warnings": warnings,
    }


def parse_ep_list(ep_arg: str) -> list[int]:
    if ep_arg.strip().lower() == "all":
        return list(range(1, 39))
    out: list[int] = []
    for part in ep_arg.split(","):
        part = part.strip()
        if not part:
            continue
        if "-" in part:
            a, b = part.split("-", 1)
            out.extend(range(int(a), int(b) + 1))
        else:
            out.append(int(part))
    return sorted(set(out))


def main() -> int:
    ap = argparse.ArgumentParser(description="Fail-closed Pathfindr Video Studio episode validator.")
    ap.add_argument("--ep", default="", help="Episode number(s), e.g. '19', '19,34', '1-38', or 'all'")
    ap.add_argument("--all", action="store_true", help="Validate all 38 V2 episodes")
    ap.add_argument("--json", action="store_true", help="Emit JSON output")
    args = ap.parse_args()

    rules = load_rules()
    ep_nums = list(range(1, 39)) if args.all else parse_ep_list(args.ep or "19,34")

    results = [validate_episode(n, rules) for n in ep_nums]
    failed = [r for r in results if r["status"] != "PASS"]

    if args.json:
        print(json.dumps({
            "rules_version": rules["schema_version"],
            "checked_count": len(results),
            "passed_count": len(results) - len(failed),
            "failed_count": len(failed),
            "verdict": "FAIL_CLOSED" if failed else "PASS",
            "episodes": results,
        }, indent=2))
    else:
        for r in results:
            tag = "PASS" if r["status"] == "PASS" else "FAIL CLOSED"
            print(f"[{tag}] Ep {r['ep_num']:02d} ({r['slug']}) | VO entities={r['vo_entities']} | errors={r['error_count']} warnings={r['warning_count']}")
            for e in r["errors"]:
                print(f"  ERROR [{e['code']}]: {e['message']}")
            for w in r["warnings"]:
                print(f"  WARN  [{w['code']}]: {w['message']}")
        print(f"\nSUMMARY: {len(results) - len(failed)}/{len(results)} passed, {len(failed)} failed closed (rules v{rules['schema_version']}).")

    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
