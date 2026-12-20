#!/usr/bin/env python3
"""
Pathfindr Relief Vault — Curated Massive USGS Public-Domain Catalog Builder

Builds a visually verified, locally thumbnailed catalog of 100+ iconic vintage
USGS Geologic Plates (Folios, Professional Papers, Bulletins) and Historical
Topographic GeoTIFFs covering:
  1. National & State Parks
  2. Ski & Mountain Resorts
  3. Beach, Island, Lake & Desert Resorts

Outputs:
  output/map-vault/catalog.json
  output/map-vault/thumbs/<id>.jpg
"""

from __future__ import annotations

import json
import os
import re
import sys
import time
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import pymupdf
import rasterio
import requests
from PIL import Image

Image.MAX_IMAGE_PIXELS = None

ROOT = Path("/Users/bradleyarakaki/Desktop/Pathfindr")
VAULT_DIR = ROOT / "output" / "map-vault"
THUMBS_DIR = VAULT_DIR / "thumbs"
PDF_CACHE_DIR = VAULT_DIR / "_pdf_cache"
BLENDS_DIR = ROOT / "output" / "vintage-relief-blends"

THUMBS_DIR.mkdir(parents=True, exist_ok=True)
PDF_CACHE_DIR.mkdir(parents=True, exist_ok=True)

# Existing Drive links for already-built .blend files
BUILT_DRIVE_LINKS: dict[str, str] = {
    "anthracite_crested_butte_1894_geology": "https://drive.google.com/file/d/1SHSDtd4I0wn54bK4OdVPG11eh-mWRQ-w/view",
    "central_black_hills_1925_geology": "https://drive.google.com/file/d/1JnB8qFxLTOkDp1EiH-O5EQsGTrbSsaO_/view",
    "deadwood_lead_1925_geology": "https://drive.google.com/file/d/15wSJlOY8bQFrl7wW4dAn0rz9VeBzIIeJ/view",
    "glacier_1959_geology": "https://drive.google.com/file/d/1CVrMx4H_1hPhO0fHYghWr9JYoNnllqC4/view",
    "grand_canyon_1903_bright_angel": "https://drive.google.com/file/d/1GK4qSwC7Z0XBGqm_VYnXhux8bIYcPHfN/view",
    "hawaii_1945": "https://drive.google.com/file/d/180NfR1c5lbrY59oRPQIigdZY7JOJEWcE/view",
    "hawaii_1971_imw_bathy": "https://drive.google.com/file/d/1Ib2kNaBJA9HzH7O8he4qcC8nwQaB0arv/view",
    "kauai_1910s": "https://drive.google.com/file/d/1b2EZhogONNXN320xn064fZ-LS_MBzg6d/view",
    "kauai_1960": "https://drive.google.com/file/d/1iM94zd8ejsB-A1XXQPmbFWT1oqUdvplU/view",
    "little_belt_showdown_1899_geology": "https://drive.google.com/file/d/1KzxALPQTxAYUyfA8qvgvtiFxuqN640HF/view",
    "maui_1942": "https://drive.google.com/file/d/11ljrTpR5Q7RlMdh0PrWvRsz8a-IBbwtM/view",
    "maui_nui_1974_topo": "https://drive.google.com/file/d/1uT3qTxVf7azHkbwy8I7mEIF4GNsnbo07/view",
    "molokai_1897": "https://drive.google.com/file/d/1iRJJ4SAj3IyJz4gNZXFfkK-KrfYzRchJ/view",
    "molokai_1947": "https://drive.google.com/file/d/1NDWUsfV2SD7NekPWAPSyQMPLyb79pGZj/view",
    "mt_rainier_1924_topo": "https://drive.google.com/file/d/1ebPKvxpyS1ybhCIgC9bBHfoHIMPzFyPW/view",
    "northern_black_hills_1909_geology": "https://drive.google.com/file/d/1oCUX22rEFWBu5ZLOwbQgzGvWlyAEL74n/view",
    "oahu_1938": "https://drive.google.com/file/d/1O9UEi-aZ6YPcQBH2TtMfPF1lzi75vtVT/view",
    "philipsburg_discovery_1915_geology": "https://drive.google.com/file/d/1Yv0mRlsQC-hKGYHbNoxcpal1Rb1cwU-O/view",
    "san_juan_wolf_creek_1956_geology": "https://drive.google.com/file/d/1pOWHnNhSxVjRmlDi2sjVaEFv4MJf0cHH/view",
    "silverton_1905_geology": "https://drive.google.com/file/d/1MsEqSrNG_ipmaQFjA7LxpdInij3gzKvW/view",
    "truckee_sugar_bowl_1897_geology": "https://drive.google.com/file/d/1l-XdPlN4eou2x9-gzWIaEdSGhlXG8yuF/view",
    "yellowstone_1896_canyon": "https://drive.google.com/file/d/1ElXPH5696GCWSNtFRzj0Pu0jSGFJUfZD/view",
}

