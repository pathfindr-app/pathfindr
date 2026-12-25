#!/usr/bin/env python3
"""
Pathfindr 100-Episode Visual Storyboard Contact Sheet & Tailscale Gallery Builder
=================================================================================
Composes 100 cinema-grade 4-panel 9:16 storyboard contact sheets (2360 x 1380 PNG):
  - Pulls REAL studio frames from `social-studio/content/storyboards/_real_pool/`
    (badged `REAL STUDIO CLIP · <source>`).
  - Pulls bespoke Nano Banana concept mockups from `social-studio/content/storyboards/_mockups/`
    (explicitly badged `MOCKUP (NANO BANANA) · BUILD IN CODE / BLENDER + /HEAVENS/`).
  - Generates an interactive filterable HTML gallery served cleanly over Tailscale.
"""
import html
import json
import textwrap
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps

REPO = Path(r"C:\Workhorse\Projects\Pathfindr")
SB_DIR = REPO / "social-studio" / "content" / "storyboards"
SLATE_PATH = REPO / "social-studio" / "content" / "MASTER_100_EPISODE_SLATE.json"
PLAN_PATH = SB_DIR / "storyboard_panel_plan.json"
POOL_PATH = SB_DIR / "_real_pool" / "pool_manifest.json"
SHEETS_DIR = SB_DIR / "sheets"
THUMBS_DIR = SB_DIR / "thumbs"

FONT_SERIF = REPO / "heavens" / "assets" / "fonts" / "EBGaramond.ttf"
FONT_SANS_BOLD = REPO / "dashboard" / "fonts" / "outfit-700.ttf"
FONT_SANS_MED = REPO / "dashboard" / "fonts" / "outfit-600.ttf"

BG = (7, 9, 16)
CARD_BG = (14, 18, 29)
BORDER = (40, 49, 72)
GOLD = (246, 212, 121)
IVORY = (244, 240, 232)
MUTED = (165, 174, 196)
REAL_BG = (18, 44, 38, 225)
REAL_FG = (150, 238, 206)
MOCK_BG = (92, 46, 10, 238)
MOCK_FG = (255, 214, 118)

SHEET_W = 2360
SHEET_H = 1420
PW, PH = 540, 960
GAP = 36
MARGIN_X = (SHEET_W - (4 * PW + 3 * GAP)) // 2  # 46
PANEL_Y = 152


def load_font(path: Path, size: int):
    try:
        return ImageFont.truetype(str(path), size)
    except Exception:
        return ImageFont.load_default()


def draw_pill(canvas: Image.Image, xy: tuple, text: str, font, bg_rgba: tuple, fg_rgb: tuple, border_rgb: tuple = None):
    overlay = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    bbox = d.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    pad_x, pad_y = 14, 8
    x0, y0 = xy
    x1, y1 = x0 + tw + 2 * pad_x, y0 + th + 2 * pad_y
    d.rounded_rectangle([x0, y0, x1, y1], radius=8, fill=bg_rgba, outline=border_rgb, width=1 if border_rgb else 0)
    d.text((x0 + pad_x, y0 + pad_y - bbox[1]), text, font=font, fill=fg_rgb + (255,))
    canvas.alpha_composite(overlay)
    return x1


def wrap_lines(text: str, width: int, max_lines: int) -> list[str]:
    clean = " ".join((text or "").replace("\u2014", ", ").replace("\u2013", "-").split())
    lines = textwrap.wrap(clean, width=width)
    if len(lines) > max_lines:
        lines = lines[:max_lines]
        if len(lines[-1]) > 3:
            lines[-1] = lines[-1][:-3].rstrip(" ,.;:") + "..."
    return lines


