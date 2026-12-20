#!/usr/bin/env python3
"""
Reads all video-studio/episodes/*/qa/ep*_v2_surgical_plan.json files,
generates every requested Nano Banana 2K 9:16 editorial plate (locked to Style Bible
plate_01_diorama_workbench.png) in parallel, AND creates a smooth 6.5s Ken Burns
1080x1920 @ 24fps MP4 beside each PNG for instant surgical drop-in!
Idempotent: skips any PNG/MP4 that already exists.
"""
import concurrent.futures
import json
import subprocess
import time
from pathlib import Path

STUDIO = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio")
GEMINI = "/Users/bradleyarakaki/.local/bin/gemini-api"
FFMPEG = "/opt/homebrew/bin/ffmpeg"
STYLE_REF = str(STUDIO / "style-plates/plate_01_diorama_workbench.png")


def collect_jobs():
    jobs = []
    for p in sorted((STUDIO / "episodes").glob("*/qa/ep*_v2_surgical_plan.json")):
        d = json.loads(p.read_text(encoding="utf-8"))
        slug = d["slug"]
        ep_num = d["ep_num"]
        lookdev = STUDIO / "episodes" / slug / "lookdev"
        lookdev.mkdir(parents=True, exist_ok=True)
        for nb in (d.get("nano_banana_inserts") or []):
            fname = nb.get("target_filename", "").strip()
            if not fname:
                continue
            if not fname.endswith(".png"):
                fname += ".png"
            # Reuse Ep 05 already-verified Kepler plate if filename differs slightly
            if ep_num == 5 and "kepler" in fname.lower():
                existing = lookdev / "ep05_v2_nb_kepler_ellipses.png"
                target = lookdev / fname
                if existing.exists() and not target.exists():
                    target.write_bytes(existing.read_bytes())
            png_path = lookdev / fname
            mp4_path = lookdev / (Path(fname).stem + ".mp4")
            prompt = nb.get("prompt", "").strip()
            if "ZERO text" not in prompt and "NO TEXT" not in prompt.upper():
                prompt += " Vertical 9:16 editorial history-book gouache and warm espresso ink illustration on sunlit cotton parchment (#FAF3E6), After Skool tactile diorama style matching reference image. ZERO text, ZERO letters, ZERO numbers, ZERO borders."
            jobs.append({
                "ep_num": ep_num,
                "slug": slug,
                "png": png_path,
                "mp4": mp4_path,
                "prompt": prompt,
            })
    return jobs


def make_ken_burns_mp4(png_path: Path, mp4_path: Path):
    # Smooth 6.5s (156 frames @ 24fps) gentle 1.00 -> 1.07 editorial push-in, 1080x1920 yuv420p
    frames = 156
    subprocess.run([
        "nice", "-n", "15", FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
        "-loop", "1", "-framerate", "24", "-i", str(png_path),
        "-vf", f"scale=1188:2112:force_original_aspect_ratio=increase,crop=1188:2112,"
               f"zoompan=z='1.0+0.07*on/{frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s=1080x1920:fps=24,"
               f"format=yuv420p",
        "-t", "6.5", "-an", "-c:v", "libx264", "-crf", "17", "-preset", "veryfast", "-movflags", "+faststart",
        str(mp4_path),
    ], check=True)


def run_one(job):
    png = job["png"]
    mp4 = job["mp4"]
    t0 = time.time()
    if not png.exists() or png.stat().st_size < 100_000:
        for attempt in range(3):
            res = subprocess.run([
                GEMINI, "image", job["prompt"],
                "-m", "gemini-nano-banana-3",
                "-i", STYLE_REF,
                "--aspect-ratio", "9:16", "--image-size", "2K",
                "--output-mime-type", "image/png",
                "--out", str(png),
            ], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
            if res.returncode == 0 and png.exists() and png.stat().st_size > 100_000:
                break
            time.sleep(5 * (attempt + 1))
        else:
            return {"ep": job["ep_num"], "file": png.name, "status": "failed", "err": res.stdout[-300:]}
    if not mp4.exists() or mp4.stat().st_size < 100_000:
        make_ken_burns_mp4(png, mp4)
    print(f"  [NB DONE {time.time()-t0:.1f}s] Ep {job['ep_num']:02d} -> {png.name} + {mp4.name}", flush=True)
    return {"ep": job["ep_num"], "file": png.name, "status": "ok"}


def main():
    jobs = collect_jobs()
    print(f"Collected {len(jobs)} Nano Banana surgical insert jobs across completed plans.", flush=True)
    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        futs = [ex.submit(run_one, j) for j in jobs]
        for f in concurrent.futures.as_completed(futs):
            results.append(f.result())
    ok = sum(1 for r in results if r["status"] == "ok")
    fail = [r for r in results if r["status"] != "ok"]
    print(f"FINISHED NB BATCH: {ok}/{len(results)} ok, {len(fail)} failed.")
    if fail:
        print("FAILED:", json.dumps(fail, indent=2))


if __name__ == "__main__":
    main()