# ---------------------------------------------------------------------------
# 1. CURATED USGS GEOLOGIC PLATES (Folios, Professional Papers, Bulletins)
# ---------------------------------------------------------------------------
# Fields: id, pub_id (or direct_pdf), plate_hint, title, location, state,
#         group (parks|ski|resort), subtag, year, vibe, built_id (optional)
GEOLOGIC_PLATES: list[dict[str, Any]] = [
    # --- NATIONAL & STATE PARKS (GEOLOGIC) ---
    {
        "id": "lasal_1958_geology",
        "direct_pdf": "https://pubs.usgs.gov/pp/0294i/plate-1.pdf",
        "title": "La Sal Mountains, Utah — Igneous & Structural Geology",
        "location": "Moab / La Sal Mountains / Castle Valley",
        "state": "UT",
        "group": "parks",
        "subtag": "Moab & Red Rock Country",
        "year": 1958,
        "series": "USGS PP 294-I Plate 39 (C.B. Hunt)",
        "vibe": "Tangerine-vermilion volcanic peaks (12,721 ft Mt. Peale) erupting out of electric turquoise canyons. Zero creases, 12+ crisp swatches.",
        "featured": True,
    },
    {
        "id": "moab_needles_1966_geology",
        "direct_pdf": "https://pubs.usgs.gov/pp/0516c/plate-1.pdf",
        "title": "Moab – Needles – Canyonlands – Arches Generalized Geology",
        "location": "Moab / Arches NP / Canyonlands NP",
        "state": "UT",
        "group": "parks",
        "subtag": "National Park",
        "year": 1966,
        "series": "USGS PP 516-C Plate 1",
        "vibe": "Electric cobalt blue + royal plum + canary yellow + emerald green. Moab, Arches, Dead Horse Point, Upheaval Dome & Needles on one clean neatline.",
        "featured": True,
    },
    {
        "id": "canyonlands_1940_geology",
        "direct_pdf": "https://pubs.usgs.gov/bul/0908/plate-1.pdf",
        "title": "Canyonlands: Green & Colorado Rivers Geologic Map",
        "location": "Canyonlands NP / Island in the Sky / Dead Horse Point",
        "state": "UT",
        "group": "parks",
        "subtag": "National Park",
        "year": 1940,
        "series": "USGS Bulletin 908 Plate 1 (E.T. McKnight)",
        "vibe": "Ultra-res archival seafoam/turquoise lithograph of Island in the Sky, Bowknot Bend, Upheaval Dome, and the Confluence.",
    },
    {
        "id": "moab_district_1933_geology",
        "direct_pdf": "https://pubs.usgs.gov/bul/0841/plate-1.pdf",
        "title": "Moab District, Spanish Valley & Shafer Dome Geology",
        "location": "Moab / Castle Valley / Dead Horse Point",
        "state": "UT",
        "group": "parks",
        "subtag": "Moab & Red Rock Country",
        "year": 1933,
        "series": "USGS Bulletin 841 Plate 1 (A.A. Baker)",
        "vibe": "Classic 1933 celadon/butter-yellow lithograph of Moab Valley, crimson Round Mountain dot, Colorado meanders, and 3 vertical cross-sections.",
    },
    {
        "id": "arches_salt_valley_1935_geology",
        "direct_pdf": "https://pubs.usgs.gov/bul/0863/plate-1.pdf",
        "title": "Arches / Salt Valley Anticline & Fisher Towers Geology",
        "location": "Arches NP / Fisher Towers / Dewey Bridge",
        "state": "UT",
        "group": "parks",
        "subtag": "National Park",
        "year": 1935,
        "series": "USGS Bulletin 863 Plate 1 (C.H. Dane)",
        "vibe": "Wide archival landscape spanning Arches (Salt Valley), Richardson Amphitheater, Fisher Towers, and rose-pink Colorado canyons.",
    },
    {
        "id": "henry_mtns_1953_geology",
        "direct_pdf": "https://pubs.usgs.gov/pp/0228/plate-01.pdf",
        "title": "Henry Mountains, Cataract Canyon & Waterpocket Fold Geology",
        "location": "Capitol Reef NP / Canyonlands / Henry Mountains",
        "state": "UT",
        "group": "parks",
        "subtag": "National Park",
        "year": 1953,
        "series": "USGS PP 228 Plate 1 (C.B. Hunt)",
        "vibe": "Five coral-crimson volcanic laccoliths bursting out of olive-gold mesas flanked by cerulean Cataract Canyon & Capitol Reef. Zero creases.",
        "featured": True,
    },
    {
        "id": "monument_valley_1936_geology",
        "direct_pdf": "https://pubs.usgs.gov/bul/0865/plate-1.pdf",
        "title": "Monument Valley & Navajo Mountain Region Geology",
        "location": "Monument Valley / Navajo Mountain / Lake Powell",
        "state": "UT/AZ",
        "group": "parks",
        "subtag": "Tribal & National Monument",
        "year": 1936,
        "series": "USGS Bulletin 865 Plate 1 (A.A. Baker)",
        "vibe": "Wide archival plate spanning Navajo Mountain's concentric dome across Monument Valley buttes and the San Juan River goosenecks.",
    },
    {
        "id": "lassen_peak_1895_geology",
        "pub_id": "gf15",
        "plate_hint": "areal",
        "title": "Lassen Volcanic National Park — Lassen Peak Areal Geology",
        "location": "Lassen Volcanic National Park",
        "state": "CA",
        "group": "parks",
        "subtag": "National Park",
        "year": 1895,
        "series": "USGS Geologic Folio 15 (J.S. Diller)",
        "vibe": "Iconic 1895 chromolithograph of Lassen Peak volcano, Cinder Cone, and vivid multi-colored Cascade lava flows.",
        "featured": True,
    },
    {
        "id": "yellowstone_1896_canyon",
        "direct_pdf": "https://pubs.usgs.gov/gf/030/quad-2_area.pdf",
        "title": "Yellowstone National Park — Canyon Sheet Areal Geology",
        "location": "Yellowstone National Park",
        "state": "WY",
        "group": "parks",
        "subtag": "National Park",
        "year": 1896,
        "series": "USGS Geologic Folio 30",
        "vibe": "Classic 1896 Grand Canyon of the Yellowstone & Washburn volcanic ring.",
        "built_id": "yellowstone_1896_canyon",
    },
    {
        "id": "yellowstone_1896_gallatin",
        "direct_pdf": "https://pubs.usgs.gov/gf/030/quad-1_area.pdf",
        "title": "Yellowstone National Park — Gallatin & Mammoth Sheet Geology",
        "location": "Yellowstone NP / Mammoth Hot Springs",
        "state": "WY/MT",
        "group": "parks",
        "subtag": "National Park",
        "year": 1896,
        "series": "USGS Geologic Folio 30 (Gallatin Sheet)",
        "vibe": "Northwest Yellowstone: Electric Peak, Gallatin Range, and Mammoth travertine terraces in vivid 1896 Folio colors.",
    },
    {
        "id": "yellowstone_1896_shoshone",
        "direct_pdf": "https://pubs.usgs.gov/gf/030/quad-3_area.pdf",
        "title": "Yellowstone National Park — Old Faithful & Shoshone Sheet",
        "location": "Yellowstone NP / Old Faithful & Geyser Basins",
        "state": "WY",
        "group": "parks",
        "subtag": "National Park",
        "year": 1896,
        "series": "USGS Geologic Folio 30 (Shoshone Sheet)",
        "vibe": "Southwest Yellowstone: Upper/Midway/Lower Geyser Basins, Old Faithful, and Shoshone & Lewis Lakes.",
    },
    {
        "id": "absaroka_1899_geology",
        "pub_id": "gf52",
        "plate_hint": "areal",
        "title": "Absaroka Range & Eastern Yellowstone Gateway Geology",
        "location": "Yellowstone East / Shoshone NF / Cody",
        "state": "WY",
        "group": "parks",
        "subtag": "National Park Gateway",
        "year": 1899,
        "series": "USGS Geologic Folio 52 (Arnold Hague)",
        "vibe": "Volcanic breccia peaks and glacial valleys east of Yellowstone in classic golden-era chromolithography.",
    },
    {
        "id": "glacier_1959_geology",
        "direct_pdf": "https://pubs.usgs.gov/pp/0296/plate-1.pdf",
        "title": "Glacier National Park — Reconnaissance Geologic Map",
        "location": "Glacier National Park",
        "state": "MT",
        "group": "parks",
        "subtag": "National Park",
        "year": 1959,
        "series": "USGS PP 296 Plate 1 (C.P. Ross)",
        "vibe": "Going-to-the-Sun Road, Chief Mountain, and Lewis Overthrust peaks.",
        "built_id": "glacier_1959_geology",
    },
    {
        "id": "devils_tower_1907_geology",
        "pub_id": "gf150",
        "plate_hint": "areal",
        "title": "Devils Tower National Monument & Belle Fourche Valley",
        "location": "Devils Tower National Monument",
        "state": "WY",
        "group": "parks",
        "subtag": "National Monument",
        "year": 1907,
        "series": "USGS Geologic Folio 150 (N.H. Darton)",
        "vibe": "Dedicated 1907 Devils Tower folio with bright red phonolite monoliths, Missouri Buttes, and red-bed canyons.",
        "featured": True,
    },
    {
        "id": "central_black_hills_1925_geology",
        "pub_id": "gf219",
        "plate_hint": "quad-1_areal",
        "title": "Custer State Park & Central Black Hills Dome Geology",
        "location": "Custer State Park / Mt. Rushmore / Black Hills",
        "state": "SD",
        "group": "parks",
        "subtag": "State & National Park",
        "year": 1925,
        "series": "USGS Geologic Folio 219",
        "vibe": "Black Elk Peak, Needles Highway, and Custer State Park granite domes.",
        "built_id": "central_black_hills_1925_geology",
    },
    {
        "id": "cloud_peak_bighorns_1906_geology",
        "pub_id": "gf142",
        "plate_hint": "areal",
        "title": "Cloud Peak & Bighorn Mountains Wilderness Geology",
        "location": "Cloud Peak Wilderness / Bighorn Mountains",
        "state": "WY",
        "group": "parks",
        "subtag": "Wilderness & Forest",
        "year": 1906,
        "series": "USGS Geologic Folio 142 (N.H. Darton)",
        "vibe": "13,167 ft Cloud Peak granite core ringed by rainbow Paleozoic hogbacks.",
    },
    {
        "id": "yosemite_big_trees_1898_geology",
        "pub_id": "gf51",
        "plate_hint": "areal",
        "title": "Calaveras Big Trees & North Yosemite Sierra Geology",
        "location": "Calaveras Big Trees SP / Stanislaus / North Yosemite",
        "state": "CA",
        "group": "parks",
        "subtag": "State & National Park",
        "year": 1898,
        "series": "USGS Geologic Folio 51 (H.W. Turner)",
        "vibe": "Rich Sierra Nevada granite batholith, river canyons, and volcanic table mountains just north of Yosemite.",
    },
    {
        "id": "sonora_yosemite_1897_geology",
        "pub_id": "gf41",
        "plate_hint": "areal",
        "title": "Sonora & Yosemite Western Gateway Geology",
        "location": "Yosemite Gateway / Tuolumne Canyon / Columbia SP",
        "state": "CA",
        "group": "parks",
        "subtag": "National Park Gateway",
        "year": 1897,
        "series": "USGS Geologic Folio 41 (Turner & Ransome)",
        "vibe": "Intricate striped Sierra metamorphic belts slicing into the Tuolumne & Stanislaus canyons.",
    },
    {
        "id": "pikes_peak_1894_geology",
        "pub_id": "gf7",
        "plate_hint": "areal",
        "title": "Pikes Peak & Garden of the Gods Areal Geology",
        "location": "Pikes Peak / Garden of the Gods / Manitou Springs",
        "state": "CO",
        "group": "parks",
        "subtag": "Iconic Park & Peak",
        "year": 1894,
        "series": "USGS Geologic Folio 7 (Whitman Cross)",
        "vibe": "Historic 1894 Folio #7: 14,115 ft Pikes Peak pink granite batholith & Cripple Creek volcanic caldera.",
        "featured": True,
    },
    {
        "id": "great_smokies_asheville_1904",
        "pub_id": "gf116",
        "plate_hint": "areal",
        "title": "Asheville, Blue Ridge Parkway & Eastern Smokies Geology",
        "location": "Blue Ridge Parkway / Great Smoky Mtns East / Asheville",
        "state": "NC/TN",
        "group": "parks",
        "subtag": "National Park & Resort",
        "year": 1904,
        "series": "USGS Geologic Folio 116 (Arthur Keith)",
        "vibe": "Lush banded Appalachian folds sweeping across Pisgah, Asheville, and the eastern Great Smokies.",
    },
    {
        "id": "mount_mitchell_1905_geology",
        "pub_id": "gf124",
        "plate_hint": "areal",
        "title": "Mount Mitchell & Black Mountains (Highest Peak in East)",
        "location": "Mount Mitchell State Park / Blue Ridge Parkway",
        "state": "NC",
        "group": "parks",
        "subtag": "State Park",
        "year": 1905,
        "series": "USGS Geologic Folio 124 (Arthur Keith)",
        "vibe": "6,684 ft Mount Mitchell & Grandfather Mountain ridges in classic warm rose, olive, and ochre Folio inks.",
    },
    {
        "id": "nantahala_smokies_1907_geology",
        "pub_id": "gf143",
        "plate_hint": "areal",
        "title": "Nantahala Gorge & Southern Great Smoky Mountains Geology",
        "location": "Great Smoky Mountains NP / Nantahala / Fontana",
        "state": "NC/TN",
        "group": "parks",
        "subtag": "National Park",
        "year": 1907,
        "series": "USGS Geologic Folio 143 (Arthur Keith)",
        "vibe": "Deep Appalachian gorges and sweeping rainbow metamorphic belts across the southern Smokies.",
    },
    {
        "id": "knoxville_smokies_1895_geology",
        "pub_id": "gf16",
        "plate_hint": "areal",
        "title": "Cades Cove & Western Great Smoky Mountains Geology",
        "location": "Great Smoky Mountains NP / Cades Cove / Gatlinburg",
        "state": "TN/NC",
        "group": "parks",
        "subtag": "National Park",
        "year": 1895,
        "series": "USGS Geologic Folio 16 (Arthur Keith)",
        "vibe": "Diagonal Appalachian Valley-and-Ridge stripes colliding into Cades Cove and Clingmans Dome.",
    },
    {
        "id": "harpers_ferry_shenandoah_1894",
        "pub_id": "gf10",
        "plate_hint": "areal",
        "title": "Harpers Ferry, Potomac Gorge & Northern Blue Ridge",
        "location": "Harpers Ferry NHP / Northern Shenandoah",
        "state": "WV/VA/MD",
        "group": "parks",
        "subtag": "National Historical Park",
        "year": 1894,
        "series": "USGS Geologic Folio 10 (Arthur Keith)",
        "vibe": "The Potomac & Shenandoah River confluence slicing straight through the Blue Ridge spine.",
    },
    {
        "id": "niagara_falls_1913_geology",
        "pub_id": "gf190",
        "plate_hint": "areal",
        "title": "Niagara Falls, Whirlpool Gorge & Escarpment Geology",
        "location": "Niagara Falls State Park",
        "state": "NY",
        "group": "parks",
        "subtag": "State Park",
        "year": 1913,
        "series": "USGS Geologic Folio 190 (Kindle & Taylor)",
        "vibe": "Crisp stepped dolomite escarpment & Niagara Gorge cut between Lakes Erie and Ontario.",
    },
    {
        "id": "watkins_glen_1909_geology",
        "pub_id": "gf169",
        "plate_hint": "areal",
        "title": "Watkins Glen & Finger Lakes Gorges (Seneca & Cayuga)",
        "location": "Watkins Glen SP / Ithaca / Finger Lakes",
        "state": "NY",
        "group": "parks",
        "subtag": "State Park",
        "year": 1909,
        "series": "USGS Geologic Folio 169",
        "vibe": "Glacial Finger Lakes troughs, waterfalls, and deep Devonian shale gorges.",
    },
    {
        "id": "mount_stuart_enchantments_1904",
        "pub_id": "gf106",
        "plate_hint": "areal",
        "title": "Mount Stuart & The Enchantments Alpine Cascades Geology",
        "location": "Alpine Lakes Wilderness / Leavenworth / Enchantments",
        "state": "WA",
        "group": "parks",
        "subtag": "Wilderness & Mountain Town",
        "year": 1904,
        "series": "USGS Geologic Folio 106 (G.O. Smith)",
        "vibe": "9,415 ft Mount Stuart granite spires above Leavenworth & Wenatchee canyons — dramatic Cascade relief.",
    },
    {
        "id": "snoqualmie_cascades_1906",
        "pub_id": "gf139",
        "plate_hint": "areal",
        "title": "Snoqualmie Pass & Central Cascades Geology",
        "location": "Alpine Lakes / Snoqualmie Summit / Cle Elum",
        "state": "WA",
        "group": "parks",
        "subtag": "Wilderness & Ski Pass",
        "year": 1906,
        "series": "USGS Geologic Folio 139 (Smith & Calkins)",
        "vibe": "Glaciated Cascade lakes, granite peaks, and dramatic volcanic ridges east of Seattle.",
    },
    {
        "id": "san_francisco_golden_gate_1914",
        "pub_id": "gf193",
        "plate_hint": "areal",
        "title": "San Francisco, Golden Gate, Marin Headlands & Mt. Tamalpais",
        "location": "Golden Gate NRA / Mt. Tamalpais SP / Point Reyes",
        "state": "CA",
        "group": "parks",
        "subtag": "National Recreation Area",
        "year": 1914,
        "series": "USGS Geologic Folio 193 (A.C. Lawson)",
        "vibe": "Legendary 1914 post-earthquake Folio of the San Andreas Fault, Golden Gate strait, Marin Headlands & SF Bay.",
        "featured": True,
    },
    {
        "id": "santa_cruz_big_basin_1909",
        "pub_id": "gf163",
        "plate_hint": "areal",
        "title": "Santa Cruz Mountains, Big Basin Redwoods & Monterey Bay",
        "location": "Big Basin Redwoods SP / Santa Cruz / Half Moon Bay",
        "state": "CA",
        "group": "parks",
        "subtag": "State Park & Coastal Resort",
        "year": 1909,
        "series": "USGS Geologic Folio 163 (Branner, Newsom & Arnold)",
        "vibe": "Coastal redwood ridges meeting the Pacific Ocean along the San Andreas fault line.",
    },
    {
        "id": "penobscot_bay_maine_1907",
        "pub_id": "gf149",
        "plate_hint": "areal",
        "title": "Penobscot Bay, Camden Hills & Maine Coastal Islands",
        "location": "Camden Hills SP / Islesboro / Acadia West",
        "state": "ME",
        "group": "parks",
        "subtag": "State Park & Coastal Resort",
        "year": 1907,
        "series": "USGS Geologic Folio 149 (Smith, Bastin & Brown)",
        "vibe": "Archipelago of granite islands and coastal mountains meeting pale-blue Penobscot Bay.",
    },
    {
        "id": "zion_1950_geology",
        "direct_pdf": "https://pubs.usgs.gov/pp/0220/plate-2.pdf",
        "title": "Zion National Park & Kolob Canyons Geologic Map",
        "location": "Zion National Park",
        "state": "UT",
        "group": "parks",
        "subtag": "National Park",
        "year": 1950,
        "series": "USGS PP 220 Plate 2 (H.E. Gregory)",
        "vibe": "Classic mid-century full-color geologic plate of Zion Canyon, Virgin River narrows, and Kolob Terrace.",
        "featured": True,
    },
    {
        "id": "mt_rainier_1963_geology",
        "pub_id": "pp444",
        "plate_hint": "plate",
        "title": "Mount Rainier National Park — Volcanic Geology",
        "location": "Mount Rainier National Park",
        "state": "WA",
        "group": "parks",
        "subtag": "National Park",
        "year": 1963,
        "series": "USGS PP 444 Plate 1 (Fiske, Hopson & Waters)",
        "vibe": "Stunning radial volcanic cone & glacier geology of 14,411 ft Mount Rainier.",
        "featured": True,
    },

    # --- SKI & MOUNTAIN RESORTS (GEOLOGIC FOLIOS & PPs) ---
    {
        "id": "telluride_1899_geology",
        "pub_id": "gf57",
        "plate_hint": "areal",
        "title": "Telluride & San Juan Box Canyon Areal Geology",
        "location": "Telluride Ski Resort",
        "state": "CO",
        "group": "ski",
        "subtag": "Colorado Ski Resort",
        "year": 1899,
        "series": "USGS Geologic Folio 57 (Whitman Cross)",
        "vibe": "Absolute GOAT Colorado ski folio: Telluride box canyon, Wilson Peak, Bridal Veil, and rainbow volcanic peaks.",
        "featured": True,
    },
    {
        "id": "ouray_1907_geology",
        "pub_id": "gf153",
        "plate_hint": "areal",
        "title": "Ouray & Mount Sneffels ('Switzerland of America') Geology",
        "location": "Ouray / Mount Sneffels / Million Dollar Hwy",
        "state": "CO",
        "group": "ski",
        "subtag": "Colorado Mountain Resort",
        "year": 1907,
        "series": "USGS Geologic Folio 153 (Cross, Howe & Irving)",
        "vibe": "14,150 ft Mount Sneffels amphitheater & Ouray gorge in razor-sharp 1907 chromolithography.",
        "featured": True,
    },
    {
        "id": "tenmile_breck_copper_1898",
        "pub_id": "gf48",
        "plate_hint": "areal",
        "title": "Tenmile Range — Breckenridge, Copper Mountain & Vail Pass",
        "location": "Breckenridge / Copper Mountain / Frisco",
        "state": "CO",
        "group": "ski",
        "subtag": "Colorado Ski Resort",
        "year": 1898,
        "series": "USGS Geologic Folio 48 (S.F. Emmons)",
        "vibe": "1898 special high-scale folio right over Copper Mountain, Tenmile Peaks, and Vail Pass with insane alpine relief.",
        "featured": True,
    },
    {
        "id": "engineer_mtn_purgatory_1910",
        "pub_id": "gf171",
        "plate_hint": "areal",
        "title": "Engineer Mountain & Purgatory Ski Resort (Durango)",
        "location": "Purgatory Resort / Durango / Coal Bank Pass",
        "state": "CO",
        "group": "ski",
        "subtag": "Colorado Ski Resort",
        "year": 1910,
        "series": "USGS Geologic Folio 171 (Cross & Hole)",
        "vibe": "Purgatory Ski Resort, Engineer Mountain spire, and the Animas Valley in glowing warm Folio tones.",
    },
    {
        "id": "rico_lizard_head_1905",
        "pub_id": "gf130",
        "plate_hint": "areal",
        "title": "Rico & Lizard Head Pass (South of Telluride)",
        "location": "Rico / Lizard Head Pass / Telluride South",
        "state": "CO",
        "group": "ski",
        "subtag": "Colorado Backcountry Ski",
        "year": 1905,
        "series": "USGS Geologic Folio 130 (Cross & Ransome)",
        "vibe": "Volcanic dome & radiating alpine ridges of Rico and Dolores River valley.",
    },
    {
        "id": "needle_mtns_1905_geology",
        "pub_id": "gf131",
        "plate_hint": "areal",
        "title": "Needle Mountains & Weminuche Wilderness (Durango–Silverton)",
        "location": "Chicago Basin / Silverton / Purgatory East",
        "state": "CO",
        "group": "ski",
        "subtag": "Colorado Alpine",
        "year": 1905,
        "series": "USGS Geologic Folio 131 (Cross, Howe & Ransome)",
        "vibe": "Three jagged 14ers (Windom, Sunlight, Eolus) carved by glacial cirques along the Animas River.",
    },
    {
        "id": "pyramid_peak_tahoe_1896",
        "pub_id": "gf31",
        "plate_hint": "areal",
        "title": "South Lake Tahoe, Heavenly, Kirkwood & Desolation Wilderness",
        "location": "South Lake Tahoe / Heavenly / Kirkwood / Emerald Bay",
        "state": "CA",
        "group": "ski",
        "subtag": "Tahoe Ski & Lake Resort",
        "year": 1896,
        "series": "USGS Geologic Folio 31 (Waldemar Lindgren)",
        "vibe": "Emerald Bay, Fallen Leaf Lake, Desolation Wilderness, and Sierra Crest — sister folio to Truckee!",
        "featured": True,
    },
    {
        "id": "truckee_sugar_bowl_1897_geology",
        "pub_id": "gf39",
        "plate_hint": "areal",
        "title": "North Lake Tahoe, Palisades, Sugar Bowl & Donner Pass",
        "location": "Palisades Tahoe / Sugar Bowl / Truckee",
        "state": "CA",
        "group": "ski",
        "subtag": "Tahoe Ski & Lake Resort",
        "year": 1897,
        "series": "USGS Geologic Folio 39",
        "vibe": "Donner Pass, Squaw/Palisades, and Lake Tahoe North Shore.",
        "built_id": "truckee_sugar_bowl_1897_geology",
    },
    {
        "id": "anthracite_crested_butte_1894_geology",
        "pub_id": "gf9",
        "plate_hint": "areal",
        "title": "Crested Butte & Irwin — Anthracite Areal Geology",
        "location": "Crested Butte Mountain Resort",
        "state": "CO",
        "group": "ski",
        "subtag": "Colorado Ski Resort",
        "year": 1894,
        "series": "USGS Geologic Folio 9",
        "vibe": "Warm peach-amber 1894 rag paper with vermilion laccoliths & Ruby Range dikes.",
        "built_id": "anthracite_crested_butte_1894_geology",
    },
    {
        "id": "silverton_1905_geology",
        "pub_id": "gf120",
        "plate_hint": "areal",
        "title": "Silverton Mountain & Kendall Mountain Areal Geology",
        "location": "Silverton Mountain Ski Area",
        "state": "CO",
        "group": "ski",
        "subtag": "Colorado Ski Resort",
        "year": 1905,
        "series": "USGS Geologic Folio 120",
        "vibe": "San Juan caldera peaks & Red Mountain Pass.",
        "built_id": "silverton_1905_geology",
    },
    {
        "id": "livingston_bozeman_1894_geology",
        "pub_id": "gf1",
        "plate_hint": "areal",
        "title": "Bozeman, Bridger Bowl & Absaroka Gateway (USGS Folio #1!)",
        "location": "Bozeman / Bridger Bowl / Livingston",
        "state": "MT",
        "group": "ski",
        "subtag": "Montana Ski & Mountain Town",
        "year": 1894,
        "series": "USGS Geologic Folio 1 (Iddings & Weed)",
        "vibe": "Literally USGS Geologic Folio #1 ever printed (1894)! Bridger Range, Crazy Mtns edge & Yellowstone River valley.",
    },
    {
        "id": "three_forks_big_sky_1896",
        "pub_id": "gf24",
        "plate_hint": "areal",
        "title": "Big Sky, Gallatin Canyon & Madison Range Geology",
        "location": "Big Sky Resort / Gallatin River / Bozeman",
        "state": "MT",
        "group": "ski",
        "subtag": "Montana Ski Resort",
        "year": 1896,
        "series": "USGS Geologic Folio 24 (A.C. Peale)",
        "vibe": "Lone Peak / Spanish Peaks & the Gallatin/Madison river headwaters in vivid 1896 Folio colors.",
        "featured": True,
    },
    {
        "id": "little_belt_showdown_1899_geology",
        "pub_id": "gf56",
        "plate_hint": "areal",
        "title": "Showdown Montana & Little Belt Mountains Geology",
        "location": "Showdown Montana / Crazy Mountains",
        "state": "MT",
        "group": "ski",
        "subtag": "Montana Ski Resort",
        "year": 1899,
        "series": "USGS Geologic Folio 56",
        "vibe": "Crazy Mountains radial volcanic dike starburst + 36 swatches.",
        "built_id": "little_belt_showdown_1899_geology",
    },
    {
        "id": "philipsburg_discovery_1915_geology",
        "pub_id": "gf196",
        "plate_hint": "areal",
        "title": "Discovery Ski Area & Philipsburg (Anaconda Range)",
        "location": "Discovery Ski Area / Georgetown Lake",
        "state": "MT",
        "group": "ski",
        "subtag": "Montana Ski Resort",
        "year": 1915,
        "series": "USGS Geologic Folio 196",
        "vibe": "Rumsey Mountain, Georgetown Lake, and Pintler peaks.",
        "built_id": "philipsburg_discovery_1915_geology",
    },
    {
        "id": "alta_snowbird_1943_geology",
        "direct_pdf": "https://pubs.usgs.gov/pp/0201/plate-3.pdf",
        "title": "Alta, Snowbird & Little Cottonwood Canyon Geology",
        "location": "Alta / Snowbird / Brighton / Solitude",
        "state": "UT",
        "group": "ski",
        "subtag": "Utah Ski Resort",
        "year": 1943,
        "series": "USGS PP 201 Plate 3 (Calkins & Butler)",
        "vibe": "Legendary Wasatch ski canyons (Alta, Snowbird, Brighton, Solitude) in crisp full-color USGS geology.",
        "featured": True,
    },
    {
        "id": "breckenridge_1911_geology",
        "pub_id": "pp75",
        "plate_hint": "plate",
        "title": "Breckenridge District Special Geologic Map",
        "location": "Breckenridge Ski Resort",
        "state": "CO",
        "group": "ski",
        "subtag": "Colorado Ski Resort",
        "year": 1911,
        "series": "USGS PP 75 (F.L. Ransome)",
        "vibe": "High-detail 1911 geologic plate centered directly on Breckenridge & Peak 8–10 ridges.",
    },
    {
        "id": "sun_valley_wood_river_1930",
        "pub_id": "b814",
        "plate_hint": "plate",
        "title": "Sun Valley, Ketchum & Wood River Region Geology",
        "location": "Sun Valley / Ketchum / Bald Mountain",
        "state": "ID",
        "group": "ski",
        "subtag": "Idaho Ski Resort",
        "year": 1930,
        "series": "USGS Bulletin 814 (Umpleby, Westgate & Ross)",
        "vibe": "Ketchum, Bald Mountain, and Pioneer Mountains in classic 1930 USGS geologic plate lithography.",
    },

    # --- COASTAL / ISLAND / DESERT RESORTS (GEOLOGIC) ---
    {
        "id": "san_luis_big_sur_south_1904",
        "pub_id": "gf101",
        "plate_hint": "areal",
        "title": "Morro Bay, San Luis Obispo & Central Coast Ranges",
        "location": "Morro Bay / Paso Robles / Avila Beach",
        "state": "CA",
        "group": "resort",
        "subtag": "California Coastal Resort",
        "year": 1904,
        "series": "USGS Geologic Folio 101 (H.W. Fairbanks)",
        "vibe": "Nine Sisters volcanic plugs (Morro Rock!) plunging into the Pacific Ocean.",
    },
    {
        "id": "bisbee_1904_geology",
        "pub_id": "gf112",
        "plate_hint": "areal",
        "title": "Bisbee & Mule Mountains Desert Geology",
        "location": "Bisbee / Southern Arizona Desert",
        "state": "AZ",
        "group": "resort",
        "subtag": "Southwest Desert Town",
        "year": 1904,
        "series": "USGS Geologic Folio 112 (F.L. Ransome)",
        "vibe": "Jewel-toned desert basin-and-range geology in classic 1904 Folio lithography.",
    },
    {
        "id": "bradshaw_mtns_prescott_1905",
        "pub_id": "gf126",
        "plate_hint": "areal",
        "title": "Prescott & Bradshaw Mountains (Central Arizona Highlands)",
        "location": "Prescott / Sedona South / Bradshaw Mtns",
        "state": "AZ",
        "group": "resort",
        "subtag": "Arizona Mountain Resort",
        "year": 1905,
        "series": "USGS Geologic Folio 126 (Jaggar & Palache)",
        "vibe": "Dramatic desert mesas, volcanic necks, and deep pine-forested granite canyons.",
    },
]

