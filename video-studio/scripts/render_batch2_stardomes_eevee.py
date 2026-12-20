#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Batch 2 Geodesic Star-Dome Unfolding Cutout Hero Renderer
Sequentially renders all 7 Batch 2 Episodes' Geodesic Star-Dome scenes (Look B Twilight Indigo +
real smoked-obsidian mirror floor reflection + Ahsoka translucent pulsing laser shaders +
magic unfolding dome wave + narration-driven color shifts + targeted GN constellation highlights).

Run with:
  /opt/homebrew/bin/blender --background --python-exit-code 1 --python video-studio/scripts/render_batch2_stardomes_eevee.py -- --only ep08,ep09
"""

import argparse
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, "/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/tools")
import bpy
import stardome_studio_lib as sd

STUDIO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio")

SPECS = {
    "ep08": {
        "dir": STUDIO_ROOT / "episodes" / "08-enheduanna-ur",
        "cutout": STUDIO_ROOT / "episodes" / "08-enheduanna-ur" / "lookdev" / "cutout_enheduanna.png",
        "out_mp4": STUDIO_ROOT / "episodes" / "08-enheduanna-ur" / "blender" / "ep08_stardome_enheduanna.mp4",
        "qa_png": STUDIO_ROOT / "episodes" / "08-enheduanna-ur" / "qa" / "ep08_stardome_qa.png",
        "base_color": (1.0, 0.58, 0.08),    # Warm Sumerian Lunar Gold
        "end_color": (0.06, 0.74, 1.0),     # Shifts to Ahsoka Lunar Cyan
        "highlight_constellations": ["ConstArt_Cassiopeia", "ConstArt_Perseus"],
        "highlight_color": (1.0, 0.66, 0.12),
        "sky_offset": 0.0,
        "frames": 96,
    },
    "ep09": {
        "dir": STUDIO_ROOT / "episodes" / "09-babylon-sky-temples",
        "cutout": STUDIO_ROOT / "episodes" / "09-babylon-sky-temples" / "assets" / "cutout_babylon_priestess.png",
        "out_mp4": STUDIO_ROOT / "episodes" / "09-babylon-sky-temples" / "blender" / "ep09_stardome_babylon.mp4",
        "qa_png": STUDIO_ROOT / "episodes" / "09-babylon-sky-temples" / "qa" / "ep09_stardome_qa.png",
        "base_color": (1.0, 0.56, 0.08),    # Babylon Amber Gold
        "end_color": (0.94, 0.30, 0.54),    # Shifts to Sacred Rose-Gold
        "highlight_constellations": ["ConstArt_Taurus", "ConstArt_Gemini", "ConstArt_Aries"],
        "highlight_color": (1.0, 0.70, 0.14),
        "sky_offset": 45.0,
        "frames": 96,
    },
    "ep10": {
        "dir": STUDIO_ROOT / "episodes" / "10-dendera-zodiac-egypt",
        "cutout": STUDIO_ROOT / "episodes" / "10-dendera-zodiac-egypt" / "assets" / "cutout_egyptian_astronomer.png",
        "out_mp4": STUDIO_ROOT / "episodes" / "10-dendera-zodiac-egypt" / "blender" / "ep10_stardome_dendera.mp4",
        "qa_png": STUDIO_ROOT / "episodes" / "10-dendera-zodiac-egypt" / "qa" / "ep10_stardome_qa.png",
        "base_color": (0.04, 0.80, 0.72),   # Egyptian Desert Turquoise
        "end_color": (1.0, 0.60, 0.10),     # Shifts to Solar Hathor Gold
        "highlight_constellations": ["ConstArt_Leo", "ConstArt_Taurus", "ConstArt_Pisces"],
        "highlight_color": (1.0, 0.64, 0.10),
        "sky_offset": 120.0,
        "frames": 96,
    },
    "ep11": {
        "dir": STUDIO_ROOT / "episodes" / "11-caroline-herschel-comets",
        "cutout": STUDIO_ROOT / "episodes" / "11-caroline-herschel-comets" / "assets" / "cutout_caroline_herschel.png",
        "out_mp4": STUDIO_ROOT / "episodes" / "11-caroline-herschel-comets" / "blender" / "ep11_stardome_caroline.mp4",
        "qa_png": STUDIO_ROOT / "episodes" / "11-caroline-herschel-comets" / "qa" / "ep11_stardome_qa.png",
        "base_color": (0.06, 0.76, 1.0),    # Icy Comet Cyan
        "end_color": (0.36, 0.86, 1.0),     # Pale Starlight Ice
        "highlight_constellations": ["ConstArt_Andromeda", "ConstArt_Cassiopeia"],
        "highlight_color": (1.0, 0.74, 0.18),
        "sky_offset": 5.0,
        "frames": 96,
    },
    "ep12": {
        "dir": STUDIO_ROOT / "episodes" / "12-zodiac-precession-sky",
        "cutout": STUDIO_ROOT / "episodes" / "12-zodiac-precession-sky" / "assets" / "cutout_stargazer_precession.png",
        "out_mp4": STUDIO_ROOT / "episodes" / "12-zodiac-precession-sky" / "blender" / "ep12_stardome_precession.mp4",
        "qa_png": STUDIO_ROOT / "episodes" / "12-zodiac-precession-sky" / "qa" / "ep12_stardome_qa.png",
        "base_color": (1.0, 0.58, 0.08),    # Tropical Gold ->
        "end_color": (0.36, 0.44, 1.0),     # Sidereal Violet-Cyan
        # Sequential zodiac lighting right on Leda's words: Aries -> Pisces -> Aquarius/Pegasus!
        "highlight_schedule": [
            {"names": ["ConstArt_Aries", "ConstArt_Taurus"], "color": (1.0, 0.62, 0.08), "on_frame": 28, "off_frame": 54},
            {"names": ["ConstArt_Pisces", "ConstArt_Andromeda"], "color": (0.06, 0.84, 1.0), "on_frame": 52, "off_frame": 80},
            {"names": ["ConstArt_Aquarius", "ConstArt_Pegasus", "ConstArt_Cassiopeia"], "color": (0.68, 0.34, 1.0), "on_frame": 78, "off_frame": 108},
        ],
        "sky_offset": 15.0,
        "frames": 108,
    },
    "ep13": {
        "dir": STUDIO_ROOT / "episodes" / "13-henrietta-swan-leavitt",
        "cutout": STUDIO_ROOT / "episodes" / "13-henrietta-swan-leavitt" / "assets" / "cutout_henrietta_leavitt.png",
        "out_mp4": STUDIO_ROOT / "episodes" / "13-henrietta-swan-leavitt" / "blender" / "ep13_stardome_henrietta.mp4",
        "qa_png": STUDIO_ROOT / "episodes" / "13-henrietta-swan-leavitt" / "qa" / "ep13_stardome_qa.png",
        "base_color": (0.08, 0.70, 1.0),    # Deep Cosmic Cyan
        "end_color": (1.0, 0.66, 0.16),     # Pulsing Cepheid Starlight Gold
        "highlight_constellations": ["ConstArt_Cepheus", "ConstArt_Cygnus", "ConstArt_Cassiopeia"],
        "highlight_color": (1.0, 0.72, 0.16),
        "sky_offset": 340.0,
        "frames": 96,
    },
    "ep14": {
        "dir": STUDIO_ROOT / "episodes" / "14-cecilia-payne-starlight",
        "cutout": STUDIO_ROOT / "episodes" / "14-cecilia-payne-starlight" / "assets" / "cutout_cecilia_payne.png",
        "out_mp4": STUDIO_ROOT / "episodes" / "14-cecilia-payne-starlight" / "blender" / "ep14_stardome_cecilia.mp4",
        "qa_png": STUDIO_ROOT / "episodes" / "14-cecilia-payne-starlight" / "qa" / "ep14_stardome_qa.png",
        "base_color": (1.0, 0.64, 0.12),    # Warm Starlight Gold
        "end_color": (0.98, 0.24, 0.44),    # Hydrogen-Alpha Balmer Ruby Rose
        "highlight_constellations": ["ConstArt_Perseus", "ConstArt_Cassiopeia", "ConstArt_Auriga"],
        "highlight_color": (0.06, 0.86, 1.0),  # Balmer-Beta Electric Cyan
        "sky_offset": 0.0,
        "frames": 96,
    },
}


def render_one(ep_id: str, res_scale: float = 0.667, samples: int = 10):
    cfg = SPECS[ep_id]
    cutout = cfg["cutout"]
    if not cutout.exists():
        raise FileNotFoundError(f"Missing cutout for {ep_id}: {cutout}")

    frames = cfg["frames"]
    scene, standee, cam = sd.setup_stardome_scene(
        cutout_png=cutout,
        base_color=cfg["base_color"],
        end_color=cfg["end_color"],
        highlight_constellations=cfg.get("highlight_constellations"),
        highlight_color=cfg.get("highlight_color", (1.0, 0.62, 0.10)),
        highlight_schedule=cfg.get("highlight_schedule"),
        start_frame=1,
        end_frame=frames,
        unfold_start=4,
        unfold_end=34,
        color_shift_start=38,
        color_shift_end=frames - 10,
        sky_frame_offset=cfg["sky_offset"],
        camera_drift=True,
        cutout_height_m=1.74,
        samples=samples,
    )

    # Render cleanly at 720x1280 (res_scale=0.667) -> Lanczos upscale to 1080x1920 for 2.3x faster EEVEE!
    scene.render.resolution_x = int(round(1080 * res_scale / 2) * 2)
    scene.render.resolution_y = int(round(1920 * res_scale / 2) * 2)
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"

    tmp_dir = cfg["dir"] / "blender" / f"tmp_stardome_{ep_id}"
    tmp_dir.mkdir(parents=True, exist_ok=True)
    cfg["out_mp4"].parent.mkdir(parents=True, exist_ok=True)
    cfg["qa_png"].parent.mkdir(parents=True, exist_ok=True)

    scene.render.filepath = str(tmp_dir / "frame_")
    t0 = time.time()
    bpy.ops.render.render(animation=True)
    elapsed = time.time() - t0
    print(f"[{ep_id}] Rendered {frames} frames in {elapsed:.1f}s ({elapsed/frames:.2f}s/frame)", flush=True)

    # Save crisp late-mid QA PNG (unfolded + color shifted + highlighted!)
    qa_f = int(frames * 0.72)
    qa_src = tmp_dir / f"frame_{qa_f:04d}.png"
    if qa_src.exists():
        cfg["qa_png"].write_bytes(qa_src.read_bytes())

    # Encode crisp 1080x1920 @ 24fps H.264 MP4
    cmd = [
        "/opt/homebrew/bin/ffmpeg", "-y", "-framerate", "24",
        "-start_number", "1",
        "-i", str(tmp_dir / "frame_%04d.png"),
        "-vf", "scale=1080:1920:flags=lanczos",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "17", "-preset", "medium",
        "-movflags", "+faststart", str(cfg["out_mp4"]),
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for p in tmp_dir.glob("frame_*.png"):
        p.unlink()
    print(f"[{ep_id}] Encoded -> {cfg['out_mp4']}", flush=True)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="all")
    ap.add_argument("--res-scale", type=float, default=0.667)
    ap.add_argument("--samples", type=int, default=10)
    args = ap.parse_args(argv)
    targets = list(SPECS.keys()) if args.only == "all" else [x.strip() for x in args.only.split(",")]
    for ep_id in targets:
        print(f"=== STAR-DOME HERO RENDER: {ep_id.upper()} ===", flush=True)
        render_one(ep_id, res_scale=args.res_scale, samples=args.samples)


if __name__ == "__main__":
    main()
