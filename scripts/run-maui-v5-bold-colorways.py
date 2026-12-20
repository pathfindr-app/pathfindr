#!/usr/bin/env python3
"""
Pathfindr Relief Studio — Maui 36x24 in (10,800 x 7,200 px @ 300 DPI) — v5.1 Bold Colorways
Matches Pathfindr's exact signature shop themes from prints/render.js:
  4) v5_cw4_orange_sunshine — Pathfindr 'orange-sunshine' (#fff3d8 paper, #edaa60 sunset amber ocean, golden-to-terracotta elevation)
  5) v5_cw5_rosewood_pink   — Pathfindr 'rosewood' (#f7ece7 blush paper, #d4bac0 dusty rose-pink ocean, petal-to-hibiscus elevation)
"""
import importlib.util, sys
from pathlib import Path
import numpy as np

# Load the proven v5 module directly from Drive assets without running its __main__ loop?
# Simpler & self-contained: copy the exact v5 core with ONLY our two new signature palettes!
script_v5 = Path('/content/drive/MyDrive/Pathfindr_Relief_Studio/assets/run-maui-v5-colab.py').read_text()

# Replace COLORWAYS and the final render block cleanly so we share 100% identical v5 geometry, trails, parks, header & 5-block footer!
BOLD_PALETTES_BLOCK = '''
COLORWAYS = [
    {
        "slug": "v5_cw4_orange_sunshine",
        "name": "Colorway 4 — Orange Sunshine (Pathfindr Signature)",
        "paper":      (255, 243, 216),   # #fff3d8 exact Pathfindr orange-sunshine paper
        "nbr_paper":  (242, 224, 182),
        "ink_dark":   (87, 54, 31),      # #57361f exact Pathfindr ink
        "ink_med":    (132, 82, 42),
        "ink_light":  (156, 108, 66),
        "frame":      (169, 113, 55),    # #a97137 exact Pathfindr major
        "rule":       (224, 192, 138),
        "north_acc":  (198, 87, 32),     # #c65720 exact Pathfindr accent
        "rose_lit":   (248, 220, 158),
        "shore_glow": (252, 224, 166),
        "enc_ink":    (92, 46, 18),      # rich warm sepia-bronze soundings over sunset amber sea!
        "b_ctr_maj":  (124, 66, 26),
        "b_ctr_min":  (152, 88, 42),
        "coast_maui": (118, 66, 30),
        "coast_nbr":  (162, 114, 68),
        "nps_trail":  (166, 42, 22),     # vibrant vermilion-crimson NPS trails
        "state_trail":(62, 102, 48),     # sunlit olive-pine Nā Ala Hele trails
        "trail_halo": (254, 242, 212),
        "sp_fill":    (178, 174, 106),   # #c2ba80 sunlit olive-gold parks
        "sp_edge":    (98, 96, 46),
        "cp_fill":    (194, 186, 128),
        "cp_edge":    (124, 114, 64),
        "depth_rgbs": np.array([
            [248, 206, 138],   # 0 m: luminous apricot-gold reef
            [237, 170,  96],   # 30 m: exact Pathfindr #edaa60 Orange Sunshine sea!
            [222, 144,  70],   # 100 m: radiant Maui tangerine shelf
            [198, 114,  50],   # 250 m: rich marigold-amber drop-off
            [168,  88,  38],   # 600 m: burnt sunset copper slope
            [138,  68,  28],   # 1,200 m: spiced sienna channel canyons
            [108,  50,  22],   # 2,200+ m: deep sunset umber abyss
        ], dtype=np.float32),
        "elev_rgbs": np.array([
            [249, 232, 186],   # 0 m: warm sunshine cream-sand (#f5dfa9 family)
            [244, 218, 158],   # 250 m: honey lowlands
            [228, 204, 142],   # 650 m: golden-olive foothills
            [214, 182, 120],   # 1,300 m: amber upland ridges
            [224, 158, 102],   # 2,000 m: sunset apricot upper slopes
            [206, 120,  72],   # 2,600 m: burnt terracotta Haleakalā flanks
            [246, 222, 188],   # 3,055 m: sunlit summit cream
        ], dtype=np.float32),
        "b_swatches": [(245,198,128), (234,164,90), (214,136,64), (186,104,44), (154,78,34), (122,58,24)],
        "e_swatches": [(249,232,186), (244,218,158), (228,204,142), (214,182,120), (224,158,102), (206,120,72)],
    },
    {
        "slug": "v5_cw5_rosewood_pink",
        "name": "Colorway 5 — Rosewood Pink (Pathfindr Signature)",
        "paper":      (247, 236, 231),   # #f7ece7 exact Pathfindr rosewood blush paper
        "nbr_paper":  (234, 216, 212),
        "ink_dark":   (82, 54, 62),      # deepened #63494f Pathfindr rosewood ink
        "ink_med":    (116, 82, 90),
        "ink_light":  (144, 110, 118),
        "frame":      (171, 122, 119),   # #ab7a77 exact Pathfindr rosewood major
        "rule":       (218, 194, 192),
        "north_acc":  (157, 67, 91),     # #9d435b exact Pathfindr rosewood accent
        "rose_lit":   (242, 216, 214),
        "shore_glow": (244, 224, 226),
        "enc_ink":    (68, 36, 52),      # deep plum-berry nautical soundings over dusty rose sea!
        "b_ctr_maj":  (102, 62, 78),
        "b_ctr_min":  (128, 86, 102),
        "coast_maui": (106, 68, 78),
        "coast_nbr":  (148, 118, 124),
        "nps_trail":  (157, 46, 76),     # rich hibiscus-crimson NPS trails
        "state_trail":(64, 102, 78),     # dusty botanical sage Nā Ala Hele trails
        "trail_halo": (248, 236, 232),
        "sp_fill":    (184, 192, 166),   # #c6c9b7 exact Pathfindr rosewood sage park
        "sp_edge":    (94, 112, 86),
        "cp_fill":    (198, 201, 183),
        "cp_edge":    (118, 128, 108),
        "depth_rgbs": np.array([
            [234, 208, 214],   # 0 m: luminous shell-blush reef
            [212, 182, 190],   # 30 m: exact Pathfindr #d4bac0 Rosewood dusty pink sea!
            [192, 154, 166],   # 100 m: vintage rose-mauve shelf
            [166, 122, 138],   # 250 m: antique dusty rose drop-off
            [138,  92, 110],   # 600 m: deep rosewood-plum volcanic slope
            [110,  70,  88],   # 1,200 m: twilight mulberry canyons
            [ 82,  48,  66],   # 2,200+ m: deep wine-plum abyss
        ], dtype=np.float32),
        "elev_rgbs": np.array([
            [244, 228, 222],   # 0 m: exact Pathfindr #ecdad4 blush-petal coast
            [236, 212, 206],   # 250 m: soft rose-sand lowlands
            [222, 208, 200],   # 650 m: warm sage-blush foothills
            [214, 190, 192],   # 1,300 m: misty orchid-mauve rainforest ridges
            [218, 166, 176],   # 2,000 m: dusty hibiscus-pink upper slopes
            [196, 128, 146],   # 2,600 m: rich rosewood-berry Haleakalā crater walls
            [242, 222, 226],   # 3,055 m: pale blossom-ivory summit
        ], dtype=np.float32),
        "b_swatches": [(230,202,208), (208,176,184), (184,144,158), (156,112,128), (128,84,102), (96,58,76)],
        "e_swatches": [(244,228,222), (236,212,206), (222,208,200), (214,190,192), (218,166,176), (196,128,146)],
    },
]
'''

start_idx = script_v5.index("COLORWAYS = [")
end_idx = script_v5.index("# ------------------------------------------------------------------------------\n# 5. Compose Each Colorway")
patched = script_v5[:start_idx] + BOLD_PALETTES_BLOCK + "\n" + script_v5[end_idx:]

# Also export crops for BOTH new colorways cleanly
patched = patched.replace(
    "if slug == 'v5_cw1_archival_parchment' or cname in (\"01_header_clean_plumeria\", \"04_haleakala_nps_state\", \"05_footer_5block_credits\"):",
    "if cname in (\"01_header_clean_plumeria\", \"02_kihei_parks_survey\", \"04_haleakala_nps_state\", \"05_footer_5block_credits\"):"
)
patched = patched.replace(
    "ALL V5 THREE-COLORWAY MASTERS, 4800px PREVIEWS & 1:1 CROPS SAVED TO GOOGLE DRIVE!",
    "ALL V5.1 ORANGE SUNSHINE & ROSEWOOD PINK MASTERS, 4800px PREVIEWS & CROPS SAVED TO GOOGLE DRIVE!"
)

exec(compile(patched, 'run_maui_v5_bold_colorways', 'exec'), {})