# ---------------------------------------------------------------------------
# 2. CURATED USGS HISTORICAL TOPOGRAPHIC GEOTIFFS (S3 prd-tnm, native GeoTIFF)
# ---------------------------------------------------------------------------
# Each item searches S3 prefix and picks the best vintage edition matching preferred scales/years.
TOPO_TARGETS: list[dict[str, Any]] = [
    # --- NATIONAL & STATE PARKS (VINTAGE TOPO GEOTIFFS) ---
    {"id": "moab_1959_aec_topo", "st": "UT", "prefix": "UT_Moab_", "exact_key": "StagedProducts/Maps/HistoricalTopo/GeoTIFF/UT/UT_Moab_250622_1959_62500_geo.tif", "title": "Moab & Arches 15-Min (Atomic Energy Commission)", "location": "Moab / Arches NP / Amasa Back", "state": "UT", "group": "parks", "subtag": "National Park & Moab", "vibe": "Cold War uranium-boom Moab! Coral-tinted Moab town, Amasa Back, Colorado River & crimson-bordered Arches National Monument.", "featured": True},
    {"id": "lasal_1885_powell_topo", "st": "UT", "prefix": "UT_La Sal_", "exact_key": "StagedProducts/Maps/HistoricalTopo/GeoTIFF/UT/UT_La Sal_250206_1885_250000_geo.tif", "title": "La Sal & 'Grand River' (1885 J.W. Powell Sheet)", "location": "Moab / La Sal Mtns / Cataract Canyon", "state": "UT", "group": "parks", "subtag": "1885 Powell Engraving", "vibe": "1885 sepia-parchment Powell Survey engraving — Colorado still named 'Grand River', with red USGS File Copy stamps!", "featured": True},
    {"id": "moab_1956_250k_topo", "st": "UT", "prefix": "UT_Moab_", "exact_key": "StagedProducts/Maps/HistoricalTopo/GeoTIFF/UT/UT_Moab_250630_1956_250000_geo.tif", "title": "Moab Regional 1:250,000 Wide Landscape (1956/69)", "location": "Arches / Canyonlands / Moab / La Sal Mtns", "state": "UT/CO", "group": "parks", "subtag": "National Park Region", "vibe": "Huge 36×24 wide landscape spanning Arches, Canyonlands, Moab, La Sal Mtns & Uncompahgre Plateau."},
    {"id": "yosemite_valley_vintage_topo", "st": "CA", "prefix": "CA_Yosemite", "prefer_scales": [125000, 62500, 24000], "prefer_max_year": 1958, "title": "Yosemite Valley & High Sierra Vintage Topo", "location": "Yosemite National Park", "state": "CA", "group": "parks", "subtag": "National Park", "vibe": "Half Dome, El Capitan, and Yosemite Valley glacial walls in crisp classic USGS brown contour engraving.", "featured": True},
    {"id": "grand_teton_vintage_topo", "st": "WY", "prefix": "WY_Grand Teton", "prefer_scales": [125000, 62500, 24000], "prefer_max_year": 1968, "title": "Grand Teton & Jackson Lake Vintage Topo", "location": "Grand Teton NP / Jackson Hole", "state": "WY", "group": "parks", "subtag": "National Park & Ski", "vibe": "Knife-edge Cathedral Group granite spires plunging straight into Jackson Lake.", "featured": True},
    {"id": "rocky_mtn_np_1915_topo", "st": "CO", "prefix": "CO_Rocky Mountain", "prefer_scales": [125000, 62500], "prefer_max_year": 1965, "title": "Rocky Mountain National Park Special Topo (1915)", "location": "Rocky Mountain NP / Estes Park / Longs Peak", "state": "CO", "group": "parks", "subtag": "National Park", "vibe": "Dedicated 1915 National Park special map centered on 14,259 ft Longs Peak & Trail Ridge.", "featured": True},
    {"id": "mt_whitney_sequoia_topo", "st": "CA", "prefix": "CA_Mount Whitney", "prefer_scales": [125000, 62500, 24000], "prefer_max_year": 1958, "title": "Mount Whitney & Sequoia High Sierra Vintage Topo", "location": "Sequoia NP / Mount Whitney (14,505 ft)", "state": "CA", "group": "parks", "subtag": "National Park", "vibe": "Highest summit in the Lower 48 rising 11,000 vertical feet straight out of Owens Valley."},
    {"id": "crater_lake_vintage_topo", "st": "OR", "prefix": "OR_Crater Lake", "prefer_scales": [62500, 24000], "prefer_max_year": 1965, "title": "Crater Lake Caldera & Wizard Island Vintage Topo", "location": "Crater Lake National Park", "state": "OR", "group": "parks", "subtag": "National Park", "vibe": "Deep cobalt circular volcanic caldera & Wizard Island cinder cone — unreal in 3D relief!", "featured": True},
    {"id": "mt_olympus_1935_topo", "st": "WA", "prefix": "WA_Mount Olympus", "prefer_scales": [62500, 125000], "prefer_max_year": 1960, "title": "Mount Olympus & Hoh Glacier (1935 Vintage Topo)", "location": "Olympic National Park", "state": "WA", "group": "parks", "subtag": "National Park", "vibe": "Radiating glacial ridges of 7,980 ft Mount Olympus carved deep by rainforest valleys."},
    {"id": "mt_rainier_1924_topo", "st": "WA", "prefix": "WA_Mount Rainier", "prefer_scales": [125000, 100000, 62500], "prefer_max_year": 1978, "title": "Mount Rainier National Park Vintage Topo", "location": "Mount Rainier National Park", "state": "WA", "group": "parks", "subtag": "National Park", "vibe": "Massive 14,411 ft glaciated stratovolcano.", "built_id": "mt_rainier_1924_topo"},
    {"id": "grand_canyon_1903_bright_angel", "st": "AZ", "prefix": "AZ_Bright Angel", "prefer_scales": [48000, 62500, 24000], "prefer_max_year": 1962, "title": "Grand Canyon — Bright Angel Quadrangle", "location": "Grand Canyon National Park", "state": "AZ", "group": "parks", "subtag": "National Park", "vibe": "Iconic 1903 Matthes/Evans Grand Canyon engraving.", "built_id": "grand_canyon_1903_bright_angel"},
    {"id": "grand_canyon_vishnu_1962_topo", "st": "AZ", "prefix": "AZ_Vishnu", "prefer_scales": [62500, 48000], "prefer_max_year": 1965, "title": "Grand Canyon — Vishnu Temple & Desert View", "location": "Grand Canyon NP (East Rim)", "state": "AZ", "group": "parks", "subtag": "National Park", "vibe": "Dramatic inner-gorge temples, Unkar Creek, and the Colorado River bend at Desert View."},
    {"id": "bryce_canyon_vintage_topo", "st": "UT", "prefix": "UT_Bryce", "prefer_scales": [62500, 31680, 24000], "prefer_max_year": 1970, "title": "Bryce Canyon Amphitheater & Paunsaugunt Rim", "location": "Bryce Canyon National Park", "state": "UT", "group": "parks", "subtag": "National Park", "vibe": "Razor-cut pink limestone hoodoo amphitheater dropping 2,000 ft off the Paunsaugunt Plateau."},
    {"id": "death_valley_furnace_creek_topo", "st": "CA", "prefix": "CA_Furnace Creek", "prefer_scales": [62500, 250000, 24000], "prefer_max_year": 1960, "title": "Death Valley — Furnace Creek & Badwater Basin", "location": "Death Valley National Park", "state": "CA", "group": "parks", "subtag": "National Park", "vibe": "Sub-sea-level salt flats (-282 ft) flanked by towering alluvial fans and Black Mountains."},
    {"id": "big_bend_chisos_1903_topo", "st": "TX", "prefix": "TX_Chisos", "prefer_scales": [125000, 62500], "prefer_max_year": 1955, "title": "Big Bend & Chisos Mountains (1903 Vintage Topo)", "location": "Big Bend National Park", "state": "TX", "group": "parks", "subtag": "National Park", "vibe": "1903 classic engraving of the volcanic Chisos sky-island & Rio Grande Santa Elena canyon."},
    {"id": "carlsbad_caverns_1945_topo", "st": "NM", "prefix": "NM_Carlsbad Caverns", "prefer_scales": [62500, 24000], "prefer_max_year": 1960, "title": "Carlsbad Caverns & Guadalupe Reef Escarpment (1945)", "location": "Carlsbad Caverns National Park", "state": "NM", "group": "parks", "subtag": "National Park", "vibe": "Ancient Permian limestone reef cliff carved by desert canyons."},
    {"id": "acadia_mount_desert_1904_topo", "st": "ME", "prefix": "ME_Mount Desert", "prefer_scales": [62500, 24000], "prefer_max_year": 1945, "title": "Acadia / Mount Desert Island & Bar Harbor (1904)", "location": "Acadia National Park / Bar Harbor", "state": "ME", "group": "parks", "subtag": "National Park & Coastal Resort", "vibe": "Cadillac Mountain, Somes Sound fjord, and granite headlands surrounded by blue ocean.", "featured": True},
    {"id": "shenandoah_luray_topo", "st": "VA", "prefix": "VA_Luray", "prefer_scales": [62500, 125000, 24000], "prefer_max_year": 1965, "title": "Shenandoah Valley, Hawksbill & Skyline Drive (Luray)", "location": "Shenandoah National Park", "state": "VA", "group": "parks", "subtag": "National Park", "vibe": "Blue Ridge crest & Massanutten mountain folds above the Shenandoah River meanders."},
    {"id": "harney_peak_custer_1896_topo", "st": "SD", "prefix": "SD_Harney Peak", "prefer_scales": [125000, 62500], "prefer_max_year": 1955, "title": "Custer State Park & Black Elk Peak (1896 Harney Peak)", "location": "Custer State Park / Mt. Rushmore", "state": "SD", "group": "parks", "subtag": "State Park", "vibe": "1896 sepia engraving of the granite spires of the Black Hills, Sylvan Lake & Custer SP."},
    {"id": "denali_mckinley_1954_topo", "st": "AK", "prefix": "AK_Mount McKinley", "prefer_scales": [250000, 63360], "prefer_max_year": 1965, "title": "Denali / Mount McKinley & Alaska Range (1954)", "location": "Denali National Park", "state": "AK", "group": "parks", "subtag": "National Park", "vibe": "20,310 ft Denali massif & sweeping braided glacial valleys in vintage Alaska 1:63,360 style."},
    {"id": "kilauea_volcanoes_1963_topo", "st": "HI", "prefix": "HI_Kilauea", "prefer_scales": [24000, 62500], "prefer_max_year": 1965, "title": "Hawaiʻi Volcanoes — Kīlauea Caldera & Halemaʻumaʻu", "location": "Hawaiʻi Volcanoes National Park", "state": "HI", "group": "parks", "subtag": "National Park", "vibe": "Concentric volcanic crater rim, Halemaʻumaʻu fire pit, and Chain of Craters lava fields."},
    {"id": "katahdin_baxter_sp_topo", "st": "ME", "prefix": "ME_Katahdin", "prefer_scales": [62500, 24000], "prefer_max_year": 1965, "title": "Mount Katahdin & Baxter State Park (Appalachian Trail End)", "location": "Baxter State Park", "state": "ME", "group": "parks", "subtag": "State Park", "vibe": "Knife Edge glacial cirque & North Basin rising dramatically out of Maine's lake wilderness."},
    {"id": "mt_marcy_adirondacks_1953_topo", "st": "NY", "prefix": "NY_Mount Marcy", "prefer_scales": [62500, 24000], "prefer_max_year": 1960, "title": "Mount Marcy & Adirondack High Peaks (1953)", "location": "Adirondack Park / Lake Placid", "state": "NY", "group": "parks", "subtag": "State Park", "vibe": "5,344 ft Mount Marcy, Avalanche Pass, and the dramatic High Peaks wilderness."},
    {"id": "valley_of_fire_nv_topo", "st": "NV", "prefix": "NV_Valley of Fire", "prefer_scales": [24000, 62500], "prefer_max_year": 1990, "title": "Valley of Fire State Park & Red Sandstone Ridges", "location": "Valley of Fire State Park (Near Las Vegas)", "state": "NV", "group": "parks", "subtag": "State Park", "vibe": "Jagged Aztec sandstone ridges & desert washes rising toward Lake Mead."},
    {"id": "baraboo_devils_lake_sp_topo", "st": "WI", "prefix": "WI_Baraboo", "prefer_scales": [62500, 24000], "prefer_max_year": 1975, "title": "Devil's Lake State Park & Baraboo Quartzite Bluffs", "location": "Devil's Lake State Park", "state": "WI", "group": "parks", "subtag": "State Park", "vibe": "500-ft quartzite canyon framing glacial Devil's Lake in Wisconsin's Driftless edge."},

    # --- SKI & MOUNTAIN RESORTS (VINTAGE TOPO GEOTIFFS) ---
    {"id": "aspen_1893_vintage_topo", "st": "CO", "prefix": "CO_Aspen_", "prefer_scales": [62500, 24000], "prefer_max_year": 1955, "title": "Aspen, Ajax Mountain & Maroon Bells Gateway (1893)", "location": "Aspen / Snowmass Ski Resort", "state": "CO", "group": "ski", "subtag": "Colorado Ski Resort", "vibe": "1893 sepia-contour vintage sheet right over Aspen Mountain, Highlands & Roaring Fork Valley!", "featured": True},
    {"id": "vail_minturn_1950_topo", "st": "CO", "prefix": "CO_Minturn", "prefer_scales": [62500, 24000], "prefer_max_year": 1965, "title": "Vail Valley, Minturn & Mount of the Holy Cross (1950)", "location": "Vail / Beaver Creek Ski Resorts", "state": "CO", "group": "ski", "subtag": "Colorado Ski Resort", "vibe": "Pre-resort 1950 Minturn/Vail topo with Gore Range & 14,009 ft Mount of the Holy Cross!"},
    {"id": "vail_east_1970_topo", "st": "CO", "prefix": "CO_Vail East", "prefer_scales": [24000], "prefer_max_year": 1980, "title": "Vail Mountain, Back Bowls & Gore Creek (1970)", "location": "Vail Ski Resort", "state": "CO", "group": "ski", "subtag": "Colorado Ski Resort", "vibe": "Direct close-up of Vail's legendary Back Bowls, Blue Sky Basin, and Gore Range cliffs."},
    {"id": "steamboat_springs_1969_topo", "st": "CO", "prefix": "CO_Steamboat Springs", "prefer_scales": [24000, 62500], "prefer_max_year": 1975, "title": "Steamboat Springs & Mount Werner ('Ski Town USA')", "location": "Steamboat Ski Resort", "state": "CO", "group": "ski", "subtag": "Colorado Ski Resort", "vibe": "Yampa Valley meeting the Park Range & Steamboat's champagne-powder mountain slopes."},
    {"id": "park_city_1955_topo", "st": "UT", "prefix": "UT_Park City", "prefer_scales": [24000, 62500], "prefer_max_year": 1965, "title": "Park City & Deer Valley Wasatch Ridges (1955)", "location": "Park City / Deer Valley", "state": "UT", "group": "ski", "subtag": "Utah Ski Resort", "vibe": "1955 pre-mega-resort Park City mining & ski bowls along the Wasatch crest."},
    {"id": "brighton_alta_1955_topo", "st": "UT", "prefix": "UT_Brighton", "prefer_scales": [24000], "prefer_max_year": 1965, "title": "Brighton, Solitude & Alta Wasatch Cirques (1955)", "location": "Brighton / Solitude / Alta", "state": "UT", "group": "ski", "subtag": "Utah Ski Resort", "vibe": "Glaciated Cottonwood alpine bowls & lakes in crisp 1:24,000 contours."},
    {"id": "sun_valley_1967_topo", "st": "ID", "prefix": "ID_Sun Valley", "prefer_scales": [24000, 62500], "prefer_max_year": 1975, "title": "Sun Valley, Ketchum & Bald Mountain (1967)", "location": "Sun Valley Ski Resort", "state": "ID", "group": "ski", "subtag": "Idaho Ski Resort", "vibe": "America's original destination ski resort nestled under 9,150 ft Bald Mountain."},
    {"id": "red_lodge_beartooth_1969_topo", "st": "MT", "prefix": "MT_Red Lodge", "prefer_scales": [24000, 62500], "prefer_max_year": 1975, "title": "Red Lodge Mountain & Beartooth Front (Montana)", "location": "Red Lodge Mountain / Beartooth Hwy", "state": "MT", "group": "ski", "subtag": "Montana Ski Resort", "vibe": "Massive Beartooth Plateau wall rising straight out of Rock Creek canyon."},
    {"id": "whitefish_range_mt_topo", "st": "MT", "prefix": "MT_Whitefish", "prefer_scales": [100000, 24000], "prefer_max_year": 1985, "title": "Whitefish Mountain & Flathead Range (Glacier Gateway)", "location": "Whitefish Mountain Resort", "state": "MT", "group": "ski", "subtag": "Montana Ski Resort", "vibe": "Big Mountain ski slopes overlooking Whitefish Lake and Glacier National Park."},
    {"id": "tahoe_city_palisades_topo", "st": "CA", "prefix": "CA_Tahoe City", "prefer_scales": [24000, 62500], "prefer_max_year": 1975, "title": "Tahoe City, Palisades / Alpine Meadows & West Shore", "location": "Lake Tahoe / Palisades Tahoe", "state": "CA", "group": "ski", "subtag": "Tahoe Ski & Lake Resort", "vibe": "Crystal-blue Lake Tahoe shoreline climbing straight up to the Sierra ski crest."},
    {"id": "mt_hood_timberline_topo", "st": "OR", "prefix": "OR_Mount Hood", "prefer_scales": [62500, 24000], "prefer_max_year": 1965, "title": "Mount Hood, Timberline Lodge & Hood River", "location": "Mount Hood / Timberline / Meadows", "state": "OR", "group": "ski", "subtag": "PNW Ski Resort", "vibe": "11,249 ft snow-capped volcanic cone & radiating glacial canyons.", "featured": True},
    {"id": "three_sisters_bend_1959_topo", "st": "OR", "prefix": "OR_Three Sisters", "prefer_scales": [62500], "prefer_max_year": 1965, "title": "Three Sisters & Mt. Bachelor (Bend, Oregon, 1959)", "location": "Mt. Bachelor / Bend", "state": "OR", "group": "ski", "subtag": "PNW Ski Resort", "vibe": "Chain of glaciated Cascade volcanoes & lava flows overlooking Bend."},
    {"id": "mt_baker_cascades_topo", "st": "WA", "prefix": "WA_Mount Baker", "prefer_scales": [62500, 100000, 24000], "prefer_max_year": 1990, "title": "Mount Baker & Mount Shuksan (North Cascades)", "location": "Mt. Baker Ski Area / North Cascades NP", "state": "WA", "group": "ski", "subtag": "PNW Ski & National Park", "vibe": "10,781 ft Mount Baker glacier cone & rugged Shuksan alpine spires."},
    {"id": "taos_santa_fe_1894_topo", "st": "NM", "prefix": "NM_Santa Fe_", "prefer_scales": [125000, 62500], "prefer_max_year": 1955, "title": "Santa Fe, Ski Santa Fe & Sangre de Cristo (1894)", "location": "Santa Fe / Ski Santa Fe / Taos Gateway", "state": "NM", "group": "ski", "subtag": "New Mexico Mountain Resort", "vibe": "1894 classic sepia contour sheet of the Sangre de Cristo peaks & Rio Grande valley."},
    {"id": "mt_washington_nh_topo", "st": "NH", "prefix": "NH_Mount Washington", "prefer_scales": [62500, 24000], "prefer_max_year": 1995, "title": "Mount Washington, Tuckerman Ravine & Bretton Woods", "location": "Bretton Woods / Wildcat / White Mtns", "state": "NH", "group": "ski", "subtag": "New England Ski Resort", "vibe": "6,288 ft Presidential Range & Tuckerman Ravine glacial bowl — king of the Northeast."},
    {"id": "stowe_mt_mansfield_1948_topo", "st": "VT", "prefix": "VT_Mount Mansfield", "prefer_scales": [24000, 62500], "prefer_max_year": 1960, "title": "Stowe, Mount Mansfield & Smugglers' Notch (1948)", "location": "Stowe Mountain Resort / Smugglers' Notch", "state": "VT", "group": "ski", "subtag": "New England Ski Resort", "vibe": "Vermont's highest peak & dramatic glacial notch right above classic Stowe ski trails."},
    {"id": "lake_placid_1898_topo", "st": "NY", "prefix": "NY_Lake Placid", "prefer_scales": [62500], "prefer_max_year": 1955, "title": "Lake Placid & Whiteface Mountain (1898 Vintage Topo)", "location": "Lake Placid / Whiteface Resort", "state": "NY", "group": "ski", "subtag": "Olympic Ski & Lake Resort", "vibe": "1898 engraving of Mirror Lake, Lake Placid islands, and 4,867 ft Whiteface Mountain."},
    {"id": "coeur_dalene_1901_topo", "st": "ID", "prefix": "ID_Coeur DAlene", "prefer_scales": [62500, 125000], "prefer_max_year": 1955, "title": "Coeur d'Alene District & Silver Valley (1901)", "location": "Coeur d'Alene / Schweitzer / Silver Mtn", "state": "ID", "group": "ski", "subtag": "Idaho Lake & Ski Resort", "vibe": "Classic 1901 sepia contour sheet of northern Idaho's alpine ridges & lake valleys."},

    # --- BEACH, ISLAND, LAKE & DESERT RESORTS (VINTAGE TOPO GEOTIFFS) ---
    {"id": "big_sur_point_sur_1956_topo", "st": "CA", "prefix": "CA_Point Sur", "prefer_scales": [62500, 24000], "prefer_max_year": 1965, "title": "Big Sur Coastline, Point Sur & Santa Lucia Cliffs (1956)", "location": "Big Sur / Post Ranch / Ventana", "state": "CA", "group": "resort", "subtag": "California Coastal Resort", "vibe": "Steep Santa Lucia mountains plunging straight into the Pacific Ocean at Point Sur Lighthouse!", "featured": True},
    {"id": "monterey_pebble_beach_topo", "st": "CA", "prefix": "CA_Monterey_", "prefer_scales": [62500, 24000], "prefer_max_year": 1965, "title": "Monterey Peninsula, Carmel & Pebble Beach", "location": "Pebble Beach / Carmel-by-the-Sea / Monterey", "state": "CA", "group": "resort", "subtag": "Golf & Coastal Resort", "vibe": "17-Mile Drive, Cypress Point, Carmel Bay, and the Monterey submarine canyon headlands.", "featured": True},
    {"id": "santa_barbara_1952_topo", "st": "CA", "prefix": "CA_Santa Barbara_", "prefer_scales": [24000, 62500], "prefer_max_year": 1960, "title": "Santa Barbara, Montecito & Santa Ynez Front (1952)", "location": "Santa Barbara / Montecito ('American Riviera')", "state": "CA", "group": "resort", "subtag": "California Coastal Resort", "vibe": "Dramatic east-west Santa Ynez mountain wall plunging straight down to Montecito beaches."},
    {"id": "catalina_island_1943_topo", "st": "CA", "prefix": "CA_Santa Catalina", "prefer_scales": [24000, 62500], "prefer_max_year": 1955, "title": "Santa Catalina Island & Avalon Bay (1943)", "location": "Catalina Island / Avalon", "state": "CA", "group": "resort", "subtag": "Island Resort", "vibe": "Dramatic island peaks rising straight out of the Pacific around Avalon & Two Harbors."},
    {"id": "palm_springs_san_jacinto_topo", "st": "CA", "prefix": "CA_San Jacinto", "prefer_scales": [62500, 125000, 24000], "prefer_max_year": 1965, "title": "Palm Springs & Mount San Jacinto Tramway Wall", "location": "Palm Springs / Coachella Valley", "state": "CA", "group": "resort", "subtag": "Desert Resort", "vibe": "One of the steepest escarpments in North America: 10,834 ft alpine peak towering 10,000 ft over Palm Springs!", "featured": True},
    {"id": "sedona_red_rocks_1969_topo", "st": "AZ", "prefix": "AZ_Sedona", "prefer_scales": [24000], "prefer_max_year": 1975, "title": "Sedona, Oak Creek Canyon & Cathedral Rock (1969)", "location": "Sedona / Red Rock Country", "state": "AZ", "group": "resort", "subtag": "Desert Resort", "vibe": "Iconic sculpted sandstone buttes (Cathedral Rock, Bell Rock, Wilson Mtn) & Oak Creek Canyon!", "featured": True},
    {"id": "flagstaff_san_francisco_1886_topo", "st": "AZ", "prefix": "AZ_San Francisco", "prefer_scales": [250000], "prefer_max_year": 1920, "title": "San Francisco Peaks, Flagstaff & Oak Creek (1886 Powell)", "location": "Flagstaff / Arizona Snowbowl / Sedona", "state": "AZ", "group": "resort", "subtag": "1886 Powell Engraving", "vibe": "1886 J.W. Powell sepia contour map of 12,633 ft Humphreys Peak volcano & northern Arizona canyons."},
    {"id": "scottsdale_camelback_1904_topo", "st": "AZ", "prefix": "AZ_Camelback", "prefer_scales": [62500], "prefer_max_year": 1930, "title": "Scottsdale, Paradise Valley & Camelback Mountain (1904)", "location": "Scottsdale / Paradise Valley", "state": "AZ", "group": "resort", "subtag": "Desert Resort", "vibe": "1904 desert-vintage Camelback Mountain & McDowell foothills before Phoenix sprawl!"},
    {"id": "lake_chelan_wa_topo", "st": "WA", "prefix": "WA_Chelan", "prefer_scales": [125000, 62500, 24000], "prefer_max_year": 1970, "title": "Lake Chelan Fjord & North Cascades Foothills", "location": "Lake Chelan / Stehekin", "state": "WA", "group": "resort", "subtag": "Lake & Wine Resort", "vibe": "50-mile-long glacial fjord lake carved deep between the Cascade Mountains and Columbia River."},
    {"id": "marthas_vineyard_topo", "st": "MA", "prefix": "MA_Marthas Vineyard", "prefer_scales": [62500, 100000, 24000], "prefer_max_year": 1986, "title": "Martha's Vineyard, Aquinnah Cliffs & Vineyard Sound", "location": "Martha's Vineyard", "state": "MA", "group": "resort", "subtag": "New England Island Resort", "vibe": "Iconic triangular glacial island, coastal ponds, and Gay Head clay cliffs."},
    {"id": "nantucket_1951_topo", "st": "MA", "prefix": "MA_Nantucket", "prefer_scales": [24000, 62500], "prefer_max_year": 1960, "title": "Nantucket Island, Great Point & Harbor (1951)", "location": "Nantucket Island", "state": "MA", "group": "resort", "subtag": "New England Island Resort", "vibe": "Crescent barrier-spit island floating in crisp nautical blue with classic 1950s USGS typography."},
    {"id": "newport_ri_1939_topo", "st": "RI", "prefix": "RI_Newport", "prefer_scales": [24000, 31680, 62500], "prefer_max_year": 1955, "title": "Newport, Cliff Walk & Narragansett Bay (1939)", "location": "Newport, Rhode Island", "state": "RI", "group": "resort", "subtag": "New England Coastal Resort", "vibe": "Gilded Age coastal headlands, sailing harbor, and Narragansett Bay islands."},
    {"id": "key_west_1943_topo", "st": "FL", "prefix": "FL_Key West", "prefer_scales": [24000, 62500], "prefer_max_year": 1955, "title": "Key West & Florida Keys Coral Channels (1943)", "location": "Key West, Florida Keys", "state": "FL", "group": "resort", "subtag": "Tropical Island Resort", "vibe": "1943 wartime nautical Key West island, coral shoals, and turquoise channel contours."},
    {"id": "hilton_head_1956_topo", "st": "SC", "prefix": "SC_Hilton Head", "prefer_scales": [24000, 62500], "prefer_max_year": 1965, "title": "Hilton Head Island & Calibogue Sound (1956)", "location": "Hilton Head Island", "state": "SC", "group": "resort", "subtag": "Golf & Beach Resort", "vibe": "Pre-development 1956 sea island tidal marshes, barrier beaches & sound channels."},
    {"id": "charleston_1919_topo", "st": "SC", "prefix": "SC_Charleston", "prefer_scales": [21120, 24000, 62500], "prefer_max_year": 1945, "title": "Charleston Harbor, Sullivan's Island & Kiawah Coast (1919)", "location": "Charleston / Sea Islands", "state": "SC", "group": "resort", "subtag": "Historic Coastal Resort", "vibe": "1919 ultra-detailed coastal harbor, Fort Sumter, and winding Lowcountry tidal rivers."},
    {"id": "asheville_1894_topo", "st": "NC", "prefix": "NC_Asheville_", "prefer_scales": [125000, 62500], "prefer_max_year": 1945, "title": "Asheville, Biltmore & Blue Ridge (1894 Vintage Topo)", "location": "Asheville / Blue Ridge", "state": "NC", "group": "resort", "subtag": "Mountain Resort", "vibe": "1894 sepia contour sheet from the exact era Biltmore Estate was built."},
]

