#!/usr/bin/env python3
"""
Generate 5 distinct AI-generated editorial 9:16 1080p T-shirt showcase videos using
Gemini Omni 1.2 Flash referenced directly to verified V6 Comfort Colors 1717 real-cut mockups.
"""
import concurrent.futures
import json
import subprocess
import time
from pathlib import Path

GEMINI = "/Users/bradleyarakaki/.local/bin/gemini-api"
FFMPEG = "/opt/homebrew/bin/ffmpeg"
FFPROBE = "/opt/homebrew/bin/ffprobe"
MOCKS = Path("/Users/bradleyarakaki/Desktop/Pathfindr/output/merch-mockups/arcane-natal-v6/products")
OUT_DIR = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio/library/tshirt-videos")
OUT_DIR.mkdir(parents=True, exist_ok=True)

JOBS = [
    {
        "id": "tee_01_black_gold_terrace",
        "refs": [MOCKS / "v6_black_male_back.jpg", MOCKS / "v6_black_male_front.jpg"],
        "prompt": (
            "Single unbroken editorial fashion film shot in 9:16 portrait. "
            "A man wears the exact relaxed boxy heavyweight garment-dyed black Comfort Colors 1717 cotton T-shirt "
            "shown in the first reference image (back view with crisp 22k burnished gold circular celestial star map "
            "and clean borderless gold ephemeris chart printed on the back) and the second reference image (front left "
            "chest small gold square emblem). Preserve the exact boxy heavy cotton cut, dropped shoulder drape, faded "
            "charcoal-black garment-dyed shade, and exact fine gold linework print placement without inventing extra logos or boxes. "
            "He stands on a sunlit warm sandstone terrace in golden late-afternoon raking light, starting facing away "
            "so the gold star map back print fills the frame clearly, then slowly turning 90 degrees in a gentle ocean breeze "
            "while the camera glides smoothly closer to highlight the cotton texture and metallic gold stars. "
            "Shallow film depth of field, warm editorial lookbook cinematography, natural ambient breeze, no dialogue, no scene cuts."
        ),
    },
    {
        "id": "tee_02_blossom_pink_studio",
        "refs": [MOCKS / "v6_blossom_fem_back.jpg", MOCKS / "v6_blossom_fem_front.jpg"],
        "prompt": (
            "Single unbroken editorial lookbook shot in 9:16 portrait. "
            "A woman wears the exact relaxed boxy heavyweight garment-dyed blossom pink Comfort Colors 1717 cotton T-shirt "
            "shown in the first reference image (back view with crisp dark obsidian and antique bronze circular star map "
            "and open borderless ephemeris table printed on the back) and the second reference image (front left chest small "
            "square celestial emblem). Keep the exact soft dusty blossom-pink garment-dyed color, relaxed boxy cut, "
            "ribbed crewneck collar, and clean borderless star map print with zero extra boxes or text changes. "
            "Set in a bright sunlit minimalist gallery studio with warm travertine plaster walls and soft drifting botanical "
            "leaf shadows. She turns gracefully from a clear back view into a 3/4 profile while the camera tracks slowly "
            "inward showing the heavy ring-spun cotton fabric and razor-sharp celestial back print. "
            "Soft editorial film grain, sunlit warmth, quiet studio ambience, no dialogue, no scene cuts."
        ),
    },
    {
        "id": "tee_03_white_coastal_morning",
        "refs": [MOCKS / "v6_white_male_back.jpg", MOCKS / "v6_white_male_front.jpg"],
        "prompt": (
            "Single unbroken cinematic lifestyle fashion shot in 9:16 portrait. "
            "A man wears the exact crisp archival white heavyweight relaxed boxy Comfort Colors 1717 cotton T-shirt "
            "shown in the first reference image (back view featuring the fine obsidian and antique bronze Pathfindr circular "
            "star map and borderless ephemeris chart) and second reference image (front left chest small emblem). "
            "Preserve the exact relaxed boxy heavyweight silhouette, thick cotton drape, pure warm white shade, and crisp "
            "copperplate print details with zero distortion or added borders. "
            "Filmed outdoors at a sunlit coastal overlook during soft morning light with calm pale-blue ocean horizon blurred behind him. "
            "The camera smoothly pushes in toward the detailed back star chart as a light breeze ripples the heavyweight cotton, "
            "then orbits slightly to the side profile. Authentic 35mm editorial color grading, soft ocean breeze audio, no dialogue, no cuts."
        ),
    },
    {
        "id": "tee_04_ivory_cream_plaster_sun",
        "refs": [MOCKS / "v6_ivory_fem_back.jpg", MOCKS / "v6_ivory_flat_front.jpg"],
        "prompt": (
            "Single unbroken editorial garment showcase shot in 9:16 portrait. "
            "A woman wears the exact warm archival ivory cream heavyweight relaxed boxy Comfort Colors 1717 cotton T-shirt "
            "shown in the first reference image (back view with crisp dark obsidian and antique bronze circular star map and "
            "open ephemeris lines) and second reference image (exact warm cream ivory fabric shade and small left-chest emblem). "
            "Keep the exact vintage relaxed boxy cut, dropped shoulders, double-needle sleeves, warm cream cotton tone, and "
            "exact circular celestial map print intact. "
            "She stands beside a sunlit warm plaster archway with golden morning light raking gently across the cotton weave "
            "and back print. Smooth slow gimbal arc from direct back view to 3/4 view as she adjusts her hair gently, letting "
            "the heavyweight drape and star map shine. High-craft fashion lookbook cinematography, quiet warm room tone, no dialogue, no cuts."
        ),
    },
    {
        "id": "tee_05_blue_spruce_courtyard",
        "refs": [MOCKS / "v6_blue-spruce_fem_back.jpg", MOCKS / "v6_blue-spruce_flat_front.jpg"],
        "prompt": (
            "Single unbroken editorial fashion showcase shot in 9:16 portrait. "
            "A woman wears the exact deep blue-spruce sage-teal garment-dyed heavyweight relaxed boxy Comfort Colors 1717 "
            "cotton T-shirt shown in the first reference image (back view with crisp burnished 22k gold circular star map and "
            "borderless gold ephemeris table) and second reference image (exact blue-spruce fabric hue and small front-left chest emblem). "
            "Maintain the exact muted garment-dyed blue-spruce color, boxy heavyweight cotton cut, and fine gold star map print "
            "with zero added square borders or altered artwork. "
            "Filmed in a sunlit botanical courtyard with warm golden-hour sunlight grazing the back print so the fine gold "
            "stars and constellations read with museum clarity as she walks two calm steps forward and pauses in 3/4 back profile. "
            "Natural filmic depth of field, soft golden light, subtle courtyard breeze ambience, no dialogue, no scene cuts."
        ),
    },
]