def render_sheet(ep: dict, cat: dict, panels: list[dict], pool_map: dict, fonts: dict) -> tuple[Path, Path]:
    canvas = Image.new("RGBA", (SHEET_W, SHEET_H), BG + (255,))
    draw = ImageDraw.Draw(canvas)

    # Top header bar
    draw.rectangle([0, 0, SHEET_W, 134], fill=(11, 14, 24, 255))
    draw.line([(0, 134), (SHEET_W, 134)], fill=(70, 58, 34, 255), width=2)

    # Pills row: Episode ID, Category, Wave, Lane, Runtime
    x = MARGIN_X
    x = draw_pill(canvas, (x, 20), ep["id"], fonts["badge_bold"], (246, 212, 121, 255), (12, 14, 22)) + 12
    x = draw_pill(canvas, (x, 20), f"{cat['category_code']} · {cat['category_name']}", fonts["badge"], (26, 33, 52, 255), GOLD, (96, 80, 44)) + 12
    x = draw_pill(canvas, (x, 20), ep["priority_wave"], fonts["badge"], (26, 33, 52, 255), IVORY, BORDER) + 12
    x = draw_pill(canvas, (x, 20), ep["render_lane"], fonts["badge"], (22, 42, 56, 255), (156, 216, 255), (48, 92, 124)) + 12
    draw_pill(canvas, (x, 20), f"{ep['runtime_sec']}s · {ep['series_arc']}", fonts["badge"], (26, 33, 52, 255), MUTED, BORDER)

    # Main Title
    title_str = ep["title"].replace("\u2014", ", ").replace("\u2013", "-")
    draw = ImageDraw.Draw(canvas)
    draw.text((MARGIN_X, 66), title_str[:105], font=fonts["title"], fill=IVORY)

    # 4 vertical 9:16 beat panels
    for idx, p in enumerate(panels[:4]):
        px = MARGIN_X + idx * (PW + GAP)
        py = PANEL_Y

        # Load panel image
        is_mockup = (p.get("kind") == "mockup")
        img_path = None
        src_badge = ""
        if is_mockup and p.get("image_path") and Path(p["image_path"]).exists():
            img_path = Path(p["image_path"])
            src_badge = "MOCKUP (NANO BANANA) · BUILD IN CODE / BLENDER + /HEAVENS/"
        else:
            ref_key = p.get("real_key", "")
            ref = pool_map.get(ref_key)
            if ref and Path(ref["panel_path"]).exists():
                img_path = Path(ref["panel_path"])
                src_badge = ref["source_label"]
                is_mockup = False

        if img_path and img_path.exists():
            im = ImageOps.fit(Image.open(img_path).convert("RGB"), (PW, PH), method=Image.Resampling.LANCZOS)
        else:
            im = Image.new("RGB", (PW, PH), (18, 22, 34))

        canvas.paste(im.convert("RGBA"), (px, py))

        # Subtle frame border (gold for mockup so it pops visually, muted slate for real)
        draw = ImageDraw.Draw(canvas)
        border_col = (212, 152, 52, 255) if is_mockup else (56, 66, 94, 255)
        draw.rectangle([px, py, px + PW, py + PH], outline=border_col, width=2)

        # Top gradient scrim inside panel so source badge is always 100% legible
        scrim = Image.new("RGBA", (PW, 96), (0, 0, 0, 0))
        sd = ImageDraw.Draw(scrim)
        for row in range(96):
            alpha = int(195 * (1.0 - row / 96.0))
            sd.line([(0, row), (PW, row)], fill=(5, 7, 14, alpha))
        canvas.alpha_composite(scrim, (px, py))

        # Badge stamp on panel
        if is_mockup:
            draw_pill(canvas, (px + 12, py + 12), "MOCKUP (NANO BANANA)", fonts["pill_sm"], MOCK_BG, MOCK_FG, (240, 174, 66))
            draw_pill(canvas, (px + 12, py + 48), "BUILD IN CODE / BLENDER + /HEAVENS/", fonts["pill_xs"], (14, 18, 30, 225), IVORY, (186, 134, 48))
        else:
            short_src = src_badge if len(src_badge) <= 44 else src_badge[:41] + "..."
            draw_pill(canvas, (px + 12, py + 12), short_src, fonts["pill_xs"], REAL_BG, REAL_FG, (78, 170, 140))

        # Beat metadata box underneath each panel
        by = py + PH + 14
        draw = ImageDraw.Draw(canvas)
        draw.rounded_rectangle([px, by, px + PW, by + 162], radius=10, fill=CARD_BG, outline=BORDER, width=1)
        beat_hdr = f"BEAT {idx+1} · {p.get('beat_label', 'BEAT').upper()}"
        draw.text((px + 14, by + 10), beat_hdr, font=fonts["beat_hdr"], fill=GOLD)
        desc_lines = wrap_lines(p.get("beat_note", ""), width=46, max_lines=3)
        ty = by + 38
        for ln in desc_lines:
            draw.text((px + 14, ty), ln, font=fonts["beat_body"], fill=IVORY)
            ty += 24
        tech_note = p.get("tech_note", "")
        if tech_note:
            tlines = wrap_lines(tech_note, width=52, max_lines=2)
            ty = by + 114
            for ln in tlines:
                draw.text((px + 14, ty), ln, font=fonts["beat_tech"], fill=(160, 214, 255) if is_mockup else MUTED)
                ty += 20

    # Bottom script / audio / caption footer bar
    fy = PANEL_Y + PH + 190
    draw = ImageDraw.Draw(canvas)
    draw.rectangle([0, fy, SHEET_W, SHEET_H], fill=(11, 14, 24, 255))
    draw.line([(0, fy), (SHEET_W, fy)], fill=BORDER, width=1)

    quote_line = f"CORE SCRIPT / QUOTE: {ep['core_script_or_quote']}  (Source: {ep['quote_or_fact_source']})"
    audio_line = f"AUDIO: {ep['audio_and_voice_spec']}  |  CTA: {ep['cta_strategy']}"
    cap_clean = "".join(ch for ch in ep["caption_line1_hook"] if ord(ch) < 0x2600).strip()
    cap_line = f"CAPTION HOOK (I-VOICE): {cap_clean}  [+ cosmic emojis in gallery/JSON]"

    draw.text((MARGIN_X, fy + 12), wrap_lines(quote_line, 185, 1)[0], font=fonts["footer"], fill=IVORY)
    draw.text((MARGIN_X, fy + 40), wrap_lines(audio_line, 195, 1)[0], font=fonts["footer_sm"], fill=MUTED)
    draw.text((MARGIN_X, fy + 66), wrap_lines(cap_line, 195, 1)[0], font=fonts["footer_sm"], fill=GOLD)

    SHEETS_DIR.mkdir(parents=True, exist_ok=True)
    THUMBS_DIR.mkdir(parents=True, exist_ok=True)
    out_sheet = SHEETS_DIR / f"{ep['id']}_contact_sheet.jpg"
    out_thumb = THUMBS_DIR / f"{ep['id']}_thumb.jpg"
    rgb_final = canvas.convert("RGB")
    rgb_final.save(out_sheet, "JPEG", quality=88, optimize=True)
    thumb = rgb_final.resize((960, int(round(960 * SHEET_H / SHEET_W))), Image.Resampling.LANCZOS)
    thumb.save(out_thumb, "JPEG", quality=82, optimize=True)
    return out_sheet, out_thumb