# Already-built Hawaii & Ski maps (ensure our 22 existing blends are also represented cleanly)
HAWAII_AND_EXISTING_DIRECT: list[dict[str, Any]] = [
    {"id": "oahu_1938", "direct_pdf": "https://pubs.usgs.gov/misc/stearns/Bulletin_2_Plate_2.pdf", "title": "Oʻahu 1938 — Stearns Geologic & Topographic Plate", "location": "Oʻahu (Waikīkī / North Shore / Koʻolau)", "state": "HI", "group": "resort", "subtag": "Hawaiian Island Resort", "year": 1938, "series": "USGS / Hawaii Hydrography Bull. 2 Plate 2", "vibe": "Stearns iconic Koʻolau & Waiʻanae volcanic ridges + Honolulu inset + 35 swatches.", "built_id": "oahu_1938", "featured": True},
    {"id": "hawaii_1945", "direct_img": "https://collections.lib.uwm.edu/iiif/2/agdm:31033/full/1200,/0/default.jpg", "source_url": "https://collections.lib.uwm.edu/iiif/2/agdm:31033/full/8000,/0/default.jpg", "title": "Hawaiʻi Big Island 1945 — Stearns & Macdonald Geology", "location": "Kona / Kohala / Mauna Kea / Kīlauea", "state": "HI", "group": "resort", "subtag": "Hawaiian Island Resort", "year": 1945, "series": "USGS / Hawaii Hydrography Bull. 9 Plate 1", "vibe": "All 5 volcanoes & historic lava flows in iconic Stearns pastel geology.", "built_id": "hawaii_1945", "featured": True},
    {"id": "kauai_1910s", "direct_img": "https://collections.lib.uwm.edu/iiif/2/agdm:115/full/1200,/0/default.jpg", "source_url": "https://collections.lib.uwm.edu/iiif/2/agdm:115/full/8000,/0/default.jpg", "title": "Kauaʻi 1912 — USGS 1:62,500 Vintage Topographic Sheet", "location": "Nā Pali Coast / Princeville / Waimea Canyon", "state": "HI", "group": "resort", "subtag": "Hawaiian Island Resort", "year": 1912, "series": "USGS 1:62,500 (UWM AGSL agdm:115)", "vibe": "1912 warm sepia contour engraving of Nā Pali cliffs & Waimea Canyon.", "built_id": "kauai_1910s"},
    {"id": "molokai_1897", "direct_img": "https://collections.lib.uwm.edu/iiif/2/agdm:24375/full/1200,/0/default.jpg", "source_url": "https://collections.lib.uwm.edu/iiif/2/agdm:24375/full/8000,/0/default.jpg", "title": "Molokaʻi 1897 — Hawaiian Government Survey", "location": "Molokaʻi / Kalaupapa Sea Cliffs", "state": "HI", "group": "parks", "subtag": "Hawaiian Island & NHP", "year": 1897, "series": "Hawaiian Government Survey 1:60,000", "vibe": "World's highest sea cliffs & Kalaupapa Peninsula in rare 1897 territorial engraving.", "built_id": "molokai_1897"},
    {"id": "deadwood_lead_1925_geology", "direct_pdf": "https://pubs.usgs.gov/gf/219/quad-2_area.pdf", "title": "Deadwood & Terry Peak Ski Area (Lead Quad 1925)", "location": "Terry Peak / Deadwood, Black Hills", "state": "SD", "group": "ski", "subtag": "Black Hills Ski Resort", "year": 1925, "series": "USGS Geologic Folio 219", "vibe": "Terry Peak volcanic domes & Homestake gold ridges.", "built_id": "deadwood_lead_1925_geology"},
    {"id": "san_juan_wolf_creek_1956_geology", "direct_pdf": "https://pubs.usgs.gov/pp/0258/plate-2.pdf", "title": "Wolf Creek & San Juan Region Geology (1956)", "location": "Wolf Creek Ski Area / Pagosa Springs", "state": "CO", "group": "ski", "subtag": "Colorado Ski Resort", "year": 1956, "series": "USGS PP 258 Plate 2", "vibe": "Massive San Juan volcanic field & 71 crisp 3D legend swatches.", "built_id": "san_juan_wolf_creek_1956_geology"},
]


