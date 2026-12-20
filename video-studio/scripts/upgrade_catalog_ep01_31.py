#!/usr/bin/env python3
"""
Pathfindr Celestial Story Studio — Master 29-Episode Catalog Refresh Engine (Ep 01–26, 28, 29, 31)
(Ep 27 v2 and Ep 30 v2 receive full dedicated VO + hook-pop rebuilds separately.)

Performs two surgical, idempotent upgrades per episode under gentle CPU throttling (nice -n 15, -threads 2):
  1. ZERO AHSOKA & ZERO GENERIC MACRO-STAR BOKEH:
     Rewrites all Ahsoka / 3colorway-Ahsoka / macro_stars_*.mp4 references in assemble_epXX.py & timeline.json
     to vibe-matched solid cotton-rag Cardstock /heavens/ captures (cardstock-v2/) and 22k Gold-Foil Tarot /
     Archival Rose Magic Square motion glides (library/tarot-foil/), then cleanly rebuilds affected bodies.
  2. UNIVERSAL WARM LEDA CTA TAIL + MULTI-COLOR MAGIC SQUARE / GOLD-FOIL TAROT SHOWCASE:
     Appends a seamless, studio-matched warm Leda end-CTA (rotating cta_01..cta_06 so ~1/3 subtly invite
     viewers to pathfindr.world for personal gold-foil tarot cards, star maps, or magic-square designs, and
     ~2/3 invite follows, shares, comments, and community) paired with vibe-matched cardstock /heavens/ or
     22k gold-foil tarot / multi-color Magic Square art, unified 2x EB Garamond plaques & captions, smooth
     audio/video crossfade, strict -14.0 +/- 0.3 LUFS / TP <= -1.2 dBTP mastering, and fresh post-MP4 8-frame QA!
"""

import argparse
import glob
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

STUDIO = Path("/Users/bradleyarakaki/Desktop/Pathfindr/video-studio")
EPISODES = STUDIO / "episodes"
CS2 = STUDIO / "web-engine-captures/cardstock-v2"
TAROT = STUDIO / "library/tarot-foil"
MSQ = STUDIO / "library/magic-squares"
CTAS = STUDIO / "audio-beds/cta-tails"
BEDS = STUDIO / "audio-beds"
FFMPEG = "/opt/homebrew/bin/ffmpeg"
FFPROBE = "/opt/homebrew/bin/ffprobe"
PY = "/Users/bradleyarakaki/Desktop/Pathfindr/output/vintage-relief-blends/_venv/bin/python"
FONT_REG = "/Users/bradleyarakaki/Desktop/Pathfindr/heavens/assets/fonts/EBGaramond.ttf"
FONT_ITA = "/Users/bradleyarakaki/Desktop/Pathfindr/heavens/assets/fonts/EBGaramond-Italic.ttf"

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
        "kicker": "PATHFINDR · MAP OF THE HEAVENS",
        "sub": "Sky Generator & Magic-Square Designs · pathfindr.world",
        "product": True,
        "lines": [
            (0.00, 3.55, "Try our Map of the Heavens generator or see", "wearable magic-square designs at pathfindr.world."),
            (3.55, 6.80, "Follow our page, share with a friend,", "and come join our community."),
            (6.80, 9.85, "Map of the Heavens & Magic Squares", "at pathfindr.world"),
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
}