def build_gallery_html(slate: dict, plan: dict):
    rows = []
    for cat in slate["categories"]:
        for ep in cat["episodes"]:
            ep_plan = plan.get(ep["id"], {})
            panels = ep_plan.get("panels", [])
            n_mock = sum(1 for p in panels if p.get("kind") == "mockup" and p.get("image_path") and Path(p["image_path"]).exists())
            n_real = 4 - n_mock
            rows.append({
                "id": ep["id"],
                "cat_code": cat["category_code"],
                "cat_name": cat["category_name"],
                "title": ep["title"],
                "arc": ep["series_arc"],
                "wave": ep["priority_wave"],
                "lane": ep["render_lane"],
                "runtime": ep["runtime_sec"],
                "hook": ep["frame0_hook"],
                "script": ep["core_script_or_quote"],
                "source": ep["quote_or_fact_source"],
                "audio": ep["audio_and_voice_spec"],
                "cta": ep["cta_strategy"],
                "caption": ep["caption_line1_hook"],
                "n_real": n_real,
                "n_mock": n_mock,
                "thumb": f"thumbs/{ep['id']}_thumb.jpg",
                "sheet": f"sheets/{ep['id']}_contact_sheet.jpg",
            })

    data_json = json.dumps(rows, ensure_ascii=False)
    cats_json = json.dumps(
        [{"code": c["category_code"], "name": c["category_name"], "count": len(c["episodes"])} for c in slate["categories"]],
        ensure_ascii=False,
    )

    page = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Pathfindr — 100-Episode Visual Storyboard Gallery (6 Styles)</title>