def run_one(job):
    out_mp4 = OUT_DIR / f"{job['id']}.mp4"
    sheet_png = OUT_DIR / f"qa_{job['id']}.png"
    if out_mp4.exists() and out_mp4.stat().st_size > 500_000:
        print(f"[SKIP EXISTS] {out_mp4.name}", flush=True)
        return {"id": job["id"], "mp4": str(out_mp4), "sheet": str(sheet_png), "status": "exists"}
    t0 = time.time()
    cmd = [GEMINI, "video", job["prompt"], "-m", "gemini-omni-1.2-flash", "--aspect-ratio", "9:16", "--resolution", "1080p", "--out", str(out_mp4)]
    for r in job["refs"]:
        cmd += ["-i", str(r)]
    print(f"[START] {job['id']} ...", flush=True)
    res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    if res.returncode != 0:
        print(f"[FAIL] {job['id']}: {res.stdout}", flush=True)
        return {"id": job["id"], "status": "failed", "error": res.stdout}
    # Normalize to clean 1080x1920 @ 24fps yuv420p + extract 4-frame contact sheet
    norm_mp4 = OUT_DIR / f"_{job['id']}_norm.mp4"
    subprocess.run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(out_mp4),
        "-vf", "fps=24,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,format=yuv420p",
        "-c:v", "libx264", "-crf", "17", "-preset", "medium", "-movflags", "+faststart",
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
        str(norm_mp4),
    ], check=True)
    norm_mp4.replace(out_mp4)
    # 4-frame strip for visual QA
    dur = float(subprocess.check_output([FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", str(out_mp4)]).decode().strip())
    ts = [0.5, dur * 0.35, dur * 0.68, max(0.6, dur - 0.5)]
    f_args = []
    for k, t in enumerate(ts):
        fp = OUT_DIR / f"_tmp_{job['id']}_{k}.png"
        subprocess.run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", f"{t:.2f}", "-i", str(out_mp4), "-vframes", "1", str(fp)], check=True)
        f_args.append(fp)
    subprocess.run([
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(f_args[0]), "-i", str(f_args[1]), "-i", str(f_args[2]), "-i", str(f_args[3]),
        "-filter_complex", "[0:v]scale=360:640[a];[1:v]scale=360:640[b];[2:v]scale=360:640[c];[3:v]scale=360:640[d];[a][b][c][d]hstack=inputs=4[out]",
        "-map", "[out]", str(sheet_png),
    ], check=True)
    for fp in f_args:
        fp.unlink(missing_ok=True)
    print(f"[DONE {time.time()-t0:.1f}s] {out_mp4.name} ({dur:.2f}s) -> {sheet_png.name}", flush=True)
    return {"id": job["id"], "mp4": str(out_mp4), "sheet": str(sheet_png), "duration_sec": round(dur, 2), "status": "ok"}

def main():
    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex:
        futs = [ex.submit(run_one, j) for j in JOBS]
        for fut in concurrent.futures.as_completed(futs):
            results.append(fut.result())
    results.sort(key=lambda x: x["id"])
    (OUT_DIR / "manifest.json").write_text(json.dumps(results, indent=2))
    print(json.dumps(results, indent=2))

if __name__ == "__main__":
    main()