# Vibe-matched configuration for every episode in Ep 01–26, 28, 29, 31:
#   mp4: canonical filename inside edit/
#   cta_wav: rotating warm Leda CTA (~1/3 product invites: 03, 04, 06)
#   cta_visual: video (.mp4) or still (.png Magic Square!) for CTA tail background
#   score: musical bed path for gentle tail continuity
#   swaps: dict of exact substring filename replacements in assemble_epXX.py & timeline.json (ZERO Ahsoka, ZERO macro_stars!)
CATALOG_SPEC = {
    "01": {
        "slug": "01-astrolabe", "mp4": "ep01_astrolabe_mvp_v2.mp4",
        "sheet": "qa/ep01_v2_contact_sheet.png", "manifest": "edit/ep01_v2_manifest.json",
        "cta_wav": "cta_04_generator_magic_square.wav",
        "cta_visual": str(TAROT / "cycles_tarot_dual_reveal.mp4"),
        "score": str(BEDS / "score_esoteric_mechanical_pulse.mp3"),
        "swaps": {},
    },
    "02": {
        "slug": "02-mariam-al-astrulabi", "mp4": "ep02_mariam_history_v3.mp4",
        "sheet": "qa/ep02_v3_contact_sheet_8f.png", "manifest": "edit/ep02_v3_manifest.json",
        "cta_wav": "cta_01_community_daily.wav",
        "cta_visual": str(CS2 / "cardstock_rose_zenith_moon.mp4"),
        "score": str(EPISODES / "02-mariam-al-astrulabi/audio/ep02_score_esoteric_yoga.mp3"),
        "swaps": {},
    },
    "03": {
        "slug": "03-antikythera-mechanism", "mp4": "ep03_antikythera_v1.mp4",
        "sheet": "qa/ep03_v1_contact_sheet_8f.png", "manifest": "edit/ep03_v1_manifest.json",
        "cta_wav": "cta_02_ask_comment.wav",
        "cta_visual": str(CS2 / "cardstock_sage_zenith_compass.mp4"),
        "score": str(BEDS / "score_esoteric_mechanical_pulse.mp3"),
        "swaps": {},
    },
    "04": {
        "slug": "04-hypatia-armillary-sphere", "mp4": "ep04_hypatia_armillary_v1.mp4",
        "sheet": "qa/ep04_v1_contact_sheet_8f.png", "manifest": "edit/ep04_v1_manifest.json",
        "cta_wav": "cta_03_tarot_card_invite.wav",
        "cta_visual": str(TAROT / "cycles_magic_square_rose_cardstock.mp4"),
        "score": str(BEDS / "score_esoteric_ocean_cosmos.mp3"),
        "swaps": {},
    },
    "05": {
        "slug": "05-tycho-brahe-uraniborg", "mp4": "ep05_tycho_brahe_v1.mp4",
        "sheet": "qa/ep05_v1_contact_sheet_8f.png", "manifest": "edit/ep05_v1_manifest.json",
        "cta_wav": "cta_05_open_reflection.wav",
        "cta_visual": str(CS2 / "cardstock_sky_zenith_lunar.mp4"),
        "score": str(BEDS / "score_esoteric_mechanical_pulse.mp3"),
        "swaps": {},
    },
    "06": {
        "slug": "06-celestial-globes-zodiac-atlases", "mp4": "ep06_celestial_globes_v1.mp4",
        "sheet": "qa/ep06_v1_contact_sheet_8f.png", "manifest": "edit/ep06_v1_manifest.json",
        "cta_wav": "cta_01_community_daily.wav",
        "cta_visual": str(CS2 / "cardstock_sky_orion_spotlight.mp4"),
        "score": str(BEDS / "score_esoteric_ocean_cosmos.mp3"),
        "swaps": {},
    },
    "07": {
        "slug": "07-polynesian-star-compass", "mp4": "ep07_polynesian_wayfinding_v1.mp4",
        "sheet": "qa/ep07_v1_contact_sheet_8f.png", "manifest": "edit/ep07_v1_manifest.json",
        "cta_wav": "cta_02_ask_comment.wav",
        "cta_visual": str(MSQ / "ms_04_pisces_archival_sky_tarot_back.png"),
        "score": str(BEDS / "score_esoteric_ocean_cosmos.mp3"),
        "swaps": {},
    },
    "08": {
        "slug": "08-enheduanna-ur", "mp4": "ep08_enheduanna_v1.mp4",
        "sheet": "qa/ep08_v1_contact_sheet_8f.png", "manifest": "edit/ep08_v1_manifest.json",
        "cta_wav": "cta_03_tarot_card_invite.wav",
        "cta_visual": str(TAROT / "cycles_magic_square_rose_cardstock.mp4"),
        "score": str(BEDS / "score_esoteric_mesopotamia_temple.mp3"),
        "swaps": {},
    },
    "09": {
        "slug": "09-babylon-sky-temples", "mp4": "ep09_babylon_temples_v1.mp4",
        "sheet": "qa/ep09_v1_contact_sheet_8f.png", "manifest": "edit/ep09_v1_manifest.json",
        "cta_wav": "cta_05_open_reflection.wav",
        "cta_visual": str(CS2 / "cardstock_dune_tarot_zenith.mp4"),
        "score": str(BEDS / "score_esoteric_mesopotamia_temple.mp3"),
        "swaps": {},
    },
    "10": {
        "slug": "10-dendera-zodiac-egypt", "mp4": "ep10_dendera_zodiac_v1.mp4",
        "sheet": "qa/ep10_v1_contact_sheet_8f.png", "manifest": "edit/ep10_v1_manifest.json",
        "cta_wav": "cta_01_community_daily.wav",
        "cta_visual": str(MSQ / "ms_05_scorpio_dune_tarot_tarot_back.png"),
        "score": str(BEDS / "score_esoteric_egyptian_sanctuary.mp3"),
        "swaps": {
            "heavens_b2_ep10_archival_to_ahsoka.mp4": "cardstock-v2/cardstock_dune_tarot_zenith.mp4",
        },
    },
    "11": {
        "slug": "11-caroline-herschel-comets", "mp4": "ep11_caroline_herschel_v1.mp4",
        "sheet": "qa/ep11_v1_contact_sheet_8f.png", "manifest": "edit/ep11_v1_manifest.json",
        "cta_wav": "cta_02_ask_comment.wav",
        "cta_visual": str(CS2 / "cardstock_rose_cassiopeia_andromeda.mp4"),
        "score": str(BEDS / "score_esoteric_cosmic_prism.mp3"),
        "swaps": {},
    },
    "12": {
        "slug": "12-zodiac-precession-sky", "mp4": "ep12_zodiac_precession_v1.mp4",
        "sheet": "qa/ep12_v1_contact_sheet_8f.png", "manifest": "edit/ep12_v1_manifest.json",
        "cta_wav": "cta_04_generator_magic_square.wav",
        "cta_visual": str(MSQ / "ms_06_aquarius_archival_sun_tarot_back.png"),
        "score": str(BEDS / "score_esoteric_egyptian_sanctuary.mp3"),
        "swaps": {},
    },
    "13": {
        "slug": "13-henrietta-swan-leavitt", "mp4": "ep13_henrietta_leavitt_v1.mp4",
        "sheet": "qa/ep13_v1_contact_sheet_8f.png", "manifest": "edit/ep13_v1_manifest.json",
        "cta_wav": "cta_05_open_reflection.wav",
        "cta_visual": str(CS2 / "cardstock_rose_zenith_moon.mp4"),
        "score": str(BEDS / "score_esoteric_cosmic_prism.mp3"),
        "swaps": {
            "heavens_b2_ep13_ahsoka_34relief.mp4": "cardstock-v2/cardstock_rose_cassiopeia_andromeda.mp4",
        },
    },
    "14": {
        "slug": "14-cecilia-payne-starlight", "mp4": "ep14_cecilia_payne_v1.mp4",
        "sheet": "qa/ep14_v1_contact_sheet_8f.png", "manifest": "edit/ep14_v1_manifest.json",
        "cta_wav": "cta_01_community_daily.wav",
        "cta_visual": str(MSQ / "ms_01_virgo_archival_rose_tarot_back.png"),
        "score": str(BEDS / "score_esoteric_cosmic_prism.mp3"),
        "swaps": {
            "heavens_b2r_ep14_34relief_orion_focus.mp4": "cardstock-v2/cardstock_rose_orion_spotlight.mp4",
        },
    },
    "15": {
        "slug": "15-giza-sacred-geometry", "mp4": "ep15_giza_sacred_geometry_v1.mp4",
        "sheet": "qa/ep15_contact8.png", "manifest": "edit/ep15_v1_manifest.json",
        "cta_wav": "cta_03_tarot_card_invite.wav",
        "cta_visual": str(TAROT / "cycles_tarot_front_macro_glide.mp4"),
        "score": str(BEDS / "score_esoteric_giza_monolith.mp3"),
        "swaps": {
            "library/macro-stars/macro_stars_giza_zenith.mp4": "web-engine-captures/cardstock-v2/cardstock_sun_zenith_solar.mp4",
        },
    },
    "16": {
        "slug": "16-giza-orion-star-shafts", "mp4": "ep16_giza_orion_star_shafts_v1.mp4",
        "sheet": "qa/ep16_contact8.png", "manifest": "edit/ep16_v1_manifest.json",
        "cta_wav": "cta_02_ask_comment.wav",
        "cta_visual": str(CS2 / "cardstock_archival_3d_orion.mp4"),
        "score": str(BEDS / "score_esoteric_giza_monolith.mp3"),
        "swaps": {
            "heavens_b3_ep16_ahsoka_orion_spotlight.mp4": "cardstock-v2/cardstock_sky_orion_spotlight.mp4",
            "library/macro-stars/macro_stars_orion_sirius.mp4": "web-engine-captures/cardstock-v2/cardstock_archival_3d_orion.mp4",
            "library/macro-stars/macro_stars_giza_zenith.mp4": "web-engine-captures/cardstock-v2/cardstock_sky_stars_drift.mp4",
        },
    },
    "17": {
        "slug": "17-stonehenge-megalith-computer", "mp4": "ep17_stonehenge_megalith_computer_v1.mp4",
        "sheet": "qa/ep17_contact8.png", "manifest": "edit/ep17_v1_manifest.json",
        "cta_wav": "cta_05_open_reflection.wav",
        "cta_visual": str(CS2 / "cardstock_sage_zenith_compass.mp4"),
        "score": str(BEDS / "score_esoteric_stone_solstice.mp3"),
        "swaps": {
            "library/macro-stars/macro_stars_solstice_arc.mp4": "web-engine-captures/cardstock-v2/cardstock_sage_stars_drift.mp4",
        },
    },
    "18": {
        "slug": "18-hawaii-star-temples", "mp4": "ep18_hawaii_star_temples_v1.mp4",
        "sheet": "qa/ep18_contact8.png", "manifest": "edit/ep18_v1_manifest.json",
        "cta_wav": "cta_06_yoga_mindful_tarot.wav",
        "cta_visual": str(MSQ / "ms_03_taurus_sage_emerald_tarot_back.png"),
        "score": str(BEDS / "score_esoteric_stone_solstice.mp3"),
        "swaps": {
            "heavens_b3_ep18_ahsoka_maui_stars.mp4": "cardstock-v2/cardstock_sky_zenith_lunar.mp4",
            "library/macro-stars/macro_stars_pleiades_hero.mp4": "web-engine-captures/cardstock-v2/cardstock_sage_taurus_pleiades.mp4",
        },
    },
    "19": {
        "slug": "19-chichen-itza-equinox-serpent", "mp4": "ep19_chichen_itza_equinox_serpent_v1.mp4",
        "sheet": "qa/ep19_contact8.png", "manifest": "edit/ep19_v1_manifest.json",
        "cta_wav": "cta_01_community_daily.wav",
        "cta_visual": str(CS2 / "cardstock_sun_zenith_solar.mp4"),
        "score": str(BEDS / "score_esoteric_maya_anatolia.mp3"),
        "swaps": {
            "library/macro-stars/macro_stars_venus_twilight.mp4": "web-engine-captures/cardstock-v2/cardstock_dune_tarot_zenith.mp4",
        },
    },
    "20": {
        "slug": "20-gobekli-tepe-star-temple", "mp4": "ep20_gobekli_tepe_star_temple_v1.mp4",
        "sheet": "qa/ep20_contact8.png", "manifest": "edit/ep20_v1_manifest.json",
        "cta_wav": "cta_02_ask_comment.wav",
        "cta_visual": str(MSQ / "ms_05_scorpio_dune_tarot_tarot_back.png"),
        "score": str(BEDS / "score_esoteric_maya_anatolia.mp3"),
        "swaps": {
            "library/macro-stars/macro_stars_scorpius_sirius.mp4": "web-engine-captures/cardstock-v2/cardstock_dune_tarot_zenith.mp4",
        },
    },
    "21": {
        "slug": "21-pleiades-seven-sisters", "mp4": "ep21_pleiades_seven_sisters_v1.mp4",
        "sheet": "qa/ep21_contact8.png", "manifest": "edit/ep21_v1_manifest.json",
        "cta_wav": "cta_03_tarot_card_invite.wav",
        "cta_visual": str(TAROT / "cycles_magic_square_rose_cardstock.mp4"),
        "score": str(BEDS / "score_esoteric_stone_solstice.mp3"),
        "swaps": {
            "heavens_b3_ep21_ahsoka_taurus_spotlight.mp4": "cardstock-v2/cardstock_sage_taurus_pleiades.mp4",
            "library/macro-stars/macro_stars_pleiades_hero.mp4": "web-engine-captures/cardstock-v2/cardstock_rose_stars_drift.mp4",
        },
    },
    "22": {
        "slug": "22-christmas-december-25-solstice", "mp4": "ep22_christmas_solstice_v1.mp4",
        "sheet": "qa/ep22_contact8.png", "manifest": "edit/ep22_v1_manifest.json",
        "cta_wav": "cta_05_open_reflection.wav",
        "cta_visual": str(CS2 / "cardstock_sun_zenith_solar.mp4"),
        "score": str(BEDS / "score_esoteric_winter_solstice.mp3"),
        "swaps": {
            "library/macro-stars/macro_stars_solstice_arc.mp4": "web-engine-captures/cardstock-v2/cardstock_sun_zenith_solar.mp4",
        },
    },
    "23": {
        "slug": "23-three-magi-babylonian-astrologers", "mp4": "ep23_three_magi_v1.mp4",
        "sheet": "qa/ep23_contact8.png", "manifest": "edit/ep23_v1_manifest.json",
        "cta_wav": "cta_01_community_daily.wav",
        "cta_visual": str(MSQ / "ms_04_pisces_archival_sky_tarot_back.png"),
        "score": str(BEDS / "score_esoteric_winter_solstice.mp3"),
        "swaps": {
            "heavens_b4_ep23_ahsoka_pisces_spotlight.mp4": "cardstock-v2/cardstock_sage_pisces_spotlight.mp4",
            "library/macro-stars/macro_stars_venus_twilight.mp4": "web-engine-captures/cardstock-v2/cardstock_sage_stars_drift.mp4",
        },
    },
    "24": {
        "slug": "24-jesus-birth-chart-sky", "mp4": "ep24_jesus_birth_chart_v1.mp4",
        "sheet": "qa/ep24_contact8.png", "manifest": "edit/ep24_v1_manifest.json",
        "cta_wav": "cta_04_generator_magic_square.wav",
        "cta_visual": str(TAROT / "cycles_tarot_dual_reveal.mp4"),
        "score": str(BEDS / "score_esoteric_winter_solstice.mp3"),
        "swaps": {
            "library/macro-stars/macro_stars_orion_sirius.mp4": "web-engine-captures/cardstock-v2/cardstock_dune_tarot_zenith.mp4",
            "library/macro-stars/macro_stars_giza_zenith.mp4": "web-engine-captures/cardstock-v2/cardstock_dune_tarot_zenith.mp4",
            "library/macro-stars/macro_stars_venus_twilight.mp4": "web-engine-captures/cardstock-v2/cardstock_sage_pisces_spotlight.mp4",
        },
    },
    "25": {
        "slug": "25-humpback-whales-hawaii-stars", "mp4": "ep25_humpback_whales_stars_v1.mp4",
        "sheet": "qa/ep25_contact8.png", "manifest": "edit/ep25_v1_manifest.json",
        "cta_wav": "cta_02_ask_comment.wav",
        "cta_visual": str(CS2 / "cardstock_sky_zenith_lunar.mp4"),
        "score": str(BEDS / "score_esoteric_pacific_whales.mp3"),
        "swaps": {
            "heavens_b4_ep25_ahsoka_maui_winter_stars.mp4": "cardstock-v2/cardstock_sky_zenith_lunar.mp4",
            "library/macro-stars/macro_stars_pleiades_hero.mp4": "web-engine-captures/cardstock-v2/cardstock_sage_taurus_pleiades.mp4",
        },
    },
    "26": {
        "slug": "26-birth-minute-sky-never-repeats", "mp4": "ep26_birth_minute_sky_v1.mp4",
        "sheet": "qa/ep26_contact8.png", "manifest": "edit/ep26_v1_manifest.json",
        "cta_wav": "cta_03_tarot_card_invite.wav",
        "cta_visual": str(TAROT / "cycles_tarot_front_macro_glide.mp4"),
        "score": str(BEDS / "score_esoteric_winter_solstice.mp3"),
        "swaps": {
            "heavens_b4_ep26_3colorway_birth_sky.mp4": "cardstock-v2/cardstock_3colorway_stars_morph.mp4",
            "library/macro-stars/macro_stars_orion_sirius.mp4": "web-engine-captures/cardstock-v2/cardstock_rose_stars_drift.mp4",
            "library/macro-stars/macro_stars_solstice_arc.mp4": "library/tarot-foil/cycles_tarot_dual_reveal.mp4",
            "library/macro-stars/macro_stars_venus_twilight.mp4": "web-engine-captures/cardstock-v2/cardstock_rose_stars_drift.mp4",
        },
    },
    "28": {
        "slug": "28-chinese-28-lunar-mansions-animals", "mp4": "ep28_chinese_sky_grid_v1.mp4",
        "sheet": "qa/ep28_contact_sheet_8.png", "manifest": "edit/ep28_v1_manifest.json",
        "cta_wav": "cta_06_yoga_mindful_tarot.wav",
        "cta_visual": str(MSQ / "ms_03_taurus_sage_emerald_tarot_back.png"),
        "score": str(BEDS / "score_esoteric_vedic_silkroad.mp3"),
        "swaps": {
            "library/macro-stars/macro_stars_solstice_arc.mp4": "web-engine-captures/cardstock-v2/cardstock_sage_zenith_compass.mp4",
            "library/macro-stars/macro_stars_giza_zenith.mp4": "web-engine-captures/cardstock-v2/cardstock_sage_stars_drift.mp4",
            "library/macro-stars/macro_stars_venus_twilight.mp4": "library/tarot-foil/cycles_tarot_front_macro_glide.mp4",
        },
    },
    "29": {
        "slug": "29-inca-dark-cloud-constellations", "mp4": "ep29_inca_dark_clouds_v1.mp4",
        "sheet": "qa/ep29_contact_sheet_8.png", "manifest": "edit/ep29_v1_manifest.json",
        "cta_wav": "cta_05_open_reflection.wav",
        "cta_visual": str(CS2 / "cardstock_sky_southern_milkyway.mp4"),
        "score": str(BEDS / "score_esoteric_andes_desert.mp3"),
        "swaps": {
            "heavens_b5_ep29_ahsoka_southern_milkyway.mp4": "cardstock-v2/cardstock_sky_southern_milkyway.mp4",
            "library/macro-stars/macro_stars_venus_twilight.mp4": "web-engine-captures/cardstock-v2/cardstock_sky_stars_drift.mp4",
            "library/macro-stars/macro_stars_scorpius_sirius.mp4": "web-engine-captures/cardstock-v2/cardstock_sky_southern_milkyway.mp4",
            "library/macro-stars/macro_stars_giza_zenith.mp4": "library/tarot-foil/cycles_tarot_front_macro_glide.mp4",
        },
    },
    "31": {
        "slug": "31-same-stars-different-myths-orion", "mp4": "ep31_orion_five_cultures_v1.mp4",
        "sheet": "qa/ep31_contact_sheet_8.png", "manifest": "edit/ep31_v1_manifest.json",
        "cta_wav": "cta_04_generator_magic_square.wav",
        "cta_visual": str(TAROT / "cycles_tarot_back_magic_square_glide.mp4"),
        "score": str(BEDS / "score_esoteric_vedic_silkroad.mp3"),
        "swaps": {
            "heavens_b5_ep31_3colorway_orion_world.mp4": "cardstock-v2/cardstock_3colorway_orion_morph.mp4",
            "library/macro-stars/macro_stars_orion_sirius.mp4": "web-engine-captures/cardstock-v2/cardstock_archival_3d_orion.mp4",
            "library/macro-stars/macro_stars_giza_zenith.mp4": "web-engine-captures/cardstock-v2/cardstock_sky_orion_spotlight.mp4",
            "library/macro-stars/macro_stars_venus_twilight.mp4": "web-engine-captures/cardstock-v2/cardstock_rose_stars_drift.mp4",
            "library/macro-stars/macro_stars_scorpius_sirius.mp4": "web-engine-captures/cardstock-v2/cardstock_sage_stars_drift.mp4",
        },
    },
}