<style>
  :root {{
    --bg: #070910; --card: #0e121d; --border: #252e45; --text: #f4f0e8;
    --muted: #9da8c4; --gold: #f6d479; --real: #6ee7b7; --mock: #fbbf24;
  }}
  * {{ box-sizing: border-box; }}
  body {{
    margin: 0; background: var(--bg); color: var(--text);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif;
    padding: 24px 20px 64px; max-width: 1680px; margin-inline: auto;
  }}
  h1 {{ margin: 0 0 6px; font-family: Georgia, serif; font-weight: 500; font-size: 30px; letter-spacing: 0.01em; }}
  .sub {{ color: var(--muted); margin: 0 0 20px; font-size: 14px; line-height: 1.5; }}
  .controls {{
    display: flex; flex-wrap: wrap; gap: 10px; align-items: center;
    margin-bottom: 22px; padding: 14px; background: var(--card);
    border: 1px solid var(--border); border-radius: 14px; position: sticky; top: 10px; z-index: 20;
  }}
  .chip {{
    background: #171d2e; color: var(--text); border: 1px solid var(--border);
    border-radius: 999px; padding: 7px 14px; font-size: 12px; font-weight: 600; cursor: pointer;
  }}
  .chip.active {{ background: var(--gold); color: #090c14; border-color: var(--gold); }}
  input[type=search], select {{
    background: #121726; color: var(--text); border: 1px solid var(--border);
    border-radius: 10px; padding: 8px 12px; font-size: 13px;
  }}
  .stats {{ margin-left: auto; font-size: 12px; color: var(--gold); font-weight: 600; }}
  .grid {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(460px, 1fr)); gap: 18px; }}
  @media (max-width: 520px) {{ .grid {{ grid-template-columns: 1fr; }} }}
  .card {{
    background: var(--card); border: 1px solid var(--border); border-radius: 14px;
    overflow: hidden; display: flex; flex-direction: column; transition: border-color 0.15s;
  }}
  .card:hover {{ border-color: var(--gold); }}
  .card img {{ width: 100%; display: block; cursor: zoom-in; background: #04060b; }}
  .meta {{ padding: 14px 16px; display: flex; flex-direction: column; gap: 7px; }}
  .pills {{ display: flex; flex-wrap: wrap; gap: 6px; font-size: 11px; font-weight: 700; }}
  .pill {{ padding: 3px 9px; border-radius: 999px; background: #1a2134; color: var(--muted); }}
  .pill.id {{ background: var(--gold); color: #0a0d16; }}
  .pill.real {{ background: rgba(16, 85, 62, 0.45); color: var(--real); }}
  .pill.mock {{ background: rgba(120, 62, 12, 0.55); color: var(--mock); }}
  .title {{ font-family: Georgia, serif; font-size: 18px; color: var(--text); line-height: 1.25; }}
  .script {{ font-size: 12.5px; color: #cfd6e8; line-height: 1.45; }}
  .hook {{ font-size: 12px; color: var(--gold); }}
  .modal {{
    position: fixed; inset: 0; background: rgba(4, 6, 12, 0.94); display: none;
    align-items: center; justify-content: center; z-index: 99; padding: 18px;
  }}
  .modal.open {{ display: flex; }}
  .modal-box {{
    max-width: 96vw; max-height: 94vh; display: flex; flex-direction: column; gap: 10px;
    align-items: center;
  }}
  .modal-box img {{ max-width: 95vw; max-height: 82vh; border-radius: 10px; border: 1px solid var(--gold); }}
  .modal-bar {{ display: flex; gap: 14px; align-items: center; font-size: 13px; color: var(--text); }}
  .modal-bar a {{ color: var(--gold); text-decoration: none; font-weight: 600; }}
</style>
</head>
<body>
  <h1>Pathfindr Social Studio: 100-Episode Visual Storyboard Slate</h1>
  <p class="sub">
    Every contact sheet pairs <strong>REAL STUDIO CLIPS</strong> pulled from finished masters with bespoke
    <strong>NANO BANANA CONCEPT MOCKUPS</strong> (explicitly stamped <em>BUILD IN CODE / BLENDER + /HEAVENS/</em> whenever a brand-new visual technique is pitched). Click any sheet to zoom full-res.
  </p>

  <div class="controls" id="controls">
    <button class="chip active" data-cat="ALL">All 100</button>
  </div>
  <div class="grid" id="grid"></div>

  <div class="modal" id="modal" onclick="if(event.target===this) closeModal()">
    <div class="modal-box">
      <img id="modalImg" src="" alt="" />
      <div class="modal-bar">
        <span id="modalTitle"></span>
        <a id="modalLink" href="" target="_blank">Open Full-Res JPG</a>
        <button class="chip" onclick="closeModal()">Close (Esc)</button>
      </div>
    </div>
  </div>

<script>
const ITEMS = {data_json};
const CATS = {cats_json};
let activeCat = "ALL", activeWave = "ALL", activeLane = "ALL", query = "";

const ctrl = document.getElementById("controls");
CATS.forEach(c => {{
  const b = document.createElement("button");
  b.className = "chip";
  b.dataset.cat = c.code;
  b.textContent = `${{c.code}} (${{c.count}})`;
  ctrl.appendChild(b);
}});

const waveSel = document.createElement("select");
waveSel.innerHTML = `<option value="ALL">All Waves</option><option>Wave 1</option><option>Wave 2</option><option>Wave 3</option><option>Wave 4</option>`;
ctrl.appendChild(waveSel);

const laneSel = document.createElement("select");
laneSel.innerHTML = `<option value="ALL">All Render Lanes</option><option>Fast Sky-Composite / CPU</option><option>Local RTX 3070 EEVEE</option><option>Colab G4 Cycles</option>`;
ctrl.appendChild(laneSel);

const searchIn = document.createElement("input");
searchIn.type = "search";
searchIn.placeholder = "Search title, quote, fandom, planet...";
ctrl.appendChild(searchIn);

const statsEl = document.createElement("span");
statsEl.className = "stats";
ctrl.appendChild(statsEl);

ctrl.addEventListener("click", e => {{
  if (e.target.matches(".chip[data-cat]")) {{
    ctrl.querySelectorAll(".chip[data-cat]").forEach(x => x.classList.remove("active"));
    e.target.classList.add("active");
    activeCat = e.target.dataset.cat;
    render();
  }}
}});
waveSel.onchange = () => {{ activeWave = waveSel.value; render(); }};
laneSel.onchange = () => {{ activeLane = laneSel.value; render(); }};
searchIn.oninput = () => {{ query = searchIn.value.toLowerCase().trim(); render(); }};

function openModal(item) {{
  document.getElementById("modalImg").src = item.sheet;
  document.getElementById("modalTitle").textContent = `${{item.id}} · ${{item.title}}`;
  document.getElementById("modalLink").href = item.sheet;
  document.getElementById("modal").classList.add("open");
}}
function closeModal() {{ document.getElementById("modal").classList.remove("open"); }}
document.addEventListener("keydown", e => {{ if (e.key === "Escape") closeModal(); }});

function render() {{
  const grid = document.getElementById("grid");
  const filtered = ITEMS.filter(x => {{
    if (activeCat !== "ALL" && x.cat_code !== activeCat) return false;
    if (activeWave !== "ALL" && x.wave !== activeWave) return false;
    if (activeLane !== "ALL" && x.lane !== activeLane) return false;
    if (query && !(`${{x.id}} ${{x.title}} ${{x.script}} ${{x.hook}} ${{x.cat_name}} ${{x.arc}}`).toLowerCase().includes(query)) return false;
    return true;
  }});
  const totalMock = filtered.reduce((a, b) => a + b.n_mock, 0);
  const totalReal = filtered.reduce((a, b) => a + b.n_real, 0);
  statsEl.textContent = `${{filtered.length}} episodes · ${{totalReal}} real frames · ${{totalMock}} Nano Banana mockups`;
  grid.innerHTML = "";
  filtered.forEach(item => {{
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
      <img src="${{item.thumb}}" loading="lazy" alt="${{item.id}}" />
      <div class="meta">
        <div class="pills">
          <span class="pill id">${{item.id}}</span>
          <span class="pill">${{item.cat_code}}</span>
          <span class="pill">${{item.wave}}</span>
          <span class="pill">${{item.lane}}</span>
          <span class="pill">${{item.runtime}}s</span>
          <span class="pill real">${{item.n_real}} Real</span>
          ${{item.n_mock ? `<span class="pill mock">${{item.n_mock}} Nano Banana Mockup</span>` : ""}}
        </div>
        <div class="title">${{item.title}}</div>
        <div class="script">${{item.script}}</div>
        <div class="hook">${{item.caption}}</div>
      </div>
    `;
    card.querySelector("img").onclick = () => openModal(item);
    grid.appendChild(card);
  }});
}}
render();
</script>
</body>
</html>"""
    out_html = SB_DIR / "index.html"
    out_html.write_text(page, encoding="utf-8")
    return out_html


def main():
    slate = json.loads(SLATE_PATH.read_text(encoding="utf-8"))
    plan = json.loads(PLAN_PATH.read_text(encoding="utf-8"))
    pool_list = json.loads(POOL_PATH.read_text(encoding="utf-8"))
    pool_map = {p["key"]: p for p in pool_list}

    fonts = {
        "title": load_font(FONT_SERIF, 44),
        "badge_bold": load_font(FONT_SANS_BOLD, 18),
        "badge": load_font(FONT_SANS_MED, 17),
        "pill_sm": load_font(FONT_SANS_BOLD, 16),
        "pill_xs": load_font(FONT_SANS_BOLD, 13),
        "beat_hdr": load_font(FONT_SANS_BOLD, 16),
        "beat_body": load_font(FONT_SANS_MED, 17),
        "beat_tech": load_font(FONT_SANS_MED, 14),
        "footer": load_font(FONT_SANS_MED, 17),
        "footer_sm": load_font(FONT_SANS_MED, 15),
    }

    count = 0
    for cat in slate["categories"]:
        for ep in cat["episodes"]:
            ep_plan = plan.get(ep["id"])
            if not ep_plan:
                continue
            render_sheet(ep, cat, ep_plan["panels"], pool_map, fonts)
            count += 1
    out_html = build_gallery_html(slate, plan)
    print(f"Rendered {count} storyboard contact sheets + gallery -> {out_html}")


if __name__ == "__main__":
    main()
