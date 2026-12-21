#!/usr/bin/env python3
"""
Generate pre-rendered studio narrator audio clips + subtle ambient yoga music
for Map of the Heavens Guided Sky Walkthrough.

Locked narrator voice:
  - Engine: Gemini 3.8 Flash TTS (`gemini-3.8-flash-tts`)
  - Voice:  `Leda` (locked master voice — ZERO voice switching or OS fallback!)
  - Loudness: EBU R128 -14.2 LUFS / -1.4 dBTP, 24 kHz mono MP3 @ 128 kbps

Subtle yoga background bed:
  - Engine: Lyria 3.5 (`lyria-3.5`)
  - Mastered: Seamlessly crossfaded loop, gentle warm low-pass, -24 LUFS stereo MP3 @ 128 kbps
"""
import argparse
import hashlib
import json
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "heavens" / "assets" / "audio" / "guide"
OUT_DIR.mkdir(parents=True, exist_ok=True)
HASH_FILE = OUT_DIR / ".clip_hashes.json"

STYLE = (
    "Warm, cozy, intimate close-mic storytelling; genuinely human, calm, and "
    "conversational like a knowledgeable friend showing you the night sky, "
    "natural unhurried pacing, zero announcer polish, zero whisperiness."
)

CLIPS = [
    # Lesson I — Basics (6 steps: Ground-Up Astrology & Sky 101 using Kyle's June 20, 1991 chart)
    (
        "basics_1",
        "Hey, welcome to Pathfindr! Ever wonder why a daily Gemini horoscope hits spot-on one day and totally misses the next? Let's use a real chart — Kyle, born June 20th, 1991 — to show you why. Gold diamonds lock a permanent snapshot of where the sky stood at Kyle's birth, like personal trigger points. Glowing blue rings track tonight's live planets. Whenever a live planet lines up with one of Kyle's gold spots, his day lights up! Let's meet the planets.",
    ),
    (
        "basics_2",
        "Background stars stay fixed like a clock face, while the Sun, Moon, and planets glide along this golden track — called the Ecliptic — like moving hands. Each planet handles one simple part of life: the Sun is your core self, the Moon is your mood, Mercury is your mind, Venus is love and money, and Jupiter is growth and luck. See that glowing blue ring? That's live Jupiter moving tonight. Next, what gives each planet its style?",
    ),
    (
        "basics_3",
        "The twelve zodiac signs! That golden circle splits into twelve slices, each coloring how a planet acts. The planet is the what; the sign is the how. On June 20th, 1991, Kyle's Sun sat in Gemini — making his core self quick, curious, and playful. Move that exact same Sun into Taurus, and it turns steady, patient, and grounded. Everyone born that day shares a Gemini Sun — so what makes Kyle's chart uniquely his?",
    ),
    (
        "basics_4",
        "His exact birth minute and birthplace! Because Earth spins all day, 8:30 AM in Virginia locked Leo rising on the Eastern horizon — Kyle's Rising sign. That sets twelve Houses around his wheel, like rooms of life: Self, Home, Love, Career, and Friends. On Kyle's June 20th chart, his Gemini Sun lands in House 11 — Friends and Future — while his Venus sits in House 1, Self. Planet is what, sign is how, house is where. Next, how does tonight's sky trigger it?",
    ),
    (
        "basics_5",
        "Through an Aspect — the angle between a live planet tonight and one of Kyle's frozen gold spots, showing whether they team up or tug. On this compass, you stand at center on Earth. The gold hand stays locked on Kyle's June 20th Gemini Sun. The blue hand tracks tonight's live Jupiter, bringing growth. Like musical chords, clean angles set the vibe. Watch live Jupiter glide around the ring!",
    ),
    (
        "basics_6",
        "A third of the circle, a 120-degree Trine, feels like a tailwind: confidence flows and doors open easily. A quarter turn, a 90-degree Square, sparks restless tension pushing you to act. Straight across, a 180-degree Opposition is a tug-of-war asking for balance. Now watch a real date on Kyle's actual sky — October 27th, 2026! Live Venus, love and money, forms an exact 120-degree Trine to Kyle's June 20th Gemini Sun in House 11, bringing easy flow with friends, money, and future plans.",
    ),
    # Lesson II — Your Sky Now (3 steps: Collective Weather vs. Kyle's Real Live Transits)
    (
        "transits_1",
        "Now let's put Kyle's chart into live action. Remember the two layers: everyone on Earth shares tonight's glowing blue planets — that's the collective sky weather. What makes today personal to Kyle are his frozen gold diamonds from June 20th, 1991. Whenever a live blue planet glides into a clean angle with one of Kyle's gold birth spots, a glowing beam lights up — showing which exact part of his life is activated today.",
    ),
    (
        "transits_2",
        "Instead of a vague daily horoscope, look at a real transit on Kyle's sky: August 25th, 2026! Live Jupiter, the planet of growth and luck, lands directly on top of Kyle's frozen Birth Jupiter and Venus in Leo, inside House 1, Self. When growth lands straight on your love-and-money planet in your own front room, astrologers read it as a rare once-in-twelve-years boost for confidence, creative projects, and fresh income.",
    ),
    (
        "transits_3",
        "Not every transit lasts the same length! Watch the fast Moon on November 6th, 2026: it races straight across Kyle's frozen Libra Moon in House 3, shifting his daily mood and conversations for just six to twenty-four hours. Meanwhile, slow giants like Jupiter and Saturn move like heavy tides across Kyle's wheel — shaping big life chapters across whole months and years.",
    ),
    # Lesson III — Aspects (5 steps: Dynamic 2D Compass <-> Real Star Map on Exact 2026 Dates for Kyle!)
    (
        "aspects_1",
        "Let's walk through all five major angles using both this clean Sky Compass and real dates on Kyle's star map. First, a zero-degree Conjunction: both planets stack at the exact same spot, blending their energies into one spotlight. Watch it happen on Kyle's real sky on August 25th, 2026 — live Jupiter stacks dead-on Kyle's birth Venus and Jupiter in Leo, fusing growth directly with his confidence and money energy.",
    ),
    (
        "aspects_2",
        "Next, a 60-degree Sextile — one sixth of the circle, like a friendly green light when you decide to take it. Now jump to Kyle's real sky on September 6th, 2026! Live Jupiter in Leo forms an exact 60-degree Sextile to Kyle's frozen Libra Moon in House 3 — opening an easy window for uplifting talks, creative writing, or music if he leans into it.",
    ),
    (
        "aspects_3",
        "Now a 90-degree Square — a sharp quarter turn that creates productive friction until you make a move. Watch it hit Kyle's actual sky on September 21st, 2026! The live Sun in Virgo forms a crisp 90-degree corner to Kyle's frozen June 20th Gemini Sun. Virgo wants neat details while Gemini wants ten ideas at once — sparking restless pressure to cut clutter and act.",
    ),
    (
        "aspects_4",
        "Next, a 120-degree Trine — one third of the circle, the smoothest natural tailwind in astrology. Jump to Kyle's real sky on October 27th, 2026! Live Venus in Libra forms an exact 120-degree Trine to Kyle's Gemini Sun in House 11. Both are breezy social signs working in harmony — making connection, creative flow, and money conversations feel effortless.",
    ),
    (
        "aspects_5",
        "Finally, a 180-degree Opposition — straight across the wheel like a full mirror. Look at Kyle's real sky on December 20th, 2026, exactly six months opposite his June 20th birthday! The live Sun in Sagittarius stands 180 degrees across from Kyle's birth Gemini Sun — pulling between big-picture adventure and everyday details, asking for steady balance.",
    ),
    # Lesson IV — Retrograde (4 steps: Highway Passing-Lane Illusion + Kyle's Real Dec 2026 Jupiter Rx)
    (
        "retrograde_1",
        "You've probably heard people panic about Retrograde — but planets never actually reverse their orbits in space! Watch tonight's sky: normally, a planet like Jupiter drifts steadily forward along that golden track night after night. So why does it suddenly look like it reverses?",
    ),
    (
        "retrograde_2",
        "Step above the solar system! Inner planets like Mercury and Venus lap Earth on the faster inner lane, while Earth laps outer planets from Mars through Pluto on the inner lane. Think of Earth and Jupiter as two cars on a circular track: Earth drives in the faster inner lane, while Jupiter cruises slower outside. Right as Earth catches up in the passing lane, Jupiter appears to hit the brakes and pause against the distant stars.",
    ),
    (
        "retrograde_3",
        "As Earth zips past Jupiter, our line of sight paints a backward loop across the sky — just like a slower car looking like it drifts backward out your side window! In December 2026, live Jupiter actually goes retrograde right inside Kyle's Leo House 1. Instead of doom, astrologers read retrograde as a chill pit-stop: pause, revisit old ideas, and polish what you started.",
    ),
    (
        "retrograde_4",
        "Once Earth rounds the bend and pulls ahead, our sightline straightens right back out. The planet pauses one last time, then glides forward again — time to put those polished plans back into motion!",
    ),
    # Lesson V — Signs vs Stars (3 steps: Seasonal Slices vs. Real Drifting Constellations)
    (
        "precession_1",
        "Ever notice your zodiac sign doesn't line up perfectly with the star constellation behind it? Here's the simple reason! Western astrology ties the twelve zodiac slices directly to Earth's four seasons — starting zero degrees Aries on the first day of Spring, and placing Kyle's June 20th Gemini Sun right before the first day of Summer.",
    ),
    (
        "precession_2",
        "Two thousand years ago, the vernal equinox sat in Aries, and Earth's slow twenty-six-thousand-year axial wobble like a spinning top has shifted that seasonal equinox point westward across the background stars ever since. Watch time roll forward from ancient Greece to today as the seasonal signs and real star constellations drift about one full slice apart!",
    ),
    (
        "precession_3",
        "That's why Pathfindr shows you both honestly side by side: the twelve clean seasonal slices along the golden track for astrology, and the real, uneven background constellations right behind them. So Kyle's June 20th Sun stays right at the edge of seasonal Gemini — while you still see the exact real night sky overhead.",
    ),
    # Lesson VI — Elements (4 steps: Fire, Earth, Air, Water on Kyle's Real June 20, 1991 Chart!)
    (
        "elements_1",
        "Now let's make the four Elements effortless by reading Kyle's own June 20th chart! Every sign belongs to Fire, Earth, Air, or Water. First, Fire — Aries, Leo, and Sagittarius — brings spark, courage, and bold creative drive. Kyle's chart is packed with Fire: his Leo Rising, Venus, Mars, and Jupiter all glow in Leo, fueling bold presence and passion.",
    ),
    (
        "elements_2",
        "Next, Earth — Taurus, Virgo, and Capricorn — brings patience, practical craft, and turning ideas into real results. On Kyle's June 20th chart, Uranus and Neptune sit in Capricorn, giving him a grounded streak for building lasting tools and long-term plans.",
    ),
    (
        "elements_3",
        "Next, Air — Gemini, Libra, and Aquarius — is all about ideas, conversation, music, and fresh perspective. Kyle's two biggest personal lights are both Air: his curious Gemini Sun and his harmony-loving Libra Moon — which is why he naturally thinks fast and connects through ideas and sound.",
    ),
    (
        "elements_4",
        "Finally, Water — Cancer, Scorpio, and Pisces — brings gut instinct, memory, and deep emotional honesty. On Kyle's chart, his Mercury in Cancer and Pluto in Scorpio give him strong intuition under the hood. Put Fire, Earth, Air, and Water together with Planet, Sign, House, and Aspect — and you can read any sky!",
    ),
    # Finale Outro
    (
        "outro_1",
        "And now the whole sky is yours! Tap outside the circle anytime to explore the full starfield, tap your Sun or Moon to check tonight's live beams, or punch in your own birth date and watch Pathfindr map your personal sky.",
    ),
]