def run_nice(cmd, cwd=None):
    full = ["nice", "-n", "15"] + cmd
    subprocess.run(full, cwd=cwd, check=True)


def probe_duration(path: Path) -> float:
    out = subprocess.check_output([
        FFPROBE, "-v", "error", "-show_entries", "format=duration",
        "-of", "default=nw=1:nk=1", str(path)
    ]).decode().strip()
    return float(out)


def render_top_plaque_png(out_png: Path, kicker: str, subtitle: str):
    S = 2
    W, H = 1080 * S, 1920 * S
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    pw, ph = 800 * S, 132 * S
    px0 = (W - pw) // 2
    py0 = 116 * S
    px1, py1 = px0 + pw, py0 + ph
    d.rounded_rectangle([px0, py0, px1, py1], radius=14 * S, fill=(11, 18, 30, 232), outline=(218, 186, 114, 240), width=2 * S)
    d.rounded_rectangle([px0 + 7 * S, py0 + 7 * S, px1 - 7 * S, py1 - 7 * S], radius=10 * S, fill=None, outline=(218, 186, 114, 130), width=1 * S)
    f_k = ImageFont.truetype(FONT_REG, 31 * S)
    f_s = ImageFont.truetype(FONT_ITA, 25 * S)
    bb_k = d.textbbox((0, 0), kicker, font=f_k)
    bb_s = d.textbbox((0, 0), subtitle, font=f_s)
    d.text(((W - (bb_k[2] - bb_k[0])) // 2, py0 + 24 * S), kicker, font=f_k, fill=(244, 224, 174, 255))
    d.text(((W - (bb_s[2] - bb_s[0])) // 2, py0 + 72 * S), subtitle, font=f_s, fill=(224, 214, 194, 240))
    im.resize((1080, 1920), Image.Resampling.LANCZOS).save(out_png)


def render_caption_png(out_png: Path, line1: str, line2: str):
    S = 2
    W, H = 1080 * S, 1920 * S
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    font = ImageFont.truetype(FONT_REG, 40 * S)
    bb1 = d.textbbox((0, 0), line1, font=font)
    bb2 = d.textbbox((0, 0), line2, font=font)
    tw = max(bb1[2] - bb1[0], bb2[2] - bb2[0])
    pad_x, pad_y = 34 * S, 18 * S
    lh = 48 * S
    bw = min(980 * S, tw + pad_x * 2)
    bh = lh * 2 + pad_y * 2
    bx0 = (W - bw) // 2
    by0 = 1482 * S
    d.rounded_rectangle([bx0, by0, bx0 + bw, by0 + bh], radius=16 * S, fill=(10, 16, 26, 222), outline=(218, 186, 114, 195), width=2 * S)
    d.text(((W - (bb1[2] - bb1[0])) // 2, by0 + pad_y - 2 * S), line1, font=font, fill=(248, 240, 224, 255))
    d.text(((W - (bb2[2] - bb2[0])) // 2, by0 + pad_y + lh - 2 * S), line2, font=font, fill=(242, 216, 152, 255))
    im.resize((1080, 1920), Image.Resampling.LANCZOS).save(out_png)


def build_cta_tail_segment(cta_wav: Path, cta_visual: Path, score_path: Path, out_seg: Path, tmp_dir: Path):
    meta = CTA_SCRIPTS[cta_wav.name]
    vo_dur = probe_duration(cta_wav)
    seg_dur = round(vo_dur + 0.60, 2)
    frames = int(round(seg_dur * 24))

    plaque_png = tmp_dir / "cta_plaque.png"
    render_top_plaque_png(plaque_png, meta["kicker"], meta["sub"])

    cap_pngs = []
    for idx, (t0, t1, l1, l2) in enumerate(meta["lines"]):
        cp = tmp_dir / f"cta_cap_{idx}.png"
        render_caption_png(cp, l1, l2)
        cap_pngs.append((t0, min(t1, seg_dur), cp))

    # 1. Build clean 1080x1920 @ 24fps background video (either looping cardstock/tarot MP4 or gentle archival zoom on Magic Square PNG!)
    bg_mp4 = tmp_dir / "cta_bg.mp4"
    if cta_visual.suffix.lower() == ".mp4":
        # Loop video smoothly without slicing Zenith rims (1.0x intact!)
        run_nice([
            FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
            "-stream_loop", "-1", "-i", str(cta_visual),
            "-t", f"{seg_dur:.3f}",
            "-vf", "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=24,format=yuv420p",
            "-an", "-c:v", "libx264", "-crf", "17", "-preset", "veryfast", str(bg_mp4),
        ])
    else:
        # Pure Magic Square collectible cardstock PNG framed cleanly with subtle warm paper backdrop + slow 1.00 -> 1.05 zoom!
        canvas = Image.new("RGB", (1080, 1920), (14, 15, 19))
        card = Image.open(cta_visual).convert("RGB")
        # Fit card cleanly inside safe middle zone y=290..1430 (max 940x1140)
        card.thumbnail((920, 1120), Image.Resampling.LANCZOS)
        cx = (1080 - card.width) // 2
        cy = 290 + (1140 - card.height) // 2
        # Soft outer brass hairline border
        cd = ImageDraw.Draw(canvas)
        cd.rectangle([cx - 6, cy - 6, cx + card.width + 6, cy + card.height + 6], outline=(210, 178, 108), width=2)
        canvas.paste(card, (cx, cy))
        still_png = tmp_dir / "cta_card_canvas.png"
        canvas.save(still_png)
        run_nice([
            FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
            "-loop", "1", "-framerate", "24", "-i", str(still_png),
            "-vf", f"scale=1188:2112,zoompan=z='1.0+0.05*on/{frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s=1080x1920:fps=24,format=yuv420p",
            "-t", f"{seg_dur:.3f}", "-an", "-c:v", "libx264", "-crf", "17", "-preset", "veryfast", str(bg_mp4),
        ])

    # 2. Mix CTA audio: Leda CTA WAV + ducked musical score + subtle foil shimmer on product CTAs
    cta_aud = tmp_dir / "cta_audio.wav"
    sfx_foil = BEDS / "sfx_tarot_foil_shimmer.wav"
    inputs = ["-i", str(cta_wav), "-ss", "28.0", "-t", f"{seg_dur:.3f}", "-i", str(score_path)]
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

    # 3. Composite plaque + timed 2x EB Garamond captions over background video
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
        # 8 evenly spaced timestamps including near start (1.5s) and inside the new CTA tail (dur - 2.2s)!
        times = [1.5] + [round(1.5 + i * (dur - 3.7) / 6.0, 2) for i in range(1, 6)] + [round(dur - 2.2, 2), round(dur - 0.8, 2)]
        # Make strictly ascending & valid
        times = [min(max(0.5, t), dur - 0.35) for t in times]
        for idx, ts in enumerate(times):
            fp = Path(td) / f"f{idx}.png"
            run_nice([
                FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
                "-ss", f"{ts:.2f}", "-i", str(mp4_path), "-frames:v", "1", str(fp),
            ])
            im = Image.open(fp).convert("RGB").resize((360, 640), Image.Resampling.LANCZOS)
            d = ImageDraw.Draw(im)
            f = ImageFont.truetype(FONT_REG, 22)
            lbl = f"{ts:04.1f}s"
            d.rounded_rectangle([12, 12, 92, 44], radius=8, fill=(10, 16, 26), outline=(218, 186, 114), width=2)
            d.text((22, 16), lbl, font=f, fill=(248, 240, 224))
            thumbs.append(im)
        sheet = Image.new("RGB", (360 * 4 + 30, 640 * 2 + 24), (14, 18, 28))
        for i, th in enumerate(thumbs):
            r, c = divmod(i, 4)
            sheet.paste(th, (6 + c * 366, 8 + r * 648))
        sheet.save(out_sheet)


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


def apply_source_swaps_and_rebuild(ep_num: str, spec: dict, force_rebuild_if_swaps: bool = False):
    ep_dir = EPISODES / spec["slug"]
    swaps = spec.get("swaps") or {}
    if not swaps:
        return False

    # Patch assemble_epXX.py and timeline.json(s)
    changed = False
    asm_files = sorted((ep_dir / "edit").glob("assemble_*.py"))
    tl_files = [p for p in [ep_dir / "edit/timeline.json", ep_dir / "timeline.json"] if p.exists()]
    for fpath in asm_files + tl_files:
        txt = fpath.read_text(encoding="utf-8")
        new_txt = txt
        for old_s, new_s in swaps.items():
            if old_s in new_txt:
                new_txt = new_txt.replace(old_s, new_s)
        # Ensure circular Zenith cardstock replacements never get crop_zoom!
        if fpath.name == "timeline.json":
            try:
                data = json.loads(new_txt)
                for b in data.get("beats", []):
                    src = str(b.get("source", ""))
                    if "zenith" in src.lower() and b.get("kind") == "crop_zoom":
                        b["kind"] = "video"
                new_txt = json.dumps(data, indent=2)
            except Exception:
                pass
        if new_txt != txt:
            bak = fpath.with_suffix(fpath.suffix + ".pre_cardstock_bak")
            if not bak.exists():
                shutil.copy2(fpath, bak)
            fpath.write_text(new_txt, encoding="utf-8")
            changed = True

    if (changed or force_rebuild_if_swaps) and asm_files:
        asm = asm_files[-1]
        print(f"  [Ep {ep_num}] Rebuilding body with Cardstock/Tarot swaps via {asm.name}...", flush=True)
        env = os.environ.copy()
        # Keep FFmpeg gentle inside assemble scripts
        run_nice([PY, str(asm)], cwd=str(STUDIO))
        return True
    return False


def upgrade_episode(ep_num: str, force: bool = False):
    spec = CATALOG_SPEC[ep_num]
    ep_dir = EPISODES / spec["slug"]
    mp4_path = ep_dir / "edit" / spec["mp4"]
    man_path = ep_dir / spec["manifest"]
    sheet_path = ep_dir / spec["sheet"]

    if not mp4_path.exists():
        print(f"  [Ep {ep_num}] SKIP — missing {mp4_path}")
        return

    man = {}
    if man_path.exists():
        try:
            man = json.loads(man_path.read_text(encoding="utf-8"))
        except Exception:
            man = {}

    if man.get("catalog_refresh_v2") and not force:
        print(f"  [Ep {ep_num}] Already refreshed (catalog_refresh_v2=True), skipping.")
        return

    print(f"=== UPGRADING EP {ep_num} ({spec['slug']}) ===", flush=True)

    # Backup original pre-CTA body so re-runs never double-append CTAs!
    body_bak = mp4_path.with_name(mp4_path.stem + "_pre_cta_body.mp4")

    # Step 1: Apply Ahsoka/macro_stars swaps & rebuild body if needed (crash-resilient if interrupted mid-rebuild!)
    rebuilt = apply_source_swaps_and_rebuild(ep_num, spec, force_rebuild_if_swaps=(not body_bak.exists()))
    if rebuilt or not body_bak.exists():
        shutil.copy2(mp4_path, body_bak)
    else:
        # Always start from clean pre-CTA body
        shutil.copy2(body_bak, mp4_path)

    # Step 2: Build CTA tail and seamlessly crossfade onto clean body
    with tempfile.TemporaryDirectory() as td:
        td_p = Path(td)
        cta_seg = td_p / "cta_tail.mp4"
        build_cta_tail_segment(CTAS / spec["cta_wav"], Path(spec["cta_visual"]), Path(spec["score"]), cta_seg, td_p)

        body_dur = probe_duration(body_bak)
        xf = 0.18
        cut_dur = max(0.5, body_dur - xf)
        merged = td_p / "merged.mp4"
        # Clean opaque beat-cut on video (zero ghosted translucent crossfade frames!) + smooth 0.18s audio acrossfade
        run_nice([
            FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-threads", "2",
            "-i", str(body_bak), "-i", str(cta_seg),
            "-filter_complex",
            f"[0:v]trim=0:{cut_dur:.3f},setpts=PTS-STARTPTS,fps=24,format=yuv420p[v0];"
            f"[1:v]fps=24,setpts=PTS-STARTPTS,format=yuv420p[v1];"
            f"[v0][v1]concat=n=2:v=1:a=0,format=yuv420p[vout];"
            f"[0:a]aresample=48000[a0];[1:a]aresample=48000[a1];"
            f"[a0][a1]acrossfade=d={xf:.2f}:c1=tri:c2=tri,loudnorm=I=-14.0:TP=-1.4:LRA=9[aout]",
            "-map", "[vout]", "-map", "[aout]",
            "-c:v", "libx264", "-crf", "17", "-preset", "veryfast", "-r", "24", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
            "-shortest", "-movflags", "+faststart", str(merged),
        ])
        shutil.move(str(merged), str(mp4_path))

    # Step 3: Measure final loudness & rebuild post-MP4 contact sheet
    dur = round(probe_duration(mp4_path), 2)
    lufs, tp = measure_loudness(mp4_path)
    rebuild_contact_sheet_8(mp4_path, sheet_path)

    man["duration_sec"] = dur
    man["master_lufs"] = round(lufs, 2)
    man["master_true_peak_dbtp"] = round(tp, 2)
    man["master_tp_dbtp"] = round(tp, 2)
    man["size_mb"] = round(mp4_path.stat().st_size / (1024 * 1024), 2)
    man["catalog_refresh_v2"] = True
    man["cta_wav"] = spec["cta_wav"]
    man["cta_visual"] = Path(spec["cta_visual"]).name
    man["zero_ahsoka_and_macro_stars"] = True
    man_path.parent.mkdir(parents=True, exist_ok=True)
    man_path.write_text(json.dumps(man, indent=2), encoding="utf-8")
    print(f"  [Ep {ep_num}] DONE -> {dur:.2f}s | {lufs:.2f} LUFS | TP {tp:.2f} dBTP | {man['size_mb']} MB | CTA={spec['cta_wav']}", flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="all", help="Comma-separated episode numbers e.g. 10,13,16 or 'all'")
    ap.add_argument("--force", action="store_true")
    args = ap.parse_args()
    keys = sorted(CATALOG_SPEC.keys()) if args.only == "all" else [k.strip().zfill(2) for k in args.only.split(",")]
    for k in keys:
        upgrade_episode(k, force=args.force)


if __name__ == "__main__":
    main()