def save_thumb_from_pil(im: Image.Image, out_path: Path, max_dim: int = 720) -> tuple[int, int]:
    im = im.convert("RGB")
    im.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
    im.save(out_path, format="JPEG", quality=86, optimize=True)
    return im.size


def resolve_usgs_pub_pdf(pub_id: str, plate_hint: str) -> tuple[str | None, str | None]:
    """Query USGS Publications Warehouse to find the exact areal/geologic map plate PDF."""
    r = requests.get(f"https://pubs.usgs.gov/pubs-services/publication/{pub_id}", timeout=15)
    if r.status_code != 200:
        return None, None
    d = r.json()
    links = [l.get("url", "") for l in d.get("links", []) if l.get("url", "").lower().endswith(".pdf")]
    if not links:
        return None, d.get("title")
    # Score links to prefer areal/historical geology plates, avoiding cover/text/topo-only
    def score(u: str) -> tuple[int, int]:
        ul = u.lower()
        s = 0
        if plate_hint and plate_hint.lower() in ul:
            s += 100
        if "areal" in ul:
            s += 50
        elif "historical" in ul:
            s += 40
        elif "plate-1" in ul or "plate-01" in ul or "plate_1" in ul:
            s += 35
        elif "plate" in ul:
            s += 25
        elif "economic" in ul:
            s += 15
        if any(bad in ul for bad in ["cover", "text", "report", "columnar", "section", "structure", "topography", "surficial"]):
            s -= 60
        return (s, -len(u))

    links.sort(key=score, reverse=True)
    best = links[0]
    if score(best)[0] < 0:
        return None, d.get("title")
    return best, d.get("title")


