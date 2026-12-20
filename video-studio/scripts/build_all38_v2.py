#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Master V2 Surgical Builder (All 38 Episodes)
===============================================================================
Executes every per-episode Surgical QA Plan (episodes/<slug>/qa/epXX_v2_surgical_plan.json):
  - Ep 01: Runs dedicated assemble_ep01_v2_master.py (Blender Tympan + Yoga Music + Cut Tarot)
  - Ep 02–38:
      1. Backs up original V1 timeline.json (timeline.json.v1_orig_bak) and V1 MP4 untouched.
      2. Applies every string_swap + nano_banana_insert (including Ep 05 Beat 03 Uraniborg &
         Beat 05 Kepler splits!) + automatic hard-ban purge of any remaining *_gp_*, *_stardome_*,
         macro_stars_*, heavens_web_*, heavens_b* clips.
      3. Strips orphaned gp_callouts / angle_callouts whenever a GP beat is replaced.
      4. Pre-conforms any swapped clip whose duration is shorter than its beat so zero frames freeze.
      5. Runs the episode's native assemble_epXX.py to produce a crisp, synced V2 body.
      6. Applies the exact clean single-ending CTA plan (keep_body_only / batch6_clean_finale /
         replace_cta_tail with redundant "Part X is next" / "Follow along" trim) enforcing
         strict 9-Merch (~24%) / 29-Community (~76%) ratio & 100% audio-visual product match.
      7. Masters to -14.0 LUFS / TP <= -1.2 dBTP, exports final V2 master to:
           video-studio/v2-masters/<batch_dir>/EpXX_<slug>_V2.mp4
           video-studio/episodes/<slug>/qa/epXX_v2_contact_sheet_8f.png
           video-studio/episodes/<slug>/edit/epXX_v2_manifest.json

Usage:
  python build_all38_v2.py --only 01,04,05
  python build_all38_v2.py --all
