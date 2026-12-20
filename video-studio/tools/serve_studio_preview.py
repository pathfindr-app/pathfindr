#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — 38-Episode Showcase Dashboard
Serves all 38 vertical 9:16 episodes (Batch 6 Ep 32–38 + Refreshed Ep 01–31) with full HTTP Byte-Range
(206 Partial Content) streaming, fresh post-MP4 QA contact sheets, modular timeline links,
22k Gold-Foil Tarot macro glides, 6-Variant Multi-Color Magic Squares, and 15 esoteric Lyria 3.5 scores
on http://127.0.0.1:8790/
"""

import html
import http.server
import json
import mimetypes
import os
import re
import socketserver
from pathlib import Path

STUDIO_ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio")
PORT = 8790

WEEK6_EPISODES = [
    {
        "day": "Batch 6 · Day 1 · Ep 32",
        "title": "Temple of Delphi — Earth Vapors, Dreams & Apollo's Sky Calendar",
        "dir": "episodes/32-temple-of-delphi-oracle-stars",
        "mp4": "episodes/32-temple-of-delphi-oracle-stars/edit/ep32_temple_of_delphi_v1.mp4",
        "poster": "episodes/32-temple-of-delphi-oracle-stars/edit/ep32_poster.png",
        "manifest": "episodes/32-temple-of-delphi-oracle-stars/edit/ep32_v1_manifest.json",
        "sheet": "episodes/32-temple-of-delphi-oracle-stars/qa/ep32_contact_sheet_8.png",
        "script": "BATCH6_MYSTERIES_GODDESSES_TAROT_SLATE.md",
        "highlights": "Parnassus Oracle cliff hook → intentional Mount Parnassus → Delphi → Delos GIS route map → bronze tripod medallion → Colab G4 Cycles GP intersecting fault lines, ethylene vapor & 7th-day Moon / Delphinus alignment → Archival Rose cardstock Delphinus spotlight & Virgo Magic Square glide → intact 360° Archival Rose Zenith + warm Leda CTA.",
        "accent": "#C96A7D",
    },
    {
        "day": "Batch 6 · Day 2 · Ep 33",
        "title": "The Hidden History of Tarot & Its Secret Link to the Stars",
        "dir": "episodes/33-history-of-tarot-astrology-stars",
        "mp4": "episodes/33-history-of-tarot-astrology-stars/edit/ep33_tarot_astrology_v1.mp4",
        "poster": "episodes/33-history-of-tarot-astrology-stars/edit/ep33_poster.png",
        "manifest": "episodes/33-history-of-tarot-astrology-stars/edit/ep33_v1_manifest.json",
        "sheet": "episodes/33-history-of-tarot-astrology-stars/qa/ep33_contact_sheet_8.png",
        "script": "BATCH6_MYSTERIES_GODDESSES_TAROT_SLATE.md",
        "highlights": "15th-century Milanese gold-leaf tarot workshop hook → intentional Milan → Ferrara → Bologna → Marseille GIS route map → intact 360° Dune Tarot Zenith → photorealistic shallow-DoF 22k Gold-Foil Tarot front & Leo Magic Square glides → Dune Tarot Scorpio Magic Square → warm Pathfindr personal tarot invite.",
        "accent": "#C69B49",
    },
    {
        "day": "Batch 6 · Day 3 · Ep 34",
        "title": "Astraea — The Star Goddess Who Became Virgo",
        "dir": "episodes/34-astraea-virgo-goddess-journey",
        "mp4": "episodes/34-astraea-virgo-goddess-journey/edit/ep34_astraea_virgo_v1.mp4",
        "poster": "episodes/34-astraea-virgo-goddess-journey/edit/ep34_poster.png",
        "manifest": "episodes/34-astraea-virgo-goddess-journey/edit/ep34_v1_manifest.json",
        "sheet": "episodes/34-astraea-virgo-goddess-journey/qa/ep34_contact_sheet_8.png",
        "script": "BATCH6_MYSTERIES_GODDESSES_TAROT_SLATE.md",
        "highlights": "Aegean cliff Golden Age goddess hook → brass scales & Spica medallion over Archival Rose cardstock → intentional Mount Olympus → Athens → Crete GIS journey map → intact 360° Archival Rose Zenith → Colab G4 Cycles GP Virgo/Spica & Libra golden balance → Archival Rose Virgo Magic Square glide + warm Leda CTA.",
        "accent": "#D47B8B",
    },
    {
        "day": "Batch 6 · Day 4 · Ep 35",
        "title": "Why Science Still Can't Fully Explain How the Moon Syncs Living Clocks",
        "dir": "episodes/35-lunar-effect-oceans-science-cant-explain",
        "mp4": "episodes/35-lunar-effect-oceans-science-cant-explain/edit/ep35_lunar_bio_clock_v1.mp4",
        "poster": "episodes/35-lunar-effect-oceans-science-cant-explain/edit/ep35_poster.png",
        "manifest": "episodes/35-lunar-effect-oceans-science-cant-explain/edit/ep35_v1_manifest.json",
        "sheet": "episodes/35-lunar-effect-oceans-science-cant-explain/qa/ep35_contact_sheet_8.png",
        "script": "BATCH6_MYSTERIES_GODDESSES_TAROT_SLATE.md",
        "highlights": "Split-waterline Great Barrier Reef to Hawaiʻi coral spawning hook (zero forced route map) → Archival Sky cardstock stars & coral-tide medallion → Colab G4 Cycles GP 29.5-day lunar biological clock & blue-spectrum receptor diagram → Archival Sky Pisces Magic Square → intact 360° Archival Sky Lunar Zenith + warm CTA.",
        "accent": "#3C6E91",
    },
    {
        "day": "Batch 6 · Day 5 · Ep 36",
        "title": "Cassiopeia & Andromeda — Two Women Written Forever Into the Northern Sky",
        "dir": "episodes/36-cassiopeia-andromeda-women-sky-journey",
        "mp4": "episodes/36-cassiopeia-andromeda-women-sky-journey/edit/ep36_cassiopeia_andromeda_v1.mp4",
        "poster": "episodes/36-cassiopeia-andromeda-women-sky-journey/edit/ep36_poster.png",
        "manifest": "episodes/36-cassiopeia-andromeda-women-sky-journey/edit/ep36_v1_manifest.json",
        "sheet": "episodes/36-cassiopeia-andromeda-women-sky-journey/qa/ep36_contact_sheet_8.png",
        "script": "BATCH6_MYSTERIES_GODDESSES_TAROT_SLATE.md",
        "highlights": "Jaffa coastal cliffs myth hook → intact 360° Archival Rose Zenith → intentional Aethiopia → Jaffa Coast → Aegean Sea GIS myth map → Archival Rose Cassiopeia & Andromeda constellation spotlight → 2.5M light-year M31 spiral galaxy medallion → Archival Rose Magic Square → 22k Gold-Foil Dual Tarot CTA finale.",
        "accent": "#C96A7D",
    },
    {
        "day": "Batch 6 · Day 6 · Ep 37",
        "title": "How Yoga, Zen & Qi Were Timed to the Sky",
        "dir": "episodes/37-yoga-zen-chi-cosmic-rhythm",
        "mp4": "episodes/37-yoga-zen-chi-cosmic-rhythm/edit/ep37_yoga_zen_qi_v1.mp4",
        "poster": "episodes/37-yoga-zen-chi-cosmic-rhythm/edit/ep37_poster.png",
        "manifest": "episodes/37-yoga-zen-chi-cosmic-rhythm/edit/ep37_v1_manifest.json",
        "sheet": "episodes/37-yoga-zen-chi-cosmic-rhythm/qa/ep37_contact_sheet_8.png",
        "script": "BATCH6_MYSTERIES_GODDESSES_TAROT_SLATE.md",
        "highlights": "Dawn stone pavilion Surya Namaskara hook (zero forced route map) → Archival Sage stars + Surya Lotus medallion → intact 360° Archival Sun Solar Zenith → Colab G4 Cycles GP 12 Solar Stations × 24 Daoist Solar Terms (15°) wheel → Archival Sage Taurus & Archival Sun Aquarius Magic Squares → intact 360° Archival Sage Zenith + warm CTA.",
        "accent": "#5A7D65",
    },
    {
        "day": "Batch 6 · Day 7 · Ep 38 (Finale)",
        "title": "The Cosmic Coincidence Physicists Still Debate: Do Planets Nudge the Sun's 11-Year Heartbeat?",
        "dir": "episodes/38-planetary-alignment-solar-storms-mystery",
        "mp4": "episodes/38-planetary-alignment-solar-storms-mystery/edit/ep38_solar_dynamo_11yr_v1.mp4",
        "poster": "episodes/38-planetary-alignment-solar-storms-mystery/edit/ep38_poster.png",
        "manifest": "episodes/38-planetary-alignment-solar-storms-mystery/edit/ep38_v1_manifest.json",
        "sheet": "episodes/38-planetary-alignment-solar-storms-mystery/qa/ep38_contact_sheet_8.png",
        "script": "BATCH6_MYSTERIES_GODDESSES_TAROT_SLATE.md",
        "highlights": "Brass solar orrery hook (zero forced route map) → Venus–Earth–Jupiter medallion → intact 360° Archival Sun Solar Zenith → Colab G4 Cycles GP 11.07-year Solar Dynamo & syzygy tidal alignment vector → Archival 1850 3D cardstock → Archival Sun Aquarius Magic Square → 22k Gold-Foil Leo Magic Square & Dual Tarot CTA.",
        "accent": "#9A6B42",
    },
]

WEEK5_EPISODES = [
    {
        "day": "Week 5 · Day 1 · Ep 27 (v2)",
        "title": "Why Your Indian (Vedic) Zodiac Sign Is Different From Your Western Sign",
        "dir": "episodes/27-vedic-jyotish-vs-western-astrology",
        "mp4": "episodes/27-vedic-jyotish-vs-western-astrology/edit/ep27_vedic_vs_western_v1.mp4",
        "poster": "episodes/27-vedic-jyotish-vs-western-astrology/edit/ep27_poster.png",
        "manifest": "episodes/27-vedic-jyotish-vs-western-astrology/edit/ep27_v1_manifest.json",
        "sheet": "episodes/27-vedic-jyotish-vs-western-astrology/qa/ep27_contact_sheet_8.png",
        "script": "BATCH5_WORLD_ASTROLOGY_SLATE.md",
        "highlights": "Upgraded v2: 0–4s Leo Lion (soft growl SFX) & Cancer Crab (water chime SFX) hook medallions → explicit planets-vs-stars explanation (same Sun, Moon & planets; seasonal vs. fixed-star ruler) → 22k Gold-Foil Leo Magic Square glide → Archival 1850 3D Leo + intact 360° Dune Tarot & Gilded Obsidian 24° Ayanamsa Zenith + warm Leda CTA.",
        "accent": "#C69B49",
    },
    {
        "day": "Week 5 · Day 2 · Ep 28 (Refreshed)",
        "title": "Chinese Astrology Isn't Just 12 Animals—It's a 28-Star-Palace Sky Grid",
        "dir": "episodes/28-chinese-28-lunar-mansions-animals",
        "mp4": "episodes/28-chinese-28-lunar-mansions-animals/edit/ep28_chinese_sky_grid_v1.mp4",
        "poster": "episodes/28-chinese-28-lunar-mansions-animals/edit/ep28_poster.png",
        "manifest": "episodes/28-chinese-28-lunar-mansions-animals/edit/ep28_v1_manifest.json",
        "sheet": "episodes/28-chinese-28-lunar-mansions-animals/qa/ep28_contact_sheet_8.png",
        "script": "BATCH5_WORLD_ASTROLOGY_SLATE.md",
        "highlights": "Refreshed: Zero generic bokeh — pure Archival Sage cardstock sky & 22k Gold-Foil Sky Globe → authentic imperial South-up Four Guardians & Blender GP 28 Xiù disc → intact 360° Archival 1850 Beijing Polar Zenith → Archival Sage Taurus Magic Square & warm Leda CTA.",
        "accent": "#2C8A85",
    },
    {
        "day": "Week 5 · Day 3 · Ep 29 (Refreshed)",
        "title": "The Inca Didn't Connect Stars—They Mapped the Dark Shadows Between Them",
        "dir": "episodes/29-inca-dark-cloud-constellations",
        "mp4": "episodes/29-inca-dark-cloud-constellations/edit/ep29_inca_dark_clouds_v1.mp4",
        "poster": "episodes/29-inca-dark-cloud-constellations/edit/ep29_poster.png",
        "manifest": "episodes/29-inca-dark-cloud-constellations/edit/ep29_v1_manifest.json",
        "sheet": "episodes/29-inca-dark-cloud-constellations/qa/ep29_contact_sheet_8.png",
        "script": "BATCH5_WORLD_ASTROLOGY_SLATE.md",
        "highlights": "Refreshed: Zero Ahsoka / zero bokeh — pure Archival Sky cotton-rag Southern Milky Way cardstock → Cusco Mayu hook & Blender GP Yacana Llama with Alpha/Beta Centauri eyes → warm Leda community CTA.",
        "accent": "#7A63B8",
    },
    {
        "day": "Week 5 · Day 4 · Ep 30 (v2)",
        "title": "Why Almost Every Bright Star in Western Astronomy Has an Arabic Name",
        "dir": "episodes/30-arab-manazil-star-names",
        "mp4": "episodes/30-arab-manazil-star-names/edit/ep30_arabic_star_names_v1.mp4",
        "poster": "episodes/30-arab-manazil-star-names/edit/ep30_poster.png",
        "manifest": "episodes/30-arab-manazil-star-names/edit/ep30_v1_manifest.json",
        "sheet": "episodes/30-arab-manazil-star-names/qa/ep30_contact_sheet_8.png",
        "script": "BATCH5_WORLD_ASTROLOGY_SLATE.md",
        "highlights": "Upgraded v2: Zero Ahsoka / zero bokeh — Bedouin desert navigators of the Arabian Peninsula, 28 Manāzil, crisp 'celestial funeral litter' wording over real IAU Big Dipper diagram → Arabian Desert → Baghdad → Córdoba GIS map → Archival Sky/1850 Orion & Archival Sage Taurus/Pleiades → 22k Gold-Foil Sky Globe CTA.",
        "accent": "#3C6E91",
    },
    {
        "day": "Week 5 · Day 5 · Ep 31 (Refreshed)",
        "title": "One Constellation, Five Civilizations: How the World Saw Orion Differently",
        "dir": "episodes/31-same-stars-different-myths-orion",
        "mp4": "episodes/31-same-stars-different-myths-orion/edit/ep31_orion_five_cultures_v1.mp4",
        "poster": "episodes/31-same-stars-different-myths-orion/edit/ep31_poster.png",
        "manifest": "episodes/31-same-stars-different-myths-orion/edit/ep31_v1_manifest.json",
        "sheet": "episodes/31-same-stars-different-myths-orion/qa/ep31_contact_sheet_8.png",
        "script": "BATCH5_WORLD_ASTROLOGY_SLATE.md",
        "highlights": "Refreshed: Zero Ahsoka / zero bokeh — Archival Rose, Archival Sage, Archival Sky & Archival 1850 3D cardstock Orion → pure Cardstock 3-Colorway Orion morph → 22k Gold-Foil Leo Magic Square & warm Leda CTA.",
        "accent": "#D46350",
    },
]

WEEK4_EPISODES = [
    {
        "day": "Week 4 · Day 1 · Ep 22",
        "title": "Why Christmas Is on December 25th — The Sun Standing Still",
        "dir": "episodes/22-christmas-december-25-solstice",
        "mp4": "episodes/22-christmas-december-25-solstice/edit/ep22_christmas_solstice_v1.mp4",
        "poster": "episodes/22-christmas-december-25-solstice/edit/ep22_poster.png",
        "manifest": "episodes/22-christmas-december-25-solstice/edit/ep22_v1_manifest.json",
        "sheet": "episodes/22-christmas-december-25-solstice/qa/ep22_contact8.png",
        "script": "BATCH4_WINTER_SLATE.md",
        "highlights": "Roman solstice arch hook (no forced route map) → Blender 5.3 Grease Pencil 3-day horizon standstill (Dec 21–24 pause → Dec 25 northward return) with hairline callouts → candlelit Saturnalia & gilded Sol Invictus medallion → 3D macro solstice bokeh → intact 360° Gilded 0° Capricorn Brass Compass.",
        "accent": "#C69B49",
    },
    {
        "day": "Week 4 · Day 2 · Ep 23",
        "title": "Who Were the Three Magi? — The Babylonian Astrologers",
        "dir": "episodes/23-three-magi-babylonian-astrologers",
        "mp4": "episodes/23-three-magi-babylonian-astrologers/edit/ep23_three_magi_v1.mp4",
        "poster": "episodes/23-three-magi-babylonian-astrologers/edit/ep23_poster.png",
        "manifest": "episodes/23-three-magi-babylonian-astrologers/edit/ep23_v1_manifest.json",
        "sheet": "episodes/23-three-magi-babylonian-astrologers/qa/ep23_contact8.png",
        "script": "BATCH4_WINTER_SLATE.md",
        "highlights": "Babylonian priest-astrologers & clay cuneiform diary → intentional Babylon → Damascus → Jerusalem → Bethlehem caravan GIS map → Blender 5.3 Grease Pencil 7 BCE Jupiter–Saturn retrograde triple conjunction (May · Sep · Dec crossings in Pisces) → antique Roman Antioch Aries coin over 3D bokeh → Ahsoka Pisces-only spotlight.",
        "accent": "#3C6E91",
    },
    {
        "day": "Week 4 · Day 3 · Ep 24",
        "title": "What Would Jesus's Birth Chart Actually Look Like?",
        "dir": "episodes/24-jesus-birth-chart-sky",
        "mp4": "episodes/24-jesus-birth-chart-sky/edit/ep24_jesus_birth_chart_v1.mp4",
        "poster": "episodes/24-jesus-birth-chart-sky/edit/ep24_poster.png",
        "manifest": "episodes/24-jesus-birth-chart-sky/edit/ep24_v1_manifest.json",
        "sheet": "episodes/24-jesus-birth-chart-sky/qa/ep24_contact8.png",
        "script": "BATCH4_WINTER_SLATE.md",
        "highlights": "Bethlehem twilight sky hook (no forced route map) → Blender 5.3 Grease Pencil brass 12-house dual birth-wheel comparing Dec 25, 1 BCE (Sun in early Capricorn) vs. 7 BCE (Jupiter–Saturn in Pisces / Ichthys) with gilded celestial seals → intact 360° Gilded Bethlehem 31.70° N 12-House Zenith.",
        "accent": "#9A6B42",
    },
    {
        "day": "Week 4 · Day 4 · Ep 25",
        "title": "Do Humpback Whales Navigate to Hawaiʻi by the Stars?",
        "dir": "episodes/25-humpback-whales-hawaii-stars",
        "mp4": "episodes/25-humpback-whales-hawaii-stars/edit/ep25_humpback_whales_stars_v1.mp4",
        "poster": "episodes/25-humpback-whales-hawaii-stars/edit/ep25_poster.png",
        "manifest": "episodes/25-humpback-whales-hawaii-stars/edit/ep25_v1_manifest.json",
        "sheet": "episodes/25-humpback-whales-hawaii-stars/qa/ep25_contact8.png",
        "script": "BATCH4_WINTER_SLATE.md",
        "highlights": "Maui spyhopping humpback hook → intentional Glacier Bay, Alaska → Hawaiʻi · Maui 3,000-mile <1° great-circle GIS track (Travis Horton study) → underwater starlight refraction + naturalist brass dual-focus whale eye cross-section → golden eye-to-Pleiades spyhopping sightline → 7-star Pleiades bokeh → Ahsoka pure-stars Maui winter sky.",
        "accent": "#2C8A85",
    },
    {
        "day": "Week 4 · Day 5 · Ep 26",
        "title": "Why the Exact Sky the Minute You Were Born Will Never Repeat",
        "dir": "episodes/26-birth-minute-sky-never-repeats",
        "mp4": "episodes/26-birth-minute-sky-never-repeats/edit/ep26_birth_minute_sky_v1.mp4",
        "poster": "episodes/26-birth-minute-sky-never-repeats/edit/ep26_poster.png",
        "manifest": "episodes/26-birth-minute-sky-never-repeats/edit/ep26_v1_manifest.json",
        "sheet": "episodes/26-birth-minute-sky-never-repeats/qa/ep26_contact8.png",
        "script": "BATCH4_WINTER_SLATE.md",
        "highlights": "Observatory window hook + triple-clock brass medallion (no forced route map) → Blender 5.3 Grease Pencil 3-ring Cosmic Fingerprint Clock (24h horizon spin × 13°/day Moon & 5 planets × 25,772-yr precession) with hairline callouts → 3D macro bokeh → real-time Archival → Gilded → Ahsoka pure-stars finale.",
        "accent": "#7A63B8",
    },
]

WEEK3_EPISODES = [
    {
        "day": "Week 3 · Day 1 · Ep 15",
        "title": "The Great Pyramid of Giza — Earth's Hidden Dimensions",
        "dir": "episodes/15-giza-sacred-geometry",
        "mp4": "episodes/15-giza-sacred-geometry/edit/ep15_giza_sacred_geometry_v1.mp4",
        "poster": "episodes/15-giza-sacred-geometry/edit/ep15_poster.png",
        "manifest": "episodes/15-giza-sacred-geometry/edit/ep15_v1_manifest.json",
        "sheet": "episodes/15-giza-sacred-geometry/qa/ep15_contact8.png",
        "script": "BATCH3_WEEK3_SLATE.md",
        "highlights": "Giza × 43,200 = Earth hook → Nile quarry GIS route + 2.3M limestone pop-in → Blender 5.3 Grease Pencil 51.84° Great Pyramid with live sketched π circle, φ triangle & Earth wireframe → 3D macro bokeh stars (72 yrs = 1°) → coded Gilded Obsidian 3D Brass Drafting Compass on True Meridian.",
        "accent": "#C69B49",
    },
    {
        "day": "Week 3 · Day 2 · Ep 16",
        "title": "Why the Pyramids of Giza Mirror Orion's Belt",
        "dir": "episodes/16-giza-orion-star-shafts",
        "mp4": "episodes/16-giza-orion-star-shafts/edit/ep16_giza_orion_star_shafts_v1.mp4",
        "poster": "episodes/16-giza-orion-star-shafts/edit/ep16_poster.png",
        "manifest": "episodes/16-giza-orion-star-shafts/edit/ep16_v1_manifest.json",
        "sheet": "episodes/16-giza-orion-star-shafts/qa/ep16_contact8.png",
        "script": "BATCH3_WEEK3_SLATE.md",
        "highlights": "Crooked Orion's Belt hook → Nile mirror GIS + Osiris pop-in → Blender 5.3 Grease Pencil cutaway pyramid firing all 4 exact star shafts (45° Alnitak, 39.5° Sirius, 32.5° Thuban, 39° Kochab) → 3D macro Orion & Sirius bokeh + winged Isis pop-in → coded Ahsoka 3/4 Relief isolating ONLY Orion.",
        "accent": "#2E7D9B",
    },
    {
        "day": "Week 3 · Day 3 · Ep 17",
        "title": "Stonehenge — The 5,000-Year-Old Eclipse Computer",
        "dir": "episodes/17-stonehenge-megalith-computer",
        "mp4": "episodes/17-stonehenge-megalith-computer/edit/ep17_stonehenge_megalith_computer_v1.mp4",
        "poster": "episodes/17-stonehenge-megalith-computer/edit/ep17_poster.png",
        "manifest": "episodes/17-stonehenge-megalith-computer/edit/ep17_v1_manifest.json",
        "sheet": "episodes/17-stonehenge-megalith-computer/qa/ep17_contact8.png",
        "script": "BATCH3_WEEK3_SLATE.md",
        "highlights": "25-ton sarsens hook → Preseli Hills Wales → Marlborough Downs → Stonehenge GIS → Blender 5.3 Grease Pencil Stonehenge with Heel Stone summer solstice laser + 56 Aubrey Holes & 3 orbiting lunar eclipse markers → 3D macro solstice bokeh + eclipse emblem → coded Archival 1850 3D Brass Compass sweeping 112° solstice arc.",
        "accent": "#5A7D65",
    },
    {
        "day": "Week 3 · Day 4 · Ep 18",
        "title": "Hawaiʻi's Ancient Star Temples & Sacred Sky Paths",
        "dir": "episodes/18-hawaii-star-temples",
        "mp4": "episodes/18-hawaii-star-temples/edit/ep18_hawaii_star_temples_v1.mp4",
        "poster": "episodes/18-hawaii-star-temples/edit/ep18_poster.png",
        "manifest": "episodes/18-hawaii-star-temples/edit/ep18_v1_manifest.json",
        "sheet": "episodes/18-hawaii-star-temples/qa/ep18_contact8.png",
        "script": "BATCH3_WEEK3_SLATE.md",
        "highlights": "Coastal basalt heiau hook → 3D macro Pleiades/Makaliʻi bokeh + Makahiki Akua Loa standard pop-in → Hawaiian Archipelago GIS (Kauaʻi, Oʻahu Kūkaniloko, Maui Haleakalā, Hawaiʻi Puʻukoholā) → Blender 5.3 Grease Pencil basalt heiau + Makaliʻi laser + Kāne/Kanaloa tropic arcs → sailing double-hulled waʻa + 32-house Kūkulu Star Compass diagram → coded Ahsoka pure-stars Maui sky.",
        "accent": "#2C8A85",
    },
    {
        "day": "Week 3 · Day 5 · Ep 19",
        "title": "Chichén Itzá — The Pyramid That Summons a Serpent of Light",
        "dir": "episodes/19-chichen-itza-equinox-serpent",
        "mp4": "episodes/19-chichen-itza-equinox-serpent/edit/ep19_chichen_itza_equinox_serpent_v1.mp4",
        "poster": "episodes/19-chichen-itza-equinox-serpent/edit/ep19_poster.png",
        "manifest": "episodes/19-chichen-itza-equinox-serpent/edit/ep19_v1_manifest.json",
        "sheet": "episodes/19-chichen-itza-equinox-serpent/qa/ep19_contact8.png",
        "script": "BATCH3_WEEK3_SLATE.md",
        "highlights": "El Castillo equinox sunset hook → Maya World GIS (Tikal→Palenque→Uxmal→Chichén Itzá) → Blender 5.3 Grease Pencil 9-tier El Castillo with flush 4-way stairways, 7 golden equinox triangles & carved Kukulkan serpent head pop-in (4 × 91 + 1 = 365 days) → El Caracol + spoke-free 3D macro Venus bokeh & Maya glyph → coded Gilded Obsidian Equinox crossing + Venus trajectory.",
        "accent": "#D46350",
    },
    {
        "day": "Week 3 · Day 6 · Ep 20",
        "title": "Göbekli Tepe — The 11,600-Year-Old Star Temple",
        "dir": "episodes/20-gobekli-tepe-star-temple",
        "mp4": "episodes/20-gobekli-tepe-star-temple/edit/ep20_gobekli_tepe_star_temple_v1.mp4",
        "poster": "episodes/20-gobekli-tepe-star-temple/edit/ep20_poster.png",
        "manifest": "episodes/20-gobekli-tepe-star-temple/edit/ep20_v1_manifest.json",
        "sheet": "episodes/20-gobekli-tepe-star-temple/qa/ep20_contact8.png",
        "script": "BATCH3_WEEK3_SLATE.md",
        "highlights": "6,000 yrs before Stonehenge hook + proportional 9600 BCE timeline bar → Anatolia→Ur→Giza GIS + 16-ton T-pillar human-scale pop-in → Pillar 43 Vulture Stone relief → 3D macro ruby Antares & Scorpius bokeh → Blender 5.3 Grease Pencil Enclosure D T-pillars + Sirius sightline + 5% excavated bar → coded Archival 1850 3/4 Relief isolating ONLY Scorpius.",
        "accent": "#9A6B42",
    },
    {
        "day": "Week 3 · Day 7 · Ep 21 (Finale)",
        "title": "The Seven Sisters — The 100,000-Year-Old Sky Story",
        "dir": "episodes/21-pleiades-seven-sisters",
        "mp4": "episodes/21-pleiades-seven-sisters/edit/ep21_pleiades_seven_sisters_v1.mp4",
        "poster": "episodes/21-pleiades-seven-sisters/edit/ep21_poster.png",
        "manifest": "episodes/21-pleiades-seven-sisters/edit/ep21_v1_manifest.json",
        "sheet": "episodes/21-pleiades-seven-sisters/qa/ep21_contact8.png",
        "script": "BATCH3_WEEK3_SLATE.md",
        "highlights": "7 Sisters / only 6 stars hook + 6-vs-7 Pleiades medallion → Greece, Aboriginal Australia, Japan (Subaru), Hawaiʻi (Makaliʻi) & Egypt global Equal Earth myth web → Blender 5.3 Grease Pencil −100,000-yr Pleione→Atlas separation rewind → 3D macro Pleiades 7-star dipper bokeh → real-time Archival→Ahsoka 3/4 Relief morph isolating ONLY Taurus / Pleiades.",
        "accent": "#4F6DA8",
    },
]

WEEK2_EPISODES = [
    {
        "day": "Week 2 · Day 1 · Ep 08",
        "title": "Enheduanna — The First Named Author Was a Moon Priestess",
        "dir": "episodes/08-enheduanna-ur",
        "mp4": "episodes/08-enheduanna-ur/edit/ep08_enheduanna_v1.mp4",
        "poster": "episodes/08-enheduanna-ur/edit/ep08_poster.png",
        "manifest": "episodes/08-enheduanna-ur/edit/ep08_v1_manifest.json",
        "sheet": "episodes/08-enheduanna-ur/qa/ep08_v1_contact_sheet_8f.png",
        "script": "BATCH2_WEEK2_SLATE.md",
        "highlights": "Ur 2300 BCE Great Ziggurat hook → Twilight Indigo Geodesic Star-Dome unfolding in gold→cyan Ahsoka lasers + real smoked-obsidian mirror reflection → Mesopotamia GIS (Ur→Uruk→Nippur) → clay cuneiform writing + Homer medallion → coded Archival 1850 3/4 Relief Moon.",
        "accent": "#C69B49",
    },
    {
        "day": "Week 2 · Day 2 · Ep 09",
        "title": "Babylon's Seven-Story Sky Temples (7 Days & 12 Signs)",
        "dir": "episodes/09-babylon-sky-temples",
        "mp4": "episodes/09-babylon-sky-temples/edit/ep09_babylon_temples_v1.mp4",
        "poster": "episodes/09-babylon-sky-temples/edit/ep09_poster.png",
        "manifest": "episodes/09-babylon-sky-temples/edit/ep09_v1_manifest.json",
        "sheet": "episodes/09-babylon-sky-temples/qa/ep09_v1_contact_sheet_8f.png",
        "script": "BATCH2_WEEK2_SLATE.md",
        "highlights": "7-story Etemenanki hook → jewel-toned 7-tier Blender planetary ziggurat wheel + crisp vector 7-planet glyph badges → Star-Dome unfolding amber→rose-gold lasers with mirror reflection → Fertile Crescent GIS → coded Gilded Birth Chart (12 houses & 7 wanderers).",
        "accent": "#D46350",
    },
    {
        "day": "Week 2 · Day 3 · Ep 10",
        "title": "The Dendera Zodiac — 2,000-Year-Old Carved Egyptian Star Map",
        "dir": "episodes/10-dendera-zodiac-egypt",
        "mp4": "episodes/10-dendera-zodiac-egypt/edit/ep10_dendera_zodiac_v1.mp4",
        "poster": "episodes/10-dendera-zodiac-egypt/edit/ep10_poster.png",
        "manifest": "episodes/10-dendera-zodiac-egypt/edit/ep10_v1_manifest.json",
        "sheet": "episodes/10-dendera-zodiac-egypt/qa/ep10_v1_contact_sheet_8f.png",
        "script": "BATCH2_WEEK2_SLATE.md",
        "highlights": "Temple of Hathor hook → Star-Dome turquoise→gold Ahsoka lasers + mirror reflection → HISTORICALLY ACCURATE Louvre Dendera Zodiac stone relief in Blender EEVEE with FOG_GLOW laser halos locked onto carved Leo, Taurus, Libra & Pisces → Dendera→Alexandria→Paris (Louvre) GIS → Archival→Ahsoka switch.",
        "accent": "#2C8A85",
    },
    {
        "day": "Week 2 · Day 4 · Ep 11",
        "title": "Caroline Herschel — First Woman Paid to Map the Night Sky",
        "dir": "episodes/11-caroline-herschel-comets",
        "mp4": "episodes/11-caroline-herschel-comets/edit/ep11_caroline_herschel_v1.mp4",
        "poster": "episodes/11-caroline-herschel-comets/edit/ep11_poster.png",
        "manifest": "episodes/11-caroline-herschel-comets/edit/ep11_v1_manifest.json",
        "sheet": "episodes/11-caroline-herschel-comets/qa/ep11_v1_contact_sheet_8f.png",
        "script": "BATCH2_WEEK2_SLATE.md",
        "highlights": "4'3\" Paid to Hunt Comets hook → Hanover→Bath→Slough GIS + William Herschel medallion → precision Blender 8 parabolic comet orbits & brass sweeper → Star-Dome icy comet-cyan lasers + golden Andromeda/Cassiopeia highlights & warm natural reflection → coded Ahsoka Zenith deep-sky sweep.",
        "accent": "#4F8DA8",
    },
    {
        "day": "Week 2 · Day 5 · Ep 12",
        "title": "Wait… Why Doesn't Your Zodiac Sign Match Tonight's Sky?",
        "dir": "episodes/12-zodiac-precession-sky",
        "mp4": "episodes/12-zodiac-precession-sky/edit/ep12_zodiac_precession_v1.mp4",
        "poster": "episodes/12-zodiac-precession-sky/edit/ep12_poster.png",
        "manifest": "episodes/12-zodiac-precession-sky/edit/ep12_v1_manifest.json",
        "sheet": "episodes/12-zodiac-precession-sky/qa/ep12_v1_contact_sheet_8f.png",
        "script": "BATCH2_WEEK2_SLATE.md",
        "highlights": "Pattern-interrupt birthday sky hook → precision Blender 23.4° wobbling Earth (25,772-yr precession) → Babylon→Alexandria→Rhodes GIS + Hipparchus medallion → Star-Dome sequential Aries→Pisces→Aquarius laser highlights (gold→cyan→violet) → unobstructed Gilded live Astronomy/Astrology switch.",
        "accent": "#7A63B8",
    },
    {
        "day": "Week 2 · Day 6 · Ep 13",
        "title": "Henrietta Swan Leavitt — The Deaf Astronomer Who Measured Space",
        "dir": "episodes/13-henrietta-swan-leavitt",
        "mp4": "episodes/13-henrietta-swan-leavitt/edit/ep13_henrietta_leavitt_v1.mp4",
        "poster": "episodes/13-henrietta-swan-leavitt/edit/ep13_poster.png",
        "manifest": "episodes/13-henrietta-swan-leavitt/edit/ep13_v1_manifest.json",
        "sheet": "episodes/13-henrietta-swan-leavitt/qa/ep13_v1_contact_sheet_8f.png",
        "script": "BATCH2_WEEK2_SLATE.md",
        "highlights": "30¢/hour Harvard glass photo plates hook → Arequipa, Peru → Cambridge, MA GIS → Star-Dome golden Cepheus & Cassiopeia laser pulse with rhythmic Cepheid heartbeat SFX & mirror reflection → Edwin Hubble medallion over distant galaxies → coded Ahsoka 3/4 Relief deep-sky vault.",
        "accent": "#D47B8B",
    },
    {
        "day": "Week 2 · Day 7 · Ep 14 (Finale)",
        "title": "Cecilia Payne-Gaposchkin — She Proved What Stars Are Made Of",
        "dir": "episodes/14-cecilia-payne-starlight",
        "mp4": "episodes/14-cecilia-payne-starlight/edit/ep14_cecilia_payne_v1.mp4",
        "poster": "episodes/14-cecilia-payne-starlight/edit/ep14_poster.png",
        "manifest": "episodes/14-cecilia-payne-starlight/edit/ep14_v1_manifest.json",
        "sheet": "episodes/14-cecilia-payne-starlight/qa/ep14_v1_contact_sheet_8f.png",
        "script": "BATCH2_WEEK2_SLATE.md",
        "highlights": "\"IMPOSSIBLE.\" Harvard 1925 prism hook → Cambridge UK → Cambridge MA GIS → animated archival Hydrogen Balmer Spectroscopy plate (74% H / 24% He) → Henry Norris Russell medallion → Star-Dome H-α ruby-rose + Balmer-β cyan finale → 3-colorway Map of the Heavens showcase (Archival → Gilded → Ahsoka).",
        "accent": "#C94C62",
    },
]

EPISODES = [
    {
        "day": "Day 1 · Ep 01 (v2)",
        "title": "The Astrolabe — Pocket Model of the Sky",
        "dir": "episodes/01-astrolabe",
        "mp4": "episodes/01-astrolabe/edit/ep01_astrolabe_mvp_v2.mp4",
        "poster": "episodes/01-astrolabe/edit/ep01_mvp_v2_poster.png",
        "manifest": "episodes/01-astrolabe/edit/ep01_v2_manifest.json",
        "sheet": "episodes/01-astrolabe/qa/ep01_v2_contact_sheet.png",
        "script": "episodes/01-astrolabe/SCRIPT_AND_SHOTLIST.md",
        "highlights": "Precision Blender EEVEE 5-layer explosion (back-mounted Alidade, Aleppo 36.2°N Tympan, 20 real HYG star pointers) → Omni 1.2 Flash star sighting → concentric brass Rete lock onto Pathfindr's archival Map of the Heavens poster.",
        "accent": "#C69B49",
    },
    {
        "day": "Day 2 · Ep 02 (v3)",
        "title": "History of the Astrolabe & Mariam al-Astrulabi",
        "dir": "episodes/02-mariam-al-astrulabi",
        "mp4": "episodes/02-mariam-al-astrulabi/edit/ep02_mariam_history_v3.mp4",
        "poster": "episodes/02-mariam-al-astrulabi/edit/ep02_v3_poster.png",
        "manifest": "episodes/02-mariam-al-astrulabi/edit/ep02_v3_manifest.json",
        "sheet": "episodes/02-mariam-al-astrulabi/qa/ep02_v3_contact_sheet_8f.png",
        "script": "episodes/02-mariam-al-astrulabi/SCRIPT_AND_SHOTLIST.md",
        "highlights": "Frame-1 anti-scroll 3D relief fan → Hipparchus & Hypatia portrait medallions → real Natural Earth 50m Baghdad/Córdoba/Damascus/Aleppo dashed route map → Mariam in Aleppo court & workshop → tight 0.9s exhale.",
        "accent": "#D46350",
    },
    {
        "day": "Day 3 · Ep 03",
        "title": "The Antikythera Mechanism — 2,000-Year-Old Bronze Computer",
        "dir": "episodes/03-antikythera-mechanism",
        "mp4": "episodes/03-antikythera-mechanism/edit/ep03_antikythera_v1.mp4",
        "poster": "episodes/03-antikythera-mechanism/edit/ep03_poster.png",
        "manifest": "episodes/03-antikythera-mechanism/edit/ep03_v1_manifest.json",
        "sheet": "episodes/03-antikythera-mechanism/qa/ep03_v1_contact_sheet_8f.png",
        "script": "episodes/03-antikythera-mechanism/SCRIPT_AND_SHOTLIST.md",
        "highlights": "1901 Aegean sponge diver → precision Blender EEVEE meshing 30-tooth bronze gear train → Rhodes/Alexandria → Antikythera shipwreck map → 4 cycle icon pop-ins + Archimedes medallion → live coded Map of the Heavens lunar cycles.",
        "accent": "#8FB8A6",
    },
    {
        "day": "Day 4 · Ep 04",
        "title": "Hypatia of Alexandria & The Spinning Armillary Sphere",
        "dir": "episodes/04-hypatia-armillary-sphere",
        "mp4": "episodes/04-hypatia-armillary-sphere/edit/ep04_hypatia_armillary_v1.mp4",
        "poster": "episodes/04-hypatia-armillary-sphere/edit/ep04_poster.png",
        "manifest": "episodes/04-hypatia-armillary-sphere/edit/ep04_v1_manifest.json",
        "sheet": "episodes/04-hypatia-armillary-sphere/qa/ep04_v1_contact_sheet_8f.png",
        "script": "episodes/04-hypatia-armillary-sphere/SCRIPT_AND_SHOTLIST.md",
        "highlights": "Tiffany-grade Blender EEVEE nesting golden Armillary Sphere + Horizon/Meridian/Equator/Zodiac badges → Alexandria converging GIS map → Hypatia character → live coded ASTRONOMY / ASTROLOGY switch payoff.",
        "accent": "#D98A9C",
    },
    {
        "day": "Day 5 · Ep 05",
        "title": "Tycho Brahe & The Island Observatory of Hven",
        "dir": "episodes/05-tycho-brahe-uraniborg",
        "mp4": "episodes/05-tycho-brahe-uraniborg/edit/ep05_tycho_brahe_v1.mp4",
        "poster": "episodes/05-tycho-brahe-uraniborg/edit/ep05_poster.png",
        "manifest": "episodes/05-tycho-brahe-uraniborg/edit/ep05_v1_manifest.json",
        "sheet": "episodes/05-tycho-brahe-uraniborg/qa/ep05_v1_contact_sheet_8f.png",
        "script": "episodes/05-tycho-brahe-uraniborg/SCRIPT_AND_SHOTLIST.md",
        "highlights": "Brass-nosed Tycho & tame elk → Copenhagen→Hven GIS map → Blender EEVEE 90° Mural Quadrant & 1572 Cassiopeia supernova + sculpted planets → Hven→Prague Kepler medallion & golden ellipse → live ecliptic web engine.",
        "accent": "#96A6DC",
    },
    {
        "day": "Day 6 · Ep 06",
        "title": "Celestial Globes & Ancient Star Atlases",
        "dir": "episodes/06-celestial-globes-zodiac-atlases",
        "mp4": "episodes/06-celestial-globes-zodiac-atlases/edit/ep06_celestial_globes_v1.mp4",
        "poster": "episodes/06-celestial-globes-zodiac-atlases/edit/ep06_poster.png",
        "manifest": "episodes/06-celestial-globes-zodiac-atlases/edit/ep06_v1_manifest.json",
        "sheet": "episodes/06-celestial-globes-zodiac-atlases/qa/ep06_v1_contact_sheet_8f.png",
        "script": "episodes/06-celestial-globes-zodiac-atlases/SCRIPT_AND_SHOTLIST.md",
        "highlights": "Blender EEVEE deep-teal enamel & brass 3D Celestial Globe (980 real HYG stars + 1,177 constellation strokes) → Alexandria→Amsterdam map with Ptolemy & Cellarius pop-ins → illuminated zodiac atlas → live coded web toggle.",
        "accent": "#103B4A",
    },
    {
        "day": "Day 7 · Ep 07 (Finale)",
        "title": "The Polynesian Star Compass & Maui Skies",
        "dir": "episodes/07-polynesian-star-compass",
        "mp4": "episodes/07-polynesian-star-compass/edit/ep07_polynesian_wayfinding_v1.mp4",
        "poster": "episodes/07-polynesian-star-compass/edit/ep07_poster.png",
        "manifest": "episodes/07-polynesian-star-compass/edit/ep07_v1_manifest.json",
        "sheet": "episodes/07-polynesian-star-compass/qa/ep07_v1_contact_sheet_8f.png",
        "script": "episodes/07-polynesian-star-compass/SCRIPT_AND_SHOTLIST.md",
        "highlights": "Brass-to-Pacific smash cut → Tahiti→Marquesas→Hawaiʻi/Maui GIS voyaging map → Blender EEVEE 32-house Hawaiian Star Compass (Kūkulu) → Hōkūleʻa with Mau Piailug & Nainoa Thompson pop-ins → Maui 1942 3D relief starlight → live Maui web skies.",
        "accent": "#2C6E7F",
    },
]


def _render_cards(ep_list):
    cards = []
    ready = 0
    for ep in ep_list:
        mp4_p = STUDIO_ROOT / ep["mp4"]
        man_p = STUDIO_ROOT / ep["manifest"]
        sheet_p = STUDIO_ROOT / ep["sheet"]
        poster_p = STUDIO_ROOT / ep["poster"]
        tl_rel = f"{ep['dir']}/edit/timeline.json" if (STUDIO_ROOT / ep["dir"] / "edit/timeline.json").exists() else f"{ep['dir']}/timeline.json"
        tl_p = STUDIO_ROOT / tl_rel

        if mp4_p.exists():
            ready += 1
            dur, lufs, mb = "", "", ""
            if man_p.exists():
                m = json.loads(man_p.read_text(encoding="utf-8"))
                dur = f"{m.get('duration_sec', '')}s"
                lufs = f"{m.get('master_lufs', '')} LUFS"
                mb = f"{m.get('size_mb', '')} MB"
            v_mp4 = int(mp4_p.stat().st_mtime)
            meta_line = " · ".join([x for x in [dur, "1080×1920 @ 24fps", lufs, mb] if x])
            poster_attr = f' poster="/{ep["poster"]}?v={int(poster_p.stat().st_mtime)}"' if poster_p.exists() else ""
            tl_badge = f' · <a href="/{tl_rel}" target="_blank">timeline.json</a>' if tl_p.exists() else ""
            sheet_html = ""
            if sheet_p.exists():
                v_sh = int(sheet_p.stat().st_mtime)
                sheet_html = f"""
                <a href="/{ep['sheet']}?v={v_sh}" target="_blank" style="display:block; margin-top:10px;">
                  <img src="/{ep['sheet']}?v={v_sh}" alt="QA Contact Sheet" style="width:100%; border-radius:8px; border:1px solid rgba(46,36,33,0.12);" />
                </a>"""
            cards.append(f"""
            <article class="ep-card">
              <div class="ep-video-col">
                <video controls playsinline preload="metadata"{poster_attr} style="width:100%; border-radius:12px; aspect-ratio:9/16; background:#103B4A; box-shadow:0 10px 26px rgba(46,36,33,0.14);">
                  <source src="/{ep['mp4']}?v={v_mp4}" type="video/mp4" />
                </video>
              </div>
              <div class="ep-info-col">
                <span class="badge" style="background:{ep['accent']};">{html.escape(ep['day'])}</span>
                <h3 style="margin:8px 0 6px; font-size:19px;">{html.escape(ep['title'])}</h3>
                <p class="meta" style="margin:0 0 10px;">{html.escape(meta_line)} · <a href="/{ep['script']}" target="_blank">Script</a>{tl_badge}</p>
                <p class="notes" style="margin:0 0 8px;">{html.escape(ep['highlights'])}</p>
                {sheet_html}
              </div>
            </article>
            """)
        else:
            cards.append(f"""
            <article class="ep-card" style="opacity:0.7;">
              <div class="ep-info-col" style="grid-column: span 2;">
                <span class="badge" style="background:#888;">{html.escape(ep['day'])} · Rendering</span>
                <h3 style="margin:8px 0 6px; font-size:19px;">{html.escape(ep['title'])}</h3>
                <p class="notes">{html.escape(ep['highlights'])}</p>
              </div>
            </article>
            """)
    return cards, ready


def build_index_html() -> str:
    w6_cards, w6_ready = _render_cards(WEEK6_EPISODES)
    w5_cards, w5_ready = _render_cards(WEEK5_EPISODES)
    w4_cards, w4_ready = _render_cards(WEEK4_EPISODES)
    w3_cards, w3_ready = _render_cards(WEEK3_EPISODES)
    w2_cards, w2_ready = _render_cards(WEEK2_EPISODES)
    w1_cards, w1_ready = _render_cards(EPISODES)
    total_ready = w1_ready + w2_ready + w3_ready + w4_ready + w5_ready + w6_ready

    # 22k Gold-Foil Tarot & Archival Rose Cardstock Macro Glides (4 Clips)
    tarot_cards = []
    tarot_clips = [
        ("22k Gold-Foil Tarot Front — Sky Globe Macro Glide", "library/tarot-foil/cycles_tarot_front_macro_glide.mp4", "library/tarot-foil/qa_cycles_tarot_front_macro_glide.png"),
        ("22k Gold-Foil Tarot Back — Leo Magic Square Glide", "library/tarot-foil/cycles_tarot_back_magic_square_glide.mp4", "library/tarot-foil/qa_cycles_tarot_back_magic_square_glide.png"),
        ("22k Gold-Foil Dual Tarot — Front & Back Focus Rack", "library/tarot-foil/cycles_tarot_dual_reveal.mp4", "library/tarot-foil/qa_cycles_tarot_dual_reveal.png"),
        ("Archival Rose Cardstock — Virgo & Natal Sky Glide", "library/tarot-foil/cycles_magic_square_rose_cardstock.mp4", "library/tarot-foil/qa_cycles_magic_square_rose_cardstock.png"),
    ]
    for tlabel, tmp4, tqa in tarot_clips:
        if (STUDIO_ROOT / tmp4).exists():
            p_attr = f' poster="/{tqa}"' if (STUDIO_ROOT / tqa).exists() else ""
            tarot_cards.append(f"""
            <div class="audio-card" style="text-align:center;">
              <video controls loop muted playsinline preload="metadata"{p_attr} style="width:100%; max-width:240px; border-radius:10px; aspect-ratio:9/16; background:#141519;">
                <source src="/{tmp4}" type="video/mp4" />
              </video>
              <div style="margin-top:8px; font-size:13px; font-weight:600;">{html.escape(tlabel)}</div>
            </div>
            """)

    # 6-Variant Multi-Color / Multi-Sign Archival Magic Square Gallery
    msq_cards = []
    msq_items = [
        ("Virgo · Archival Rose (Pink Cotton-Rag)", "library/magic-squares/ms_01_virgo_archival_rose_tarot_back.png"),
        ("Leo · Gilded Obsidian (22k Gold Foil)", "library/magic-squares/ms_02_leo_obsidian_gold_tarot_back.png"),
        ("Taurus · Archival Sage (Emerald Paper)", "library/magic-squares/ms_03_taurus_sage_emerald_tarot_back.png"),
        ("Pisces · Archival Sky (Slate Blue)", "library/magic-squares/ms_04_pisces_archival_sky_tarot_back.png"),
        ("Scorpio · Dune Tarot (Warm Desert Parchment)", "library/magic-squares/ms_05_scorpio_dune_tarot_tarot_back.png"),
        ("Aquarius · Archival Sun (Warm Sepia)", "library/magic-squares/ms_06_aquarius_archival_sun_tarot_back.png"),
    ]
    for mlabel, mpng in msq_items:
        if (STUDIO_ROOT / mpng).exists():
            msq_cards.append(f"""
            <div class="audio-card" style="text-align:center;">
              <a href="/{mpng}" target="_blank" style="display:block;">
                <img src="/{mpng}" alt="{html.escape(mlabel)}" style="width:100%; max-width:210px; border-radius:10px; border:1px solid rgba(46,36,33,0.16); box-shadow:0 6px 16px rgba(46,36,33,0.10);" />
              </a>
              <div style="margin-top:8px; font-size:13px; font-weight:600;">{html.escape(mlabel)}</div>
            </div>
            """)

    # Audio beds & auditions
    score_cards = []
    scores = [
        ("Batch 6 — Esoteric Delphi Oracle Lyre, Frame Drum & Whispered Chimes (Ep 32, 34, 35, 36 & 37)", "/audio-beds/score_esoteric_delphi_oracle.mp3"),
        ("Batch 6 — Esoteric Renaissance Tarot Velvet Harp, Lute & Solar Drone (Ep 33 & 38)", "/audio-beds/score_esoteric_tarot_velvet.mp3"),
        ("Batch 5 — Esoteric Vedic Tanpura, Bansuri & Silk Road Guzheng (Ep 27, 28 & 31)", "/audio-beds/score_esoteric_vedic_silkroad.mp3"),
        ("Batch 5 — Esoteric Andean Quena, Bowed Cello & Desert Oud (Ep 29 & 30)", "/audio-beds/score_esoteric_andes_desert.mp3"),
        ("Batch 4 — Esoteric Winter Solstice Cello & Sacred Flute (Ep 22, 23, 24 & 26)", "/audio-beds/score_esoteric_winter_solstice.mp3"),
        ("Batch 4 — Esoteric Pacific Star-Ocean & Whales (Ep 25)", "/audio-beds/score_esoteric_pacific_whales.mp3"),
        ("Batch 3 — Esoteric Giza Monolith & Ney Flute (Ep 15 & 16)", "/audio-beds/score_esoteric_giza_monolith.mp3"),
        ("Batch 3 — Esoteric Stone Solstice & Handpan (Ep 17, 18 & 21)", "/audio-beds/score_esoteric_stone_solstice.mp3"),
        ("Batch 3 — Esoteric Maya & Anatolia Temple Flute (Ep 19 & 20)", "/audio-beds/score_esoteric_maya_anatolia.mp3"),
        ("Batch 2 — Esoteric Mesopotamia Temple (Ep 08 & 09)", "/audio-beds/score_esoteric_mesopotamia_temple.mp3"),
        ("Batch 2 — Esoteric Egyptian Sanctuary (Ep 10 & 12)", "/audio-beds/score_esoteric_egyptian_sanctuary.mp3"),
        ("Batch 2 — Esoteric Cosmic Prism (Ep 11, 13 & 14)", "/audio-beds/score_esoteric_cosmic_prism.mp3"),
        ("Week 1 — Esoteric Yoga Aleppo / Astrolabe (Ep 02)", "/episodes/02-mariam-al-astrulabi/audio/ep02_score_esoteric_yoga.mp3"),
        ("Week 1 — Esoteric Mechanical Handpan Pulse (Ep 03 & 05)", "/audio-beds/score_esoteric_mechanical_pulse.mp3"),
        ("Week 1 — Esoteric Ocean & Celestial Cosmos (Ep 04, 06 & 07)", "/audio-beds/score_esoteric_ocean_cosmos.mp3"),
    ]
    for label, rel in scores:
        if (STUDIO_ROOT / rel.lstrip("/")).exists():
            score_cards.append(f"""
            <div class="audio-card">
              <strong>{html.escape(label)}</strong>
              <audio controls preload="metadata" style="width:100%; margin-top:8px;">
                <source src="{html.escape(rel)}" type="audio/mpeg" />
              </audio>
            </div>
            """)

    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Pathfindr Celestial Story Studio — 38-Episode Showcase</title>
  <style>
    :root {{
      --cream: #FAF3E6;
      --blush: #F7E4DC;
      --coral: #D46350;
      --sage: #8FB8A6;
      --ink: #2E2421;
      --teal: #103B4A;
    }}
    * {{ box-sizing: border-box; }}
    body {{
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Georgia, serif;
      background: linear-gradient(180deg, var(--cream) 0%, #FFFBF4 100%);
      color: var(--ink);
      line-height: 1.5;
    }}
    header {{
      background: linear-gradient(135deg, var(--blush), var(--cream) 55%, #E7F0EC);
      border-bottom: 1px solid rgba(46,36,33,0.12);
      padding: 28px 24px;
    }}
    .wrap {{ max-width: 1320px; margin: 0 auto; padding: 0 20px 64px; }}
    h1 {{ margin: 0 0 6px; font-size: 28px; letter-spacing: -0.02em; }}
    .sub {{ margin: 0; color: #5C4B44; font-size: 15px; }}
    .pill-row {{ display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }}
    .pill {{
      background: #fff;
      border: 1px solid rgba(46,36,33,0.14);
      border-radius: 999px;
      padding: 4px 12px;
      font-size: 12.5px;
      font-weight: 600;
    }}
    h2 {{
      margin: 34px 0 16px;
      font-size: 20px;
      border-bottom: 2px solid rgba(212,99,80,0.32);
      padding-bottom: 6px;
    }}
    .ep-grid {{
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(560px, 1fr));
      gap: 22px;
    }}
    @media (max-width: 640px) {{ .ep-grid {{ grid-template-columns: 1fr; }} }}
    .ep-card {{
      display: grid;
      grid-template-columns: 225px 1fr;
      gap: 18px;
      background: #fff;
      border: 1px solid rgba(46,36,33,0.12);
      border-radius: 16px;
      padding: 16px;
      box-shadow: 0 8px 24px rgba(46,36,33,0.06);
      align-items: start;
    }}
    @media (max-width: 560px) {{ .ep-card {{ grid-template-columns: 1fr; }} }}
    .badge {{
      display: inline-block;
      color: #fff;
      font-size: 11.5px;
      font-weight: 700;
      padding: 3px 10px;
      border-radius: 999px;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }}
    .meta {{ font-size: 12.5px; color: #6B5850; }}
    .notes {{ font-size: 13.5px; color: #4A3B35; }}
    .audio-grid {{
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
      gap: 16px;
    }}
    .audio-card {{
      background: #fff;
      border: 1px solid rgba(46,36,33,0.12);
      border-radius: 12px;
      padding: 14px 16px;
      box-shadow: 0 4px 16px rgba(46,36,33,0.05);
      font-size: 14px;
    }}
    a {{ color: var(--teal); font-weight: 600; }}
  </style>
</head>
<body>
  <header>
    <div class="wrap" style="padding-bottom:0;">
      <h1>Pathfindr Celestial Story Studio — 38-Episode Showcase ({total_ready}/38 Ready)</h1>
      <p class="sub"><em>Mysteries, Goddesses &amp; Gold-Foil Tarot × World Astrology Systems × Sacred Winter Skies &amp; Whales × Megalithic Star Temples × Women of Astronomy × Instruments of the Sky</em> · 9:16 (1080×1920 @ 24fps) · Zero Ahsoka · Zero Generic Bokeh · Cotton-Rag Cardstock <em>Map of the Heavens</em> × 22k Gold-Foil Tarot &amp; Magic Squares × Universal Warm Leda CTAs</p>
      <div class="pill-row">
        <span class="pill">Leda (Gemini 3.8 Flash TTS · −14.0 LUFS)</span>
        <span class="pill">15 Esoteric Sacred-Sky Lyria 3.5 Scores</span>
        <span class="pill">NEW: Batch 6 Mysteries, Goddesses &amp; Tarot (Ep 32–38)</span>
        <span class="pill">Full 38-Ep Cotton-Rag Cardstock Refresh</span>
        <span class="pill">22k Gold-Foil Tarot &amp; 6-Colorway Magic Squares</span>
        <span class="pill">Colab G4 Cycles GP Renders</span>
      </div>
    </div>
  </header>

  <main class="wrap">
    <h2>NEW — Batch 6: Sky Mysteries, Goddesses, Mindful Rhythms &amp; Gold-Foil Tarot (Episodes 32 – 38 · {w6_ready}/7 Ready)</h2>
    <div class="ep-grid">
      {''.join(w6_cards)}
    </div>

    <h2>Batch 5 (Upgraded v2 &amp; Cardstock Refreshed): Astrology &amp; Sky Systems Around the World (Episodes 27 – 31 · {w5_ready}/5 Ready)</h2>
    <div class="ep-grid">
      {''.join(w5_cards)}
    </div>

    <h2>Batch 4 (Cardstock Refreshed): Sacred Winter Skies, Christmas Astrology &amp; Hawaiʻi's Whales (Episodes 22 – 26 · {w4_ready}/5 Ready)</h2>
    <div class="ep-grid">
      {''.join(w4_cards)}
    </div>

    <h2>Week-Three Slate (Cardstock Refreshed): Sacred Geometry &amp; Megalithic Star Temples (Episodes 15 – 21 · {w3_ready}/7 Ready)</h2>
    <div class="ep-grid">
      {''.join(w3_cards)}
    </div>

    <h2>Week-Two Slate (Cardstock Refreshed): Women of Astronomy × Origins of Astrology &amp; Ancient Temples (Episodes 08 – 14 · {w2_ready}/7 Ready)</h2>
    <div class="ep-grid">
      {''.join(w2_cards)}
    </div>

    <h2>Week-One Launch Slate (Warm CTA Refreshed): Instruments of the Sky (Episodes 01 – 07 · {w1_ready}/7 Ready)</h2>
    <div class="ep-grid">
      {''.join(w1_cards)}
    </div>

    <h2>22k Gold-Foil Tarot &amp; Archival Rose Cardstock Macro Glides (4 Clips)</h2>
    <div class="audio-grid" style="grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));">
      {''.join(tarot_cards)}
    </div>

    <h2>6-Variant Multi-Color / Multi-Sign Archival Magic Square Gallery (6 Cards)</h2>
    <div class="audio-grid" style="grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));">
      {''.join(msq_cards)}
    </div>

    <h2>Esoteric Sacred-Temple, Oracle, Tarot, World-Sky &amp; Yoga Lyria 3.5 Music Beds (15 Scores)</h2>
    <div class="audio-grid">
      {''.join(score_cards)}
    </div>
  </main>
</body>
</html>
"""


class RangeStudioHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(STUDIO_ROOT), **kwargs)

    def send_head(self):
        path = self.translate_path(self.path)
        if os.path.isdir(path):
            return super().send_head()
        if not os.path.exists(path):
            self.send_error(404, "File not found")
            return None

        range_header = self.headers.get("Range")
        ctype = self.guess_type(path)
        f = open(path, "rb")
        fs = os.fstat(f.fileno())
        file_len = fs.st_size

        if range_header:
            m = re.match(r"bytes=(\d+)-(\d*)", range_header)
            if m:
                start = int(m.group(1))
                end = int(m.group(2)) if m.group(2) else file_len - 1
                end = min(end, file_len - 1)
                if start >= file_len or start > end:
                    f.close()
                    self.send_error(416, "Requested Range Not Satisfiable")
                    return None
                length = end - start + 1
                self.send_response(206)
                self.send_header("Content-Type", ctype)
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Content-Range", f"bytes {start}-{end}/{file_len}")
                self.send_header("Content-Length", str(length))
                self.send_header("Last-Modified", self.date_time_string(fs.st_mtime))
                self.end_headers()
                f.seek(start)
                self._range_remaining = length
                return f

        self._range_remaining = None
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(file_len))
        self.send_header("Last-Modified", self.date_time_string(fs.st_mtime))
        self.end_headers()
        return f

    def copyfile(self, source, outputfile):
        rem = getattr(self, "_range_remaining", None)
        if rem is None:
            return super().copyfile(source, outputfile)
        bufsize = 64 * 1024
        while rem > 0:
            chunk = source.read(min(bufsize, rem))
            if not chunk:
                break
            outputfile.write(chunk)
            rem -= len(chunk)

    def do_GET(self):
        if self.path in ("/", "/index.html"):
            body = build_index_html().encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()


class ReusableTCPServer(socketserver.TCPServer):
    allow_reuse_address = True


if __name__ == "__main__":
    mimetypes.add_type("audio/mpeg", ".mp3")
    mimetypes.add_type("audio/wav", ".wav")
    mimetypes.add_type("video/mp4", ".mp4")
    with ReusableTCPServer(("127.0.0.1", PORT), RangeStudioHandler) as httpd:
        print(f"Serving Pathfindr Celestial Story Studio 7-Day Dashboard at http://127.0.0.1:{PORT}/", flush=True)
        httpd.serve_forever()