def process_geologic(item: dict[str, Any]) -> dict[str, Any] | None:
    mid = item["id"]
    thumb_path = THUMBS_DIR / f"{mid}.jpg"
    try:
        pdf_url = item.get("direct_pdf")
        img_url = item.get("direct_img")

        if img_url:
            if not thumb_path.exists():
                r = requests.get(img_url, timeout=30)
                r.raise_for_status()
                from io import BytesIO
                im = Image.open(BytesIO(r.content))
                tw, th = save_thumb_from_pil(im, thumb_path)
            else:
                with Image.open(thumb_path) as im:
                    tw, th = im.size
            return finalize_entry(item, item.get("source_url", img_url), "image", None, (tw, th))

        if not pdf_url and item.get("pub_id"):
            pdf_url, _ = resolve_usgs_pub_pdf(item["pub_id"], item.get("plate_hint", "areal"))
        if not pdf_url:
            print(f"  [SKIP] {mid}: no plate PDF found")
            return None

        # Check HEAD first to confirm 200 OK & reasonable size
        h = requests.head(pdf_url, timeout=12, allow_redirects=True)
        if h.status_code != 200:
            # fallback via pub_id if direct_pdf failed
            if item.get("pub_id"):
                pdf_url, _ = resolve_usgs_pub_pdf(item["pub_id"], item.get("plate_hint", "areal"))
                if pdf_url:
                    h = requests.head(pdf_url, timeout=12, allow_redirects=True)
            if not pdf_url or h.status_code != 200:
                print(f"  [SKIP] {mid}: HTTP {h.status_code} for {pdf_url}")
                return None

        size_mb = round(int(h.headers.get("Content-Length", 0) or 0) / (1024 * 1024), 2)
        native_px = None

        if not thumb_path.exists():
            pdf_cache = PDF_CACHE_DIR / f"{mid}.pdf"
            if not pdf_cache.exists():
                r = requests.get(pdf_url, timeout=60)
                r.raise_for_status()
                pdf_cache.write_bytes(r.content)
            doc = pymupdf.open(pdf_cache)
            # Pick the largest-dimension page (in case page 0 is a small title/legend)
            best_pg = max(doc, key=lambda p: p.rect.width * p.rect.height)
            imgs = best_pg.get_images(full=True)
            if imgs:
                native_px = max((im[2], im[3]) for im in imgs)
            scale = 720.0 / max(best_pg.rect.width, best_pg.rect.height)
            pix = best_pg.get_pixmap(matrix=pymupdf.Matrix(scale, scale), alpha=False)
            im = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
            tw, th = save_thumb_from_pil(im, thumb_path)
            doc.close()
            # Clean up cached PDF to keep disk lean (we have the direct USGS URL!)
            try:
                pdf_cache.unlink()
            except OSError:
                pass
        else:
            with Image.open(thumb_path) as im:
                tw, th = im.size

        return finalize_entry(item, pdf_url, "geologic_pdf", native_px, (tw, th), size_mb=size_mb)
    except Exception as e:
        print(f"  [ERR] {mid}: {e}")
        return None