def text_hash(txt: str) -> str:
    return hashlib.sha256((STYLE + "\n" + txt).encode("utf-8")).hexdigest()[:16]


def load_hashes() -> dict:
    if HASH_FILE.exists():
        try:
            return json.loads(HASH_FILE.read_text())
        except Exception:
            return {}
    return {}


def save_hashes(h: dict) -> None:
    HASH_FILE.write_text(json.dumps(h, indent=2) + "\n")


def probe_mp3(path: Path) -> dict:
    probe = subprocess.run(
        [
            "ffprobe", "-v", "error",
            "-show_entries", "format=duration,size",
            "-of", "json",
            str(path),
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(probe.stdout)["format"]


def synthesize_one(clip_id: str, text: str, saved_hashes: dict, force: bool = False) -> dict:
    mp3_path = OUT_DIR / f"{clip_id}.mp3"
    cur_hash = text_hash(text)
    if not force and mp3_path.exists() and mp3_path.stat().st_size > 10000 and saved_hashes.get(clip_id) == cur_hash:
        info = probe_mp3(mp3_path)
        return {
            "id": clip_id,
            "file": f"assets/audio/guide/{clip_id}.mp3",
            "duration_sec": round(float(info["duration"]), 2),
            "size_bytes": int(info["size"]),
            "cached": True,
        }

    with tempfile.TemporaryDirectory() as tmp:
        raw_wav = Path(tmp) / f"{clip_id}.wav"
        cmd = [
            "gemini-api", "tts", text,
            "-m", "gemini-3.8-flash-tts",
            "-v", "Leda",
            "--language", "en-US",
            "--style", STYLE,
            "--out", str(raw_wav),
        ]
        for attempt in range(5):
            res = subprocess.run(cmd, capture_output=True, text=True)
            if res.returncode == 0 and raw_wav.exists():
                break
            err_txt = (res.stderr or res.stdout or "")
            if "429" in err_txt or "rate_limit" in err_txt.lower() or "quota" in err_txt.lower() or "503" in err_txt:
                wait_s = 15 + attempt * 15
                print(f"[RETRY {attempt+1}] {clip_id} waiting {wait_s}s...", flush=True)
                time.sleep(wait_s)
                continue
            raise RuntimeError(f"TTS failed for {clip_id}: {err_txt}")
        else:
            raise RuntimeError(f"TTS exhausted retries for {clip_id}")

        ff = subprocess.run(
            [
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-i", str(raw_wav),
                "-af", "loudnorm=I=-14.2:TP=-1.4:LRA=7,silenceremove=start_periods=1:start_silence=0.05:start_threshold=-55dB",
                "-ac", "1", "-ar", "24000", "-c:a", "libmp3lame", "-b:a", "128k",
                str(mp3_path),
            ],
            capture_output=True,
            text=True,
        )
        if ff.returncode != 0 or not mp3_path.exists():
            raise RuntimeError(f"ffmpeg failed for {clip_id}: {ff.stderr}")

        saved_hashes[clip_id] = cur_hash
        save_hashes(saved_hashes)
        info = probe_mp3(mp3_path)
        return {
            "id": clip_id,
            "file": f"assets/audio/guide/{clip_id}.mp3",
            "duration_sec": round(float(info["duration"]), 2),
            "size_bytes": int(info["size"]),
        }


def generate_ambient_yoga(force: bool = False) -> dict:
    mp3_path = OUT_DIR / "ambient_yoga.mp3"
    if not force and mp3_path.exists() and mp3_path.stat().st_size > 100000:
        info = probe_mp3(mp3_path)
        return {
            "id": "ambient_yoga",
            "file": "assets/audio/guide/ambient_yoga.mp3",
            "duration_sec": round(float(info["duration"]), 2),
            "size_bytes": int(info["size"]),
            "cached": True,
        }

    prompt = (
        "Ultra-subtle peaceful restorative yoga and stargazing ambient soundscape, "
        "warm sustained analog synth pads in D major pentatonic, soft distant singing bowl overtones, "
        "gentle breath-like harmonic shimmer, meditative planetarium atmosphere, "
        "no drums, no percussion, no vocals, no melody competing with narration, very calm and spacious."
    )
    with tempfile.TemporaryDirectory() as tmp:
        raw_out = Path(tmp) / "ambient_raw.mp3"
        cmd = [
            "gemini-api", "music", prompt,
            "-m", "lyria-3.5",
            "--out", str(raw_out),
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0 or not raw_out.exists():
            # Try .wav fallback if CLI writes wav
            raw_wav = Path(tmp) / "ambient_raw.wav"
            res2 = subprocess.run(
                ["gemini-api", "music", prompt, "-m", "lyria-3.5", "--out", str(raw_wav)],
                capture_output=True,
                text=True,
            )
            if res2.returncode != 0 or not raw_wav.exists():
                raise RuntimeError(f"Music generation failed: {res.stderr or res.stdout} | {res2.stderr or res2.stdout}")
            raw_src = raw_wav
        else:
            raw_src = raw_out

        # Master into a silky-smooth, seamless-looping, warm low-passed background bed (-24 LUFS)
        info_raw = probe_mp3(raw_src)
        dur = float(info_raw["duration"])
        xf = min(4.0, max(1.5, dur * 0.14))
        body_end = max(8.0, dur - xf)

        # Crossfade the tail smoothly onto the head for an invisible loop seam!
        filter_complex = (
            f"[0:a]lowpass=f=4200,highpass=f=45,loudnorm=I=-24.0:TP=-3.0:LRA=6,asplit=2[a][b];"
            f"[a]atrim=start={xf:.3f}:end={dur:.3f},asetpts=PTS-STARTPTS[head];"
            f"[b]atrim=start=0:end={xf:.3f},asetpts=PTS-STARTPTS[tail];"
            f"[head][tail]acrossfade=d={xf:.3f}:c1=tri:c2=tri"
        )
        ff = subprocess.run(
            [
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-i", str(raw_src),
                "-filter_complex", filter_complex,
                "-ac", "2", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "128k",
                str(mp3_path),
            ],
            capture_output=True,
            text=True,
        )
        if ff.returncode != 0 or not mp3_path.exists():
            # Fallback simple fade if acrossfade edge case
            subprocess.run(
                [
                    "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                    "-i", str(raw_src),
                    "-af", f"lowpass=f=4200,highpass=f=45,afade=t=in:st=0:d=2.0,afade=t=out:st={max(1.0, dur-2.5):.2f}:d=2.5,loudnorm=I=-24.0:TP=-3.0:LRA=6",
                    "-ac", "2", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "128k",
                    str(mp3_path),
                ],
                check=True,
            )

        info = probe_mp3(mp3_path)
        return {
            "id": "ambient_yoga",
            "file": "assets/audio/guide/ambient_yoga.mp3",
            "duration_sec": round(float(info["duration"]), 2),
            "size_bytes": int(info["size"]),
        }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--force", action="store_true", help="Regenerate all clips even if hash matches")
    parser.add_argument("--music-only", action="store_true", help="Only generate ambient yoga bed")
    parser.add_argument("--skip-music", action="store_true", help="Skip ambient yoga bed")
    args = parser.parse_args()

    saved_hashes = load_hashes()
    results = []
    errors = []

    if not args.music_only:
        for cid, txt in CLIPS:
            try:
                r = synthesize_one(cid, txt, saved_hashes, force=args.force)
                results.append(r)
                tag = "CACHED" if r.get("cached") else "OK"
                print(f"[{tag}] {r['id']}: {r['duration_sec']}s ({r['size_bytes']} B)", flush=True)
                if not r.get("cached"):
                    time.sleep(2.2)
            except Exception as e:
                errors.append((cid, str(e)))
                print(f"[ERR] {cid}: {e}", file=sys.stderr, flush=True)

    ambient_meta = None
    if not args.skip_music:
        try:
            ambient_meta = generate_ambient_yoga(force=args.force)
            tag = "CACHED" if ambient_meta.get("cached") else "OK"
            print(f"[{tag}] ambient_yoga: {ambient_meta['duration_sec']}s ({ambient_meta['size_bytes']} B)", flush=True)
        except Exception as e:
            errors.append(("ambient_yoga", str(e)))
            print(f"[ERR] ambient_yoga: {e}", file=sys.stderr, flush=True)

    if not args.music_only:
        order = [c[0] for c in CLIPS]
        results.sort(key=lambda x: order.index(x["id"]))
        manifest = {
            "model": "gemini-3.8-flash-tts",
            "voice": "Leda",
            "matched_series": "Instruments of the Sky (Ep 01 Astrolabe & Ep 02 Mariam al-Astrulabi)",
            "clip_count": len(results),
            "total_bytes": sum(r["size_bytes"] for r in results),
            "total_duration_sec": round(sum(r["duration_sec"] for r in results), 2),
            "ambient_music": ambient_meta,
            "clips": results,
        }
        (OUT_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
        print(
            json.dumps(
                {
                    "ok": len(results),
                    "errors": len(errors),
                    "total_mb": round(manifest["total_bytes"] / 1e6, 2),
                    "total_sec": manifest["total_duration_sec"],
                    "ambient": ambient_meta,
                }
            ),
            flush=True,
        )

    if errors:
        sys.exit(1)


if __name__ == "__main__":
    main()
