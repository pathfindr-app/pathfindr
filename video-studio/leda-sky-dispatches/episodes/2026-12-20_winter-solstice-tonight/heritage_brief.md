# Heritage Continuity Brief: Leda Sky Dispatch #01 x Episode 1 (*Instruments of the Sky*)

Saved from Heritage Liaison audit of `video-studio/episodes/01-astrolabe/`, `video-studio/style-plates/plate_01_diorama_workbench.png`, `video-studio/audio-beds/`, and `social-studio/POSTING_PLAYBOOK_AND_CALENDAR.md` on 2026-12-20.

## Locked Visual & Color Continuity
- **Primary Canvas:** `#FAF3E6` (Sunlit Warm Parchment, RGB `250, 243, 230`)
- **Secondary Ground:** `#F7E4DC` (Soft Shell Blush)
- **Hero Accent 1 (Light Active Word):** `#E68473` / `#D15D4A` (Terracotta Coral, Ep 01 caption highlight `(209, 93, 74)`)
- **Hero Accent 2:** `#D98A9C` (Dusty Rose)
- **Cool Balances:** `#8FB8A6` (Sage Celadon), `#96A6DC` (Periwinkle Sky)
- **Metallic Hero:** `#DCBA6C` (Champagne Brushed Brass) / border `#C69B49` (`198, 155, 73`)
- **Ink & Linework:** `#2E2421` (Warm Espresso Ink, `(46, 36, 33)`)
- **Star-Vault Portal Accent:** `#103B4A` / `#0E1622` (Deep Teal / Midnight) + `#F6CC62` / `#DABA72` (Champagne Gold)
- **Double-gold-hairline neatline** matching Pathfindr folio plates.
- **Style Reference:** `video-studio/style-plates/plate_01_diorama_workbench.png` (airy sunlit cotton paper, layered cut-paper watercolor clouds with soft drop shadows, fine charcoal botanical leaves, crescent moons, brass compass dividers).

## Verified Local Fonts (Windows `kylepc`)
> Note: `MonaSans.ttf` and `Oswald.ttf` listed in `DISPATCH_BIBLE.md` are absent on disk.
- Serif (Display / Plaques / Editorial): `C:\Workhorse\Projects\Pathfindr\heavens\assets\fonts\EBGaramond.ttf` & `EBGaramond-Italic.ttf`
- Clean Bold Sans (Word-synced Captions): `C:\Workhorse\Projects\Pathfindr\dashboard\fonts\outfit-700.ttf` & `outfit-600.ttf` (plus `outfit-400.ttf`)

## Locked Audio & Foley Continuity
- **Music Bed:** `C:\Workhorse\Projects\Pathfindr\video-studio\audio-beds\score_esoteric_winter_solstice.mp3` (`171.28s`, Winter Solstice cello & sacred flute, tucked at `-24 LUFS` under `-14 LUFS` VO).
- **Discrete SFX:** `sfx_oracle_whisper_bell.wav` (`1.30s`), `sfx_cancer_chime_water.wav` (`1.10s`), `sfx_tarot_foil_shimmer.wav` (`1.40s` — unused on non-merch dispatch to honor strict rules).
- **Programmatic ASMR Foley:** Reusing Ep 01's `synth_asmr_foley` synthesis model (brass clicks, harmonic star-pointer chimes, bandpass-filtered paper turns, compass sweep ticks).
- **Voice:** Series locked narrator is `Leda` (`gemini-3.8-flash-tts`). If `GEMINI_API_KEY` is unavailable locally (stored as hidden Vercel production secret), authorized fallback is `ELEVENLABS_API_KEY` (`cgSgspJ2msm6clMCkdW9` Jessica, Ep 01 Batch 1 owner favorite).

## Traps Flagged & Resolved
1. **Stale Calendar Entry:** `POSTING_PLAYBOOK_AND_CALENDAR.md` references older `ep01_astrolabe_mvp_v2.mp4` (`49.79s` with purged tarot tail). Tonight's cross-launch MUST reference `Ep01_01-astrolabe_V2.mp4` / `ep01_astrolabe_v2_master.mp4` (`45.00s`, `-14.04 LUFS`, `-1.66 dBTP`, non-merch).
2. **Facebook Link Cap:** Dec 2026 external-link cap on `Pathfindr Maps` (`1356765257511815`) was exhausted Dec 12. Any Facebook caption for Dispatch #01 MUST omit external URLs and say *"Explore via the link in our Pathfindr Maps page bio."*
3. **Ep 01 Legacy Em Dashes:** Do NOT copy Ep 01 caption strings verbatim; zero `U+2014` em dashes permitted anywhere in Dispatch #01.
4. **Windows FFmpeg Path:** Use `C:\Users\18082\AppData\Local\hermes\tools\ffmpeg-9.0.1-win32-x64\bin\ffmpeg.exe` & `ffprobe.exe`.
5. **Safe Zones (`1080x1920`):** Critical captions/badges within `x: 64..930`, `y: 120..1580`; suppress `#v2-live-pill` overlap; zero `hflip`; zero concurrent overlapping plaques (`>= 0.05s` gap).
6. **Non-Merch Clean Ending:** Single clean utility ending, zero tarot/magic-square/merch mentions or visuals, zero `ahsoka` leaks (use `Geodesic Star-Dome`).