def pick_best_s3_tif(st: str, prefix: str, prefer_scales: list[int], prefer_max_year: int) -> tuple[str, int, int, float] | None:
    r = requests.get(
        "https://prd-tnm.s3.amazonaws.com/",
        params={"list-type": "2", "prefix": f"StagedProducts/Maps/HistoricalTopo/GeoTIFF/{st}/{prefix}", "max-keys": 80},
        timeout=15,
    )
    if r.status_code != 200:
        return None
    root = ET.fromstring(r.text)
    ns = {"s3": "http://s3.amazonaws.com/doc/2006-03-01/"}
    candidates = []
    for c in root.findall("s3:Contents", ns):
        key = c.find("s3:Key", ns).text
        if not key.endswith("_geo.tif"):
            continue
        sz_mb = int(c.find("s3:Size", ns).text) / (1024 * 1024)
        # Parse ..._<id>_<year>_<scale>_geo.tif
        m = re.search(r"_(\d{4})_(\d+)_geo\.tif$", key)
        if not m:
            continue
        yr, sc = int(m.group(1)), int(m.group(2))
        # Prefer exact quad name match (no "East/West/Airport/Caverns/Colony" if exact exists)
        fname = key.split("/")[-1]
        score = 0
        if sc in prefer_scales:
            score += (len(prefer_scales) - prefer_scales.index(sc)) * 30
        if yr <= prefer_max_year:
            score += 40
        # Prefer classic 1890-1962 era over 1980s-2000s
        if 1885 <= yr <= 1962:
            score += 25
        elif yr <= 1972:
            score += 10
        if any(bad in fname.lower() for bad in ["airport", "colony", "caverns", "junction", "falls", "oe_"]):
            score -= 25
        # Slight bonus for crisp decent-size scans (>3MB)
        if sz_mb >= 3.5:
            score += 8
        candidates.append((score, -abs(yr - 1935), key, yr, sc, sz_mb))
    if not candidates:
        return None
    candidates.sort(reverse=True)
    _, _, key, yr, sc, sz_mb = candidates[0]
    return key, yr, sc, round(sz_mb, 2)