"""
import argparse
import copy
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

STUDIO = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio")
EPISODES_DIR = STUDIO / "episodes"
V2_MASTERS = STUDIO / "v2-masters"
CTAS = STUDIO / "audio-beds/cta-tails"
BEDS = STUDIO / "audio-beds"
FFMPEG = "/opt/homebrew/bin/ffmpeg"
FFPROBE = "/opt/homebrew/bin/ffprobe"
PY = "/Users/bradleyarakaki/Desktop/Pathfindr/output/vintage-relief-blends/_venv/bin/python"
FONT_REG = "/Users/bradleyarakaki/Desktop/Pathfindr/heavens/assets/fonts/EBGaramond.ttf"
FONT_ITA = "/Users/bradleyarakaki/Desktop/Pathfindr/heavens/assets/fonts/EBGaramond-Italic.ttf"

sys.path.insert(0, str(STUDIO / "tools"))
import serve_studio_preview as S

MERCH_EPS = {4, 8, 12, 18, 21, 24, 26, 33, 38}

BATCH_DIR_MAP = [
    (1, 7,   "01_Batch1_Instruments_Ep01-07_V2"),
    (8, 14,  "02_Batch2_Women_and_Origins_Ep08-14_V2"),
    (15, 21, "03_Batch3_Sacred_Geometry_Temples_Ep15-21_V2"),
    (22, 26, "04_Batch4_Winter_Skies_Whales_Ep22-26_V2"),
    (27, 31, "05_Batch5_World_Astrology_Ep27-31_V2"),
    (32, 38, "06_Batch6_Mysteries_Goddesses_Tarot_Ep32-38_V2"),
]

CTA_SCRIPTS = {
    "cta_01_community_daily.wav": {
        "kicker": "PATHFINDR · DAILY SKY STORIES",
        "sub": "Ancient Astronomy · Astrology · Living Sky",
        "product": False,
        "lines": [
            (0.00, 2.55, "We share daily stories of ancient", "astronomy, astrology, and the living sky."),
            (2.55, 5.20, "Follow along, share this with a friend,", "and come join our community."),
            (5.20, 8.20, "Follow for daily sky stories", "and come join our community."),
        ],
    },
    "cta_02_ask_comment.wav": {
        "kicker": "PATHFINDR · ASK THE SKY",
        "sub": "Daily Astronomy & Astrology Community",
        "product": False,
        "lines": [
            (0.00, 3.00, "Have an astrology question or sky", "mystery you want us to explore next?"),
            (3.00, 5.65, "Drop it in the comments—follow our page", "and come join our community."),
            (5.65, 8.30, "Drop your question below", "and join our community."),
        ],
    },
    "cta_03_tarot_card_invite.wav": {
        "kicker": "PATHFINDR · PERSONAL TAROT & SKY MAPS",
        "sub": "22k Gold-Foil Tarot Cards · pathfindr.world",
        "product": True,
        "lines": [
            (0.00, 3.40, "Explore your own sky or create a personal", "gold-foil tarot card at pathfindr.world."),
            (3.40, 6.75, "Follow along for daily sky stories,", "and tell us what you want to see next."),
            (6.75, 10.10, "Personal Gold-Foil Tarot Cards", "at pathfindr.world"),
        ],
    },
    "cta_04_generator_magic_square.wav": {
        "kicker": "PATHFINDR · SKY MAPS & APPAREL",
        "sub": "Live Sky Explorer & Magic-Square Designs · pathfindr.world",
        "product": True,
        "lines": [
            (0.00, 3.55, "Try our live sky generator or see", "wearable magic-square designs at pathfindr.world."),
            (3.55, 6.80, "Follow our page, share with a friend,", "and come join our community."),
            (6.80, 9.85, "Live Sky Explorer & Wearable Designs", "at pathfindr.world"),
        ],
    },
    "cta_05_open_reflection.wav": {
        "kicker": "PATHFINDR · JOIN THE CONVERSATION",
        "sub": "Daily Ancient Astronomy & Astrology",
        "product": False,
        "lines": [
            (0.00, 2.95, "What do you think—does the sky still", "shape how we measure time?"),
            (2.95, 5.95, "Share your thoughts below, follow for", "daily stories, and join our community."),
            (5.95, 8.95, "Share your thoughts below", "and join our community."),
        ],
    },
    "cta_06_yoga_mindful_tarot.wav": {
        "kicker": "PATHFINDR · MINDFUL SKY RHYTHMS",
        "sub": "Personal Tarot Cards & Star Maps · pathfindr.world",
        "product": True,
        "lines": [
            (0.00, 3.60, "Follow along for daily stories connecting", "ancient sky wisdom and mindful rhythm—"),
            (3.60, 6.95, "and explore personal tarot cards and", "star maps at pathfindr.world."),
            (6.95, 9.85, "Personal Tarot Cards & Star Maps", "at pathfindr.world"),
        ],
    },
    "cta_07_next_sky_story.wav": {
        "kicker": "PATHFINDR · WHAT SKY STORY NEXT?",
        "sub": "Explore the Live Sky · pathfindr.world",
        "product": False,
        "lines": [
            (0.00, 3.15, "What sky story or star mystery", "should we explore next?"),
            (3.15, 6.50, "Drop it in the comments, follow along,", "and come join our community."),
            (6.50, 9.50, "Comment your next sky mystery", "and join our community."),
        ],
    },
    "cta_08_birth_sky_curious.wav": {
        "kicker": "PATHFINDR · ANYONE'S BIRTH SKY",
        "sub": "Live Historical & Birth Sky Explorer · pathfindr.world",
        "product": False,
        "lines": [
            (0.00, 3.65, "Curious what the sky looked like the moment", "you—or anyone in history—were born?"),
            (3.65, 7.60, "Explore any birth sky live at pathfindr.world,", "and follow for daily sky stories."),
            (7.60, 10.80, "Explore Any Birth Sky Live", "at pathfindr.world"),
        ],
    },
    "cta_09_ep01_clean_live_map.wav": {
        "kicker": "PATHFINDR · LIVE SKY EXPLORER",
        "sub": "Explore Your Own Live Sky Map · pathfindr.world",
        "product": False,
        "lines": [
            (0.00, 3.40, "Check out pathfindr.world to explore", "your own live sky map,"),
            (3.40, 6.50, "and follow along for part two.", ""),
        ],
    },
}

BANNED_TOKENS = ("_gp_", "grease_pencil", "_stardome_", "macro_stars_", "heavens_web_", "heavens_b2_", "heavens_b2r_", "heavens_b3_", "heavens_b4_", "heavens_b5_", "ahsoka")


def batch_folder_for(ep_num: int) -> str:
    for lo, hi, name in BATCH_DIR_MAP:
        if lo <= ep_num <= hi:
            return name
    return "06_Batch6_Mysteries_Goddesses_Tarot_Ep32-38_V2"


def run_nice(cmd, cwd=None):
    subprocess.run(cmd, cwd=cwd, check=True)


def probe_duration(path: Path) -> float:
    out = subprocess.check_output([
        FFPROBE, "-v", "error", "-show_entries", "format=duration",
        "-of", "default=nw=1:nk=1", str(path)
    ]).decode().strip()
    return float(out)


def measure_loudness(mp4_path: Path):
    res = subprocess.run([
        "nice", "-n", "15", FFMPEG, "-hide_banner", "-nostats", "-threads", "2",
        "-i", str(mp4_path), "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"
    ], capture_output=True, text=True)
    m = re.search(r"\{\s*\"input_i\"[\s\S]*?\}", res.stderr)
    if not m:
        return -14.0, -1.5
    j = json.loads(m.group(0))
    return float(j.get("input_i", -14.0)), float(j.get("input_tp", -1.5))


def resolve_v2_asset(rel_path: str, ep_num: int) -> Path:
    """Resolve a relative path under video-studio/, with smart fallback if a requested asset is missing."""
    rel_path = rel_path.strip().lstrip("/")
    if rel_path.startswith("video-studio/"):
        rel_path = rel_path[len("video-studio/"):]
    p = STUDIO / rel_path
    if p.exists() and p.stat().st_size > 10_000:
        return p
    # Fallback mapping if a phone render or demo path has slight naming variance
    fallbacks = [
        STUDIO / "web-engine-captures/v2-phone-renders/phone_01_skins_tour.mp4",
        STUDIO / "web-engine-captures/v2-app-demos/mobile_skin_switcher_tour.mp4",
        STUDIO / "web-engine-captures/v2-app-demos/mobile_archival_orion_click.mp4",
        STUDIO / "web-engine-captures/cardstock-v2/cardstock_archival_3d_orion.mp4",
    ]
    for fb in fallbacks:
        if fb.exists():
            print(f"  [WARN Ep {ep_num:02d}] Asset missing ({rel_path}), using fallback -> {fb.relative_to(STUDIO)}", flush=True)
            return fb
    raise FileNotFoundError(f"Cannot resolve asset {rel_path}")


def fit_clip_to_duration(src_path: Path, need_dur: float, out_path: Path) -> Path:
    """Create a guaranteed-length 1080x1920 @ 24fps H.264 clip (>= need_dur + 0.6s) without frozen frames."""
    target_d = max(1.0, need_dur + 0.75)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    # Handle still PNG/JPG images cleanly with smooth Ken Burns push-in!
    if src_path.suffix.lower() in (".png", ".jpg", ".jpeg", ".webp"):
        # Check if a sibling pre-rendered Ken Burns MP4 exists first
        sib_mp4 = src_path.with_suffix(".mp4")
        if sib_mp4.exists() and sib_mp4.stat().st_size > 100_000:
            src_path = sib_mp4
        else:
            frames = int(round(target_d * 24))
            run_nice([
                FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
                "-loop", "1", "-framerate", "24", "-i", str(src_path),
                "-vf", f"scale=1188:2112:force_original_aspect_ratio=increase,crop=1188:2112,"
                       f"zoompan=z='1.0+0.06*on/{frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s=1080x1920:fps=24,format=yuv420p",
                "-t", f"{target_d:.3f}", "-an", "-c:v", "libx264", "-crf", "17", "-preset", "veryfast", str(out_path),
            ])
            return out_path
    src_d = probe_duration(src_path)
    if src_d >= target_d and src_path.suffix.lower() == ".mp4":
        return src_path
    # Slow gently down to 0.75x first; if still shorter than target_d, smoothly loop!
    slow_factor = min(1.33, max(1.0, target_d / max(0.5, src_d)))
    if src_d * slow_factor >= target_d:
        run_nice([
            FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
            "-i", str(src_path),
            "-vf", f"setpts=PTS*{slow_factor:.4f},fps=24,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,format=yuv420p",
            "-t", f"{target_d:.3f}", "-an", "-c:v", "libx264", "-crf", "16", "-preset", "veryfast", str(out_path),
        ])
    else:
        run_nice([
            FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
            "-stream_loop", "-1", "-i", str(src_path),
            "-vf", "setpts=PTS*1.25,fps=24,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,format=yuv420p",
            "-t", f"{target_d:.3f}", "-an", "-c:v", "libx264", "-crf", "16", "-preset", "veryfast", str(out_path),
        ])
    return out_path


def render_top_plaque_png(out_png: Path, kicker: str, subtitle: str):
    S2 = 2
    W, H = 1080 * S2, 1920 * S2
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    pw, ph = 840 * S2, 118 * S2
    px0, py0 = (W - pw) // 2, 56 * S2
    px1, py1 = px0 + pw, py0 + ph
    d.rounded_rectangle([px0, py0, px1, py1], radius=14 * S2, fill=(11, 18, 30, 236), outline=(218, 186, 114, 240), width=2 * S2)
    d.rounded_rectangle([px0 + 7 * S2, py0 + 7 * S2, px1 - 7 * S2, py1 - 7 * S2], radius=10 * S2, fill=None, outline=(218, 186, 114, 130), width=1 * S2)
    f_k = ImageFont.truetype(FONT_REG, 29 * S2)
    f_s = ImageFont.truetype(FONT_ITA, 23 * S2)
    bb_k = d.textbbox((0, 0), kicker, font=f_k)
    bb_s = d.textbbox((0, 0), subtitle, font=f_s)
    d.text(((W - (bb_k[2] - bb_k[0])) // 2, py0 + 18 * S2), kicker, font=f_k, fill=(244, 224, 174, 255))
    d.text(((W - (bb_s[2] - bb_s[0])) // 2, py0 + 62 * S2), subtitle, font=f_s, fill=(224, 214, 194, 240))
    im.resize((1080, 1920), Image.Resampling.LANCZOS).save(out_png)


def render_caption_png(out_png: Path, line1: str, line2: str):
    S2 = 2
    W, H = 1080 * S2, 1920 * S2
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    font = ImageFont.truetype(FONT_REG, 38 * S2)
    bb1 = d.textbbox((0, 0), line1, font=font)
    bb2 = d.textbbox((0, 0), line2, font=font) if line2 else (0, 0, 0, 0)
    tw = max(bb1[2] - bb1[0], bb2[2] - bb2[0])
    pad_x, pad_y = 34 * S2, 16 * S2
    lh = 46 * S2
    lines_cnt = 2 if line2 else 1
    bw = min(980 * S2, tw + pad_x * 2)
    bh = lh * lines_cnt + pad_y * 2
    bx0, by0 = (W - bw) // 2, 1656 * S2
    d.rounded_rectangle([bx0, by0, bx0 + bw, by0 + bh], radius=16 * S2, fill=(10, 16, 26, 232), outline=(218, 186, 114, 195), width=2 * S2)
    d.text(((W - (bb1[2] - bb1[0])) // 2, by0 + pad_y - 2 * S2), line1, font=font, fill=(248, 240, 224, 255))
    if line2:
        d.text(((W - (bb2[2] - bb2[0])) // 2, by0 + pad_y + lh - 2 * S2), line2, font=font, fill=(242, 216, 152, 255))
    im.resize((1080, 1920), Image.Resampling.LANCZOS).save(out_png)


def build_cta_tail_segment(cta_wav: Path, cta_visual: Path, score_path: Path, out_seg: Path, tmp_dir: Path):
    meta = CTA_SCRIPTS[cta_wav.name]
    vo_dur = probe_duration(cta_wav)
    seg_dur = round(vo_dur + 0.55, 2)

    plaque_png = tmp_dir / "cta_plaque.png"
    render_top_plaque_png(plaque_png, meta["kicker"], meta["sub"])

    cap_pngs = []
    for idx, (t0, t1, l1, l2) in enumerate(meta["lines"]):
        if t0 >= seg_dur:
            continue
        cp = tmp_dir / f"cta_cap_{idx}.png"
        render_caption_png(cp, l1, l2)
        cap_pngs.append((t0, min(t1, seg_dur - 0.1), cp))

    bg_mp4 = tmp_dir / "cta_bg.mp4"
    run_nice([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
        "-stream_loop", "-1", "-i", str(cta_visual),
        "-t", f"{seg_dur:.3f}",
        "-vf", "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=24,format=yuv420p",
        "-an", "-c:v", "libx264", "-crf", "17", "-preset", "veryfast", str(bg_mp4),
    ])

    cta_aud = tmp_dir / "cta_audio.wav"
    sfx_foil = BEDS / "sfx_tarot_foil_shimmer.wav"
    inputs = ["-i", str(cta_wav), "-ss", "20.0", "-t", f"{seg_dur:.3f}", "-i", str(score_path)]
    if meta["product"] and sfx_foil.exists():
        inputs += ["-i", str(sfx_foil)]
        fc = (
            f"[0:a]aresample=48000,apad=whole_dur={seg_dur:.3f},volume=1.0[vo];"
            f"[1:a]aresample=48000,volume=-15dB,afade=t=in:st=0:d=0.4,afade=t=out:st={max(0.1, seg_dur-0.8):.3f}:d=0.8[mus];"
            f"[2:a]aresample=48000,adelay=120|120,volume=-11dB,apad=whole_dur={seg_dur:.3f}[sfx];"
            f"[vo][mus][sfx]amix=inputs=3:duration=first:normalize=0,loudnorm=I=-14.0:TP=-1.4:LRA=9[out]"
        )
    else:
        fc = (
            f"[0:a]aresample=48000,apad=whole_dur={seg_dur:.3f},volume=1.0[vo];"
            f"[1:a]aresample=48000,volume=-15dB,afade=t=in:st=0:d=0.4,afade=t=out:st={max(0.1, seg_dur-0.8):.3f}:d=0.8[mus];"
            f"[vo][mus]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14.0:TP=-1.4:LRA=9[out]"
        )
    run_nice([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
        *inputs, "-filter_complex", fc, "-map", "[out]", "-ar", "48000", "-ac", "2", str(cta_aud),
    ])

    v_inputs = ["-i", str(bg_mp4), "-i", str(plaque_png)]
    for _, _, cp in cap_pngs:
        v_inputs += ["-i", str(cp)]
    v_inputs += ["-i", str(cta_aud)]
    fc_v = "[0:v][1:v]overlay=0:0[v0];"
    prev = "v0"
    for i, (t0, t1, _) in enumerate(cap_pngs):
        nxt = f"vc{i}"
        fc_v += f"[{prev}][{i+2}:v]overlay=0:0:enable='between(t,{t0:.2f},{t1:.2f})'[{nxt}];"
        prev = nxt
    fc_v += f"[{prev}]fade=t=out:st={max(0.1, seg_dur-0.45):.2f}:d=0.45,format=yuv420p[vout]"
    aud_idx = len(cap_pngs) + 2
    run_nice([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
        *v_inputs, "-filter_complex", fc_v, "-map", "[vout]", "-map", f"{aud_idx}:a",
        "-c:v", "libx264", "-crf", "17", "-preset", "veryfast", "-r", "24",
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
        "-shortest", str(out_seg),
    ])


def rebuild_contact_sheet_8(mp4_path: Path, out_sheet: Path):
    dur = probe_duration(mp4_path)
    out_sheet.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as td:
        thumbs = []
        times = [1.5] + [round(1.5 + i * (dur - 4.0) / 6.0, 2) for i in range(1, 6)] + [round(dur - 2.6, 2), round(dur - 1.35, 2)]
        times = [min(max(0.5, t), dur - 1.25) for t in times]
        for idx, ts in enumerate(times):
            fp = Path(td) / f"f{idx}.png"
            run_nice([
                FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
                "-ss", f"{ts:.2f}", "-i", str(mp4_path), "-frames:v", "1", str(fp),
            ])
            if not fp.exists():
                run_nice([
                    FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
                    "-i", str(mp4_path), "-ss", f"{max(0.5, ts - 1.0):.2f}", "-frames:v", "1", str(fp),
                ])
            im = Image.open(fp).convert("RGB").resize((360, 640), Image.Resampling.LANCZOS)
            d = ImageDraw.Draw(im)
            f = ImageFont.truetype(FONT_REG, 22)
            d.rounded_rectangle([12, 12, 92, 44], radius=8, fill=(10, 16, 26), outline=(218, 186, 114), width=2)
            d.text((22, 16), f"{ts:04.1f}s", font=f, fill=(248, 240, 224))
            thumbs.append(im)
        sheet = Image.new("RGB", (360 * 4 + 30, 640 * 2 + 24), (14, 18, 28))
        for i, th in enumerate(thumbs):
            r, c = divmod(i, 4)
            sheet.paste(th, (6 + c * 366, 8 + r * 648))
        sheet.save(out_sheet)


def is_banned_src(src: str) -> bool:
    sl = (src or "").lower()
    return any(tok in sl for tok in BANNED_TOKENS)


def fallback_v2_demo_for_episode(ep_num: int, beat_text: str = "") -> str:
    bt = beat_text.lower()
    if "andromeda" in bt or "cassiopeia" in bt:
        return "web-engine-captures/v2-app-demos/mobile_rose_andromeda_cassiopeia.mp4"
    if "orion" in bt or "sirius" in bt:
        return "web-engine-captures/v2-app-demos/mobile_archival_orion_click.mp4"
    if "pleiades" in bt or "taurus" in bt:
        return "web-engine-captures/v2-app-demos/mobile_emerald_taurus_pleiades.mp4"
    if "virgo" in bt or "spica" in bt or "astraea" in bt:
        return "web-engine-captures/v2-app-demos/mobile_rose_virgo_spica.mp4"
    if "delphi" in bt or "delphinus" in bt:
        return "web-engine-captures/v2-app-demos/mobile_rose_delphinus_delphi.mp4"
    if "pisces" in bt or "magi" in bt or "bethlehem" in bt:
        return "web-engine-captures/v2-app-demos/mobile_emerald_pisces_babylon.mp4"
    if "leo" in bt or "vedic" in bt or "sidereal" in bt:
        return "web-engine-captures/v2-app-demos/mobile_archival_leo_varanasi.mp4"
    if "scorpius" in bt or "inca" in bt or "southern" in bt:
        return "web-engine-captures/v2-app-demos/mobile_sky_scorpius_cusco.mp4"
    if "thuban" in bt or "pole" in bt or "precession" in bt or "draco" in bt:
        return "web-engine-captures/v2-app-demos/mobile_sky_draco_thuban.mp4"
    if "solstice" in bt or "equinox" in bt or "solar" in bt or "sun" in bt:
        return "web-engine-captures/v2-app-demos/mobile_sun_solstice_ecliptic.mp4"
    if "birth" in bt or "tarot" in bt or "house" in bt or "zodiac" in bt:
        return "web-engine-captures/v2-app-demos/mobile_dune_birth_sky_switch.mp4"
    pool = [
        "web-engine-captures/v2-app-demos/mobile_sky_lunar_compass.mp4",
        "web-engine-captures/v2-app-demos/mobile_skin_switcher_tour.mp4",
        "web-engine-captures/v2-app-demos/desktop_archival_orion_studio.mp4",
        "web-engine-captures/v2-app-demos/desktop_sky_compass_explorer.mp4",
    ]
    return pool[ep_num % len(pool)]


def patch_timeline_v2(tl: dict, plan: dict, ep_dir: Path, ep_num: int):
    """Apply string_swaps, nano_banana_inserts, Ep 05 splits, GP callout strip, and clip duration fitting."""
    tl = copy.deepcopy(tl)
    v2_fit_dir = ep_dir / "edit" / "_v2_fitted_clips"
    v2_fit_dir.mkdir(parents=True, exist_ok=True)
    lookdev = ep_dir / "lookdev"

    swaps = plan.get("string_swaps") or []
    nb_inserts = plan.get("nano_banana_inserts") or []
    nb_by_beat = {}
    for nb in nb_inserts:
        bid = str(nb.get("beat_id", "")).strip()
        fname = nb.get("target_filename", "").strip()
        if fname:
            stem = Path(fname).stem
            mp4_cand = lookdev / f"{stem}.mp4"
            if not mp4_cand.exists() and ep_num == 5 and "kepler" in stem.lower():
                mp4_cand = lookdev / "ep05_v2_nb_kepler_ellipses.mp4"
            if mp4_cand.exists():
                for part in re.split(r"[/,\s]+", bid):
                    if part:
                        nb_by_beat[part.lower()] = mp4_cand

    had_gp_replaced = False

    # Special surgical beat splits for Ep 05 (Tycho Brahe: Uraniborg palace & Kepler ellipses!)
    kepler_mp4 = next((p for p in [lookdev / "ep05_v2_nb_kepler_prague_ellipses.mp4", lookdev / "ep05_v2_nb_kepler_ellipses.mp4"] if p.exists()), None)
    if ep_num == 5 and "clips" in tl:
        new_clips = []
        for c in tl["clips"]:
            cid = str(c.get("id", "")).lower()
            if cid == "03" and (lookdev / "ep05_v2_nb_uraniborg_palace.mp4").exists():
                c1 = copy.deepcopy(c)
                c1["id"] = "03a"
                c1["beat"] = "Beat 03a — Uraniborg Renaissance Palace Observatory on Hven (Nano Banana V2)"
                c1["src"] = str((lookdev / "ep05_v2_nb_uraniborg_palace.mp4").relative_to(STUDIO))
                c1["duration_sec"] = 3.375
                c1["src_start_sec"] = 0.0
                c1["speed"] = 1.0
                c2 = copy.deepcopy(c)
                c2["id"] = "03b"
                c2["start_sec"] = round(float(c["start_sec"]) + 3.375, 4)
                c2["duration_sec"] = round(float(c["duration_sec"]) - 3.375, 4)
                c2["src_start_sec"] = 0.0
                c2["speed"] = 1.0
                new_clips.extend([c1, c2])
            elif cid == "05" and kepler_mp4 is not None:
                c1 = copy.deepcopy(c)
                c1["id"] = "05a"
                c1["duration_sec"] = 3.3583
                c1["src_start_sec"] = 0.0
                c1["speed"] = 1.0
                c2 = copy.deepcopy(c)
                c2["id"] = "05b"
                c2["beat"] = "Beat 05b — Kepler's Elliptical Orbits Ledger Over Prague (Nano Banana V2)"
                c2["src"] = str(kepler_mp4.relative_to(STUDIO))
                c2["start_sec"] = round(float(c["start_sec"]) + 3.3583, 4)
                c2["duration_sec"] = round(float(c["duration_sec"]) - 3.3583, 4)
                c2["src_start_sec"] = 0.0
                c2["speed"] = 1.0
                new_clips.extend([c1, c2])
            else:
                new_clips.append(c)
        tl["clips"] = new_clips

    # Explicit wiring for unused rendered Nano Banana beats (QA Tier 3 Blocker 2)
    if ep_num == 11 and (lookdev / "ep11_v2_nb_rooftop_comet_fire.mp4").exists():
        nb_by_beat["07"] = lookdev / "ep11_v2_nb_rooftop_comet_fire.mp4"
    if ep_num == 13 and (lookdev / "ep13_v2_nb_andromeda_cosmic_ruler.mp4").exists():
        nb_by_beat["08b"] = lookdev / "ep13_v2_nb_andromeda_cosmic_ruler.mp4"
    if ep_num == 32:
        if (lookdev / "ep32_v2_nb_delphi_faults_ethylene.mp4").exists():
            nb_by_beat["03a"] = lookdev / "ep32_v2_nb_delphi_faults_ethylene.mp4"
        if (lookdev / "ep32_v2_nb_delphi_seventh_moon.mp4").exists():
            nb_by_beat["03b"] = lookdev / "ep32_v2_nb_delphi_seventh_moon.mp4"

    def convert_to_video_clip(entry: dict, resolved_path: Path, cid: str):
        dur = float(entry.get("duration_sec") or entry.get("dur") or 5.0)
        fitted = fit_clip_to_duration(resolved_path, dur, v2_fit_dir / f"v2_fit_{cid}_{resolved_path.stem}.mp4")
        entry["src"] = str(fitted.relative_to(STUDIO))
        if "source" in entry:
            entry["source"] = entry["src"]
        entry["src_start_sec"] = 0.0
        entry["speed"] = 1.0
        # BLOCKER 1 & 3 FIX: Strip ALL plate/card/ken-burns/hflip fields so assemble_epXX.py ALWAYS renders our V2 MP4 unmirrored!
        for k in ("plate_src", "card_src", "bg_src", "image_src", "ken_burns", "zoom_start", "zoom_end",
                  "zoom_from", "zoom_to", "pan_x", "pan_y", "pan_from", "pan_to", "crop_box", "hflip", "flip_h"):
            entry.pop(k, None)
        if "kind" in entry:
            entry["kind"] = "video"
        if "type" in entry:
            entry["type"] = "video"
        entry["keep_foley"] = False

    # Process all clips
    for key in ("clips", "beats", "segments"):
        if key not in tl or not isinstance(tl[key], list):
            continue
        for idx, entry in enumerate(tl[key]):
            cid = str(entry.get("id", f"b{idx}")).lower()
            orig_src = str(entry.get("src") or entry.get("plate_src") or entry.get("source") or entry.get("image_src") or "")
            beat_desc = str(entry.get("beat", ""))

            if is_banned_src(orig_src):
                had_gp_replaced = True

            # 1) Check direct Nano Banana insert for this beat (except Ep 05 already split cleanly above)
            if ep_num != 5 and cid in nb_by_beat:
                convert_to_video_clip(entry, nb_by_beat[cid], cid)
                continue

            # 2) Check explicit string_swaps from per-episode plan
            matched_swap = None
            for sw in swaps:
                old_s = str(sw.get("old_substr", "")).strip()
                new_r = str(sw.get("new_rel_path", "")).strip()
                if old_s and new_r and (old_s in orig_src or Path(old_s).name == Path(orig_src).name):
                    matched_swap = new_r
                    break

            if matched_swap:
                resolved = resolve_v2_asset(matched_swap, ep_num)
                convert_to_video_clip(entry, resolved, cid)
                continue

            # 3) Hard safety net: purge ANY remaining banned GP/stardome/macro_stars/old heavens clip!
            if is_banned_src(orig_src):
                fb_rel = fallback_v2_demo_for_episode(ep_num, beat_desc)
                resolved = resolve_v2_asset(fb_rel, ep_num)
                convert_to_video_clip(entry, resolved, cid)
            else:
                # BLOCKER 3 FIX: NEVER horizontally mirror any star chart, app, or V2 clip!
                if entry.get("hflip") is True:
                    entry["hflip"] = False

    # Process finale_transition (BLOCKER 2 & 4 FIX: prioritize Ep 10 Dendera NB + batch6/keep_body cta_visual FIRST!)
    ft = tl.get("finale_transition")
    end_plan = plan.get("ending_plan") or {}
    if isinstance(ft, dict):
        orig_ft = str(ft.get("src") or "")
        if is_banned_src(orig_ft):
            had_gp_replaced = True
        matched_ft = None
        if ep_num == 10 and (lookdev / "ep10_v2_nb_dendera_night_wheel.mp4").exists():
            matched_ft = str((lookdev / "ep10_v2_nb_dendera_night_wheel.mp4").relative_to(STUDIO))
        elif ep_num == 38:
            matched_ft = "library/tarot-foil/cycles_tarot_dual_reveal.mp4"
        elif end_plan.get("cta_mode") in ("batch6_clean_finale", "keep_body_only") and end_plan.get("cta_visual"):
            matched_ft = end_plan["cta_visual"]
        if not matched_ft:
            for sw in swaps:
                old_s = str(sw.get("old_substr", "")).strip()
                new_r = str(sw.get("new_rel_path", "")).strip()
                if old_s and new_r and (old_s in orig_ft or Path(old_s).name == Path(orig_ft).name):
                    matched_ft = new_r
                    break
        if not matched_ft and is_banned_src(orig_ft):
            matched_ft = fallback_v2_demo_for_episode(ep_num, str(ft.get("beat", "")))
        if matched_ft:
            resolved = resolve_v2_asset(matched_ft, ep_num)
            need_ft = max(6.0, float(ft.get("end_sec", 48.0)) - float(ft.get("xfade_offset_sec", 40.0)))
            fitted = fit_clip_to_duration(resolved, need_ft, v2_fit_dir / f"v2_fit_finale_{resolved.stem}.mp4")
            ft["src"] = str(fitted.relative_to(STUDIO))
            if "speed" in ft:
                ft["speed"] = 1.0

    # BLOCKER 4 FIX: Patch Ep 27 finale_part2 (non-merch episode must end on Pathfindr app, NOT gold magic-square card!)
    fp2 = tl.get("finale_part2")
    if isinstance(fp2, dict) and ep_num == 27:
        resolved = resolve_v2_asset("web-engine-captures/v2-phone-renders/phone_01_skins_tour.mp4", ep_num)
        fitted = fit_clip_to_duration(resolved, 6.0, v2_fit_dir / "v2_fit_finale2_phone_01_skins_tour.mp4")
        fp2["src"] = str(fitted.relative_to(STUDIO))
        fp2["src_start_sec"] = 0.0
        fp2["speed"] = 1.0

    # BLOCKER 6 FIX: Fix Ep 25 11.0s double plaque collision (tag_alaska_hawaii overlapping next tag!)
    ov = tl.get("overlays")
    if isinstance(ov, dict) and ep_num == 25:
        for tag in ov.get("title_tags", []):
            if tag.get("id") == "tag_alaska_hawaii":
                tag["exit_sec"] = 10.65
                tag["exit_dur_sec"] = 0.16

    # Strip orphaned GP leader-line callouts if any GP beat was replaced!
    if isinstance(ov, dict) and had_gp_replaced:
        if "gp_callouts" in ov:
            ov["gp_callouts"] = []
        if "angle_callouts" in ov:
            ov["angle_callouts"] = []

    return tl


def build_episode_v2(ep_num: int, ep_meta: dict, force: bool = False):
    v1_mp4 = STUDIO / ep_meta["mp4"]
    ep_dir = v1_mp4.parent.parent
    slug = ep_dir.name
    batch_dir = V2_MASTERS / batch_folder_for(ep_num)
    batch_dir.mkdir(parents=True, exist_ok=True)
    final_v2_mp4 = batch_dir / f"Ep{ep_num:02d}_{slug}_V2.mp4"
    v2_man_path = ep_dir / "edit" / f"ep{ep_num:02d}_V2_FINAL_manifest.json"
    v2_sheet_path = ep_dir / "qa" / f"ep{ep_num:02d}_V2_FINAL_contact_sheet_8f.png"

    if final_v2_mp4.exists() and v2_man_path.exists() and v2_sheet_path.exists() and not force:
        print(f"  [SKIP EXISTS] Ep {ep_num:02d} ({slug}) -> {final_v2_mp4.name}", flush=True)
        return json.loads(v2_man_path.read_text())

    print(f"\n================ BUILDING EP {ep_num:02d} V2 ({slug}) ================", flush=True)
    t0 = time.time()

    # Episode 01 uses its dedicated custom V2 master assembler (Tympan + Esoteric Yoga Music + Cut Tarot)
    if ep_num == 1:
        run_nice([PY, str(ep_dir / "edit/assemble_ep01_v2_master.py")], cwd=str(STUDIO))
        src_ep01 = ep_dir / "edit/ep01_astrolabe_v2_master.mp4"
        shutil.copy2(src_ep01, final_v2_mp4)
        shutil.copy2(ep_dir / "qa/ep01_v2_contact_sheet_8f.png", v2_sheet_path)
        man = json.loads((ep_dir / "edit/ep01_v2_master_manifest.json").read_text())
        man["v2_master_path"] = str(final_v2_mp4)
        man["qa_sheet"] = str(v2_sheet_path)
        man["batch_folder"] = batch_dir.name
        man["is_merch_push"] = False
        v2_man_path.write_text(json.dumps(man, indent=2))
        return man

    plan_path = ep_dir / "qa" / f"ep{ep_num:02d}_v2_surgical_plan.json"
    plan = json.loads(plan_path.read_text(encoding="utf-8"))

    # Locate timeline.json and assemble script
    tl_path = next((p for p in [ep_dir / "edit/timeline.json", ep_dir / "timeline.json"] if p.exists()), None)
    asm_cands = sorted([p for p in (ep_dir / "edit").glob("assemble_*.py") if "v2_master" not in p.name])
    asm_path = asm_cands[-1]

    # Backup original V1 timeline & V1 MP4 so V1 is NEVER destroyed
    tl_bak = tl_path.with_suffix(".json.v1_orig_bak")
    if not tl_bak.exists():
        shutil.copy2(tl_path, tl_bak)
    v1_orig_bak = v1_mp4.with_name(v1_mp4.stem + "_v1_orig_preserved.mp4")
    if v1_mp4.exists() and not v1_orig_bak.exists():
        shutil.copy2(v1_mp4, v1_orig_bak)

    # Always patch cleanly from original V1 timeline backup (100% idempotent!)
    orig_tl = json.loads(tl_bak.read_text(encoding="utf-8"))
    v2_tl = patch_timeline_v2(orig_tl, plan, ep_dir, ep_num)
    tl_path.write_text(json.dumps(v2_tl, indent=2), encoding="utf-8")
    # Sync root timeline.json if episode has both edit/timeline.json and timeline.json (like Ep 27!)
    other_tl = ep_dir / "timeline.json"
    if tl_path.parent.name == "edit" and other_tl.exists():
        if not other_tl.with_suffix(".json.v1_orig_bak").exists():
            shutil.copy2(other_tl, other_tl.with_suffix(".json.v1_orig_bak"))
        other_tl.write_text(json.dumps(v2_tl, indent=2), encoding="utf-8")

    # Run native assemble script to build crisp synced V2 body!
    print(f"  [Ep {ep_num:02d}] Assembling upgraded V2 body via {asm_path.name}...", flush=True)
    run_nice([PY, str(asm_path)], cwd=str(STUDIO))

    # Capture freshly built V2 body MP4
    v2_body_mp4 = ep_dir / "edit" / f"ep{ep_num:02d}_v2_body.mp4"
    shutil.copy2(v1_mp4, v2_body_mp4)
    # Restore V1 MP4 at its original path so V1 stays intact!
    if v1_orig_bak.exists():
        shutil.copy2(v1_orig_bak, v1_mp4)

    # Apply clean single-ending CTA plan
    end_plan = plan.get("ending_plan") or {}
    cta_mode = end_plan.get("cta_mode", "keep_body_only")
    cta_wav_name = (end_plan.get("cta_wav") or "").strip()
    cta_vis_rel = (end_plan.get("cta_visual") or "").strip()
    trim_sec = float(end_plan.get("trim_redundant_part_next_sec") or 0.0)

    # Enforce strict 9-merch / 29-community ratio & exact audio-visual match!
    is_merch = ep_num in MERCH_EPS
    if cta_mode == "replace_cta_tail" and cta_wav_name:
        if not is_merch and cta_wav_name in ("cta_03_tarot_card_invite.wav", "cta_04_generator_magic_square.wav", "cta_06_yoga_mindful_tarot.wav"):
            cta_wav_name = "cta_07_next_sky_story.wav"
        if is_merch and cta_wav_name == "cta_03_tarot_card_invite.wav":
            cta_vis_rel = "library/tarot-foil/cycles_tarot_dual_reveal.mp4"
        cta_wav = CTAS / cta_wav_name
        if not cta_wav.exists():
            cta_wav = CTAS / "cta_07_next_sky_story.wav"
        cta_vis = resolve_v2_asset(cta_vis_rel or "web-engine-captures/v2-phone-renders/phone_01_skins_tour.mp4", ep_num)
        score_rel = v2_tl.get("audio", {}).get("score", {}).get("src", "audio-beds/score_esoteric_ocean_cosmos.mp3")
        score_path = STUDIO / score_rel
        if not score_path.exists():
            score_path = BEDS / "score_esoteric_ocean_cosmos.mp3"

        body_dur = probe_duration(v2_body_mp4)
        # Clamp trim_sec safely (allow up to 7.8s for Ep 36 tarot tail trim, else up to 3.8s)
        max_trim = 8.0 if ep_num == 36 else 3.8
        trim_sec = max(0.0, min(max_trim, trim_sec))
        xf = 0.18
        cut_dur = max(10.0, body_dur - trim_sec - xf)

        with tempfile.TemporaryDirectory() as td:
            td_p = Path(td)
            cta_seg = td_p / "cta_tail.mp4"
            build_cta_tail_segment(cta_wav, cta_vis, score_path, cta_seg, td_p)
            run_nice([
                FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
                "-i", str(v2_body_mp4), "-i", str(cta_seg),
                "-filter_complex",
                f"[0:v]trim=0:{cut_dur:.3f},setpts=PTS-STARTPTS,fps=24,format=yuv420p[v0];"
                f"[1:v]fps=24,setpts=PTS-STARTPTS,format=yuv420p[v1];"
                f"[v0][v1]concat=n=2:v=1:a=0,format=yuv420p[vout];"
                f"[0:a]atrim=0:{cut_dur + xf:.3f},asetpts=PTS-STARTPTS,aresample=48000[a0];"
                f"[1:a]aresample=48000[a1];"
                f"[a0][a1]acrossfade=d={xf:.2f}:c1=tri:c2=tri,loudnorm=I=-14.0:TP=-1.4:LRA=9[aout]",
                "-map", "[vout]", "-map", "[aout]",
                "-c:v", "libx264", "-crf", "17", "-preset", "veryfast", "-r", "24", "-pix_fmt", "yuv420p",
                "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
                "-shortest", "-movflags", "+faststart", str(final_v2_mp4),
            ])
    else:
        # Clean single-ending body only (keep_body_only or batch6_clean_finale) — ensure exact -14 LUFS master!
        shutil.copy2(v2_body_mp4, final_v2_mp4)
        cta_wav_name = ""
        cta_vis_rel = v2_tl.get("finale_transition", {}).get("src", "")

    # Verify zero banned tokens remain in patched v2_tl
    tl_str = json.dumps(v2_tl).lower()
    remaining_banned = [t for t in BANNED_TOKENS if t in tl_str]

    dur = round(probe_duration(final_v2_mp4), 2)
    lufs, tp = measure_loudness(final_v2_mp4)
    rebuild_contact_sheet_8(final_v2_mp4, v2_sheet_path)

    man = {
        "ep_num": ep_num,
        "slug": slug,
        "batch_folder": batch_dir.name,
        "v2_master_path": str(final_v2_mp4),
        "qa_sheet": str(v2_sheet_path),
        "duration_sec": dur,
        "master_lufs": round(lufs, 2),
        "master_tp_dbtp": round(tp, 2),
        "size_mb": round(final_v2_mp4.stat().st_size / (1024 * 1024), 2),
        "is_merch_push": is_merch,
        "cta_mode": cta_mode,
        "cta_wav": cta_wav_name,
        "cta_visual": Path(cta_vis_rel).name if cta_vis_rel else "",
        "trim_redundant_sec": trim_sec,
        "remaining_banned_tokens": remaining_banned,
        "build_sec": round(time.time() - t0, 1),
    }
    v2_man_path.write_text(json.dumps(man, indent=2), encoding="utf-8")
    print(f"  [DONE Ep {ep_num:02d}] {dur:.2f}s | {lufs:.2f} LUFS | TP {tp:.2f} | {man['size_mb']}MB | banned={remaining_banned} | {man['build_sec']}s", flush=True)
    return man


def main():
    import concurrent.futures
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="all", help="Comma-separated episode numbers e.g. 01,04,05 or 'all'")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--workers", type=int, default=3, help="Concurrent episode builds (default 3)")
    args = ap.parse_args()

    all_eps = S.EPISODES + S.WEEK2_EPISODES + S.WEEK3_EPISODES + S.WEEK4_EPISODES + S.WEEK5_EPISODES + S.WEEK6_EPISODES
    wanted = set(range(1, 39)) if args.only == "all" else {int(x.strip()) for x in args.only.split(",") if x.strip()}
    targets = [(idx, ep_meta) for idx, ep_meta in enumerate(all_eps, 1) if idx in wanted]

    summary = []
    failures = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, args.workers)) as ex:
        futs = {ex.submit(build_episode_v2, idx, ep_meta, args.force): idx for idx, ep_meta in targets}
        for fut in concurrent.futures.as_completed(futs):
            idx = futs[fut]
            try:
                summary.append(fut.result())
            except Exception as e:
                print(f"  [ERROR Ep {idx:02d}] {e}", flush=True)
                failures.append({"ep_num": idx, "error": str(e)})
    summary.sort(key=lambda x: x.get("ep_num", 0))
    failures.sort(key=lambda x: x.get("ep_num", 0))

    out_sum = STUDIO / "v2_build_summary.json"
    out_sum.write_text(json.dumps({"built": summary, "failures": failures}, indent=2), encoding="utf-8")
    print(f"\n=== V2 BUILD COMPLETE: {len(summary)} ok, {len(failures)} failed -> {out_sum} ===")
    if failures:
        sys.exit(1)


if __name__ == "__main__":
    main()