def process_topo(item: dict[str, Any]) -> dict[str, Any] | None:
    mid = item["id"]
    thumb_path = THUMBS_DIR / f"{mid}.jpg"
    try:
        key = item.get("exact_key")
        yr = None
        sc = None
        sz_mb = None
        if key:
            m = re.search(r"_(\d{4})_(\d+)_geo\.tif$", key)
            if m:
                yr, sc = int(m.group(1)), int(m.group(2))
        else:
            picked = pick_best_s3_tif(
                item["st"],
                item["prefix"],
                item.get("prefer_scales", [62500, 125000, 24000]),
                item.get("prefer_max_year", 1965),
            )
            if not picked:
                print(f"  [SKIP] {mid}: no S3 GeoTIFF found")
                return None
            key, yr, sc, sz_mb = picked

        url = "https://prd-tnm.s3.amazonaws.com/" + key.replace(" ", "%20")
        native_px = None
        if not thumb_path.exists():
            with rasterio.open(f"/vsicurl/{url}") as src:
                w, h = src.width, src.height
                native_px = (w, h)
                scale = 720.0 / max(w, h)
                out_w, out_h = max(1, int(round(w * scale))), max(1, int(round(h * scale)))
                arr = src.read(out_shape=(min(3, src.count), out_h, out_w))
                if arr.shape[0] == 1:
                    # Paletted or grayscale GeoTIFF
                    cmap = src.colormap(1) if src.count == 1 else None
                    if cmap:
                        lut = np.zeros((256, 3), dtype=np.uint8)
                        for k, rgba in cmap.items():
                            if 0 <= k < 256:
                                lut[k] = rgba[:3]
                        rgb = lut[np.clip(arr[0], 0, 255).astype(np.uint8)]
                    else:
                        rgb = np.stack([arr[0]] * 3, axis=-1)
                else:
                    rgb = np.transpose(arr[:3], (1, 2, 0))
                if rgb.dtype != np.uint8:
                    rgb = np.clip(rgb, 0, 255).astype(np.uint8)
                im = Image.fromarray(rgb)
                tw, th = save_thumb_from_pil(im, thumb_path)
        else:
            with Image.open(thumb_path) as im:
                tw, th = im.size

        item_copy = dict(item)
        item_copy["year"] = yr or item.get("year")
        sc_str = f"1:{sc:,}" if sc else ""
        item_copy["series"] = f"USGS Historical Topo GeoTIFF ({sc_str})".strip()
        map_kind = "powell_engraving" if (yr and yr <= 1915) else "topo_geotiff"
        return finalize_entry(item_copy, url, map_kind, native_px, (tw, th), size_mb=sz_mb)
    except Exception as e:
        print(f"  [ERR] {mid}: {e}")
        return None


def finalize_entry(
    item: dict[str, Any],
    source_url: str,
    map_kind: str,
    native_px: tuple[int, int] | None,
    thumb_wh: tuple[int, int],
    size_mb: float | None = None,
) -> dict[str, Any]:
    mid = item["id"]
    built_id = item.get("built_id")
    if not built_id and (BLENDS_DIR / f"{mid}.blend").exists():
        built_id = mid
    is_built = bool(built_id and (BLENDS_DIR / f"{built_id}.blend").exists())
    tw, th = thumb_wh
    orientation = "landscape" if tw > th * 1.04 else ("portrait" if th > tw * 1.04 else "square")
    return {
        "id": mid,
        "title": item["title"],
        "location": item["location"],
        "state": item["state"],
        "group": item["group"],  # parks | ski | resort
        "subtag": item.get("subtag", ""),
        "year": item.get("year"),
        "series": item.get("series", ""),
        "map_kind": map_kind,  # geologic_pdf | topo_geotiff | powell_engraving | image
        "vibe": item.get("vibe", ""),
        "featured": bool(item.get("featured", False)),
        "orientation": orientation,
        "thumb": f"thumbs/{mid}.jpg",
        "thumb_wh": [tw, th],
        "native_px": list(native_px) if native_px else None,
        "size_mb": size_mb,
        "source_url": source_url,
        "georeferenced": source_url.lower().endswith("_geo.tif"),
        "built": is_built,
        "built_edition_id": built_id if is_built else None,
        "drive_blend_url": BUILT_DRIVE_LINKS.get(built_id) if built_id else None,
    }


def main() -> None:
    t0 = time.time()
    all_geo = GEOLOGIC_PLATES + HAWAII_AND_EXISTING_DIRECT
    all_topo = TOPO_TARGETS
    print(f"Building Pathfindr Relief Vault: {len(all_geo)} geologic plates + {len(all_topo)} vintage GeoTIFFs...")

    results: list[dict[str, Any]] = []
    with ThreadPoolExecutor(max_workers=12) as ex:
        futs = []
        for it in all_geo:
            futs.append(ex.submit(process_geologic, it))
        for it in all_topo:
            futs.append(ex.submit(process_topo, it))
        done = 0
        total = len(futs)
        for fut in as_completed(futs):
            done += 1
            res = fut.result()
            if res:
                results.append(res)
                if done % 10 == 0 or done == total:
                    print(f"  [{done}/{total}] verified={len(results)} ({time.time()-t0:.1f}s)")

    # Sort cleanly: featured first, then parks -> ski -> resort, then geologic -> topo
    group_order = {"parks": 0, "ski": 1, "resort": 2}
    kind_order = {"geologic_pdf": 0, "powell_engraving": 1, "topo_geotiff": 2, "image": 0}
    results.sort(key=lambda r: (
        group_order.get(r["group"], 9),
        0 if r["featured"] else 1,
        kind_order.get(r["map_kind"], 5),
        r["title"],
    ))

    catalog = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "total": len(results),
        "counts": {
            "parks": sum(1 for r in results if r["group"] == "parks"),
            "ski": sum(1 for r in results if r["group"] == "ski"),
            "resort": sum(1 for r in results if r["group"] == "resort"),
            "geologic": sum(1 for r in results if r["map_kind"] in ("geologic_pdf", "image")),
            "topo": sum(1 for r in results if r["map_kind"] in ("topo_geotiff", "powell_engraving")),
            "built": sum(1 for r in results if r["built"]),
        },
        "maps": results,
    }
    out_json = VAULT_DIR / "catalog.json"
    out_json.write_text(json.dumps(catalog, indent=2))
    print(f"\nDONE in {time.time()-t0:.1f}s -> {out_json}")
    print("Counts:", json.dumps(catalog["counts"], indent=2))


if __name__ == "__main__":
    main()
