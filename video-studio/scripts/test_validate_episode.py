#!/usr/bin/env python3
"""Unit & regression tests for fail-closed validate_episode.py."""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

SCRIPTS_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS_DIR))
import validate_episode as V


class TestValidateEpisode(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rules = V.load_rules()

    def test_ep19_fails_closed_on_orion_vs_venus_equinox(self):
        res = V.validate_episode(19, self.rules)
        self.assertEqual(res["status"], "FAIL")
        codes = {e["code"] for e in res["errors"]}
        self.assertIn("SKY_TARGET_MISMATCH", codes)
        self.assertIn("RULE_B_CONSECUTIVE_SKY_APP", codes)
        self.assertIn("SAFE_ZONE_PLAQUE_APP_HEADER_COLLISION", codes)
        self.assertIn("SAFE_ZONE_CAPTION_PILL_COLLISION", codes)
        mismatch = [e for e in res["errors"] if e["code"] == "SKY_TARGET_MISMATCH"][0]
        self.assertIn("Orion", mismatch["asset_targets"])
        self.assertIn("Venus", mismatch["vo_entities"])

    def test_ep34_fails_closed_on_orion_vs_virgo(self):
        res = V.validate_episode(34, self.rules)
        self.assertEqual(res["status"], "FAIL")
        codes = {e["code"] for e in res["errors"]}
        self.assertIn("SKY_TARGET_MISMATCH", codes)
        self.assertIn("SAFE_ZONE_CAPTION_PILL_COLLISION", codes)
        mismatch = [e for e in res["errors"] if e["code"] == "SKY_TARGET_MISMATCH"][0]
        self.assertIn("Orion", mismatch["asset_targets"])
        self.assertIn("Virgo", mismatch["vo_entities"])

    def test_cli_returns_nonzero_on_ep19_ep34(self):
        proc = subprocess.run(
            [sys.executable, str(SCRIPTS_DIR / "validate_episode.py"), "--ep", "19,34"],
            capture_output=True,
            text=True,
        )
        self.assertEqual(proc.returncode, 1)
        self.assertIn("SKY_TARGET_MISMATCH", proc.stdout)
        self.assertIn("Orion", proc.stdout)
        self.assertIn("Venus", proc.stdout)
        self.assertIn("Virgo", proc.stdout)

    def test_synthetic_hflip_banned_stale_plate_and_double_plaque(self):
        with tempfile.TemporaryDirectory() as td:
            ep_dir = Path(td) / "99-synthetic-test"
            (ep_dir / "edit").mkdir(parents=True)
            (ep_dir / "qa").mkdir(parents=True)
            tl = {
                "title": "Virgo and Spica Test",
                "clips": [
                    {
                        "id": "01",
                        "start_sec": 0.0,
                        "duration_sec": 4.0,
                        "src": "episodes/99/assets/ep99_gp_virgo_balls.mp4",
                        "hflip": True,
                    },
                    {
                        "id": "02",
                        "start_sec": 4.0,
                        "duration_sec": 4.0,
                        "src": "episodes/99/lookdev/ep99_v2_nb_virgo.mp4",
                        "plate_src": "episodes/99/assets/stale_plate.png",
                        "kind": "ken_burns_plate",
                    },
                    {
                        "id": "03",
                        "start_sec": 8.0,
                        "duration_sec": 4.0,
                        "src": "web-engine-captures/v2-app-demos/mobile_rose_virgo_spica.mp4",
                    },
                ],
                "finale_transition": {
                    "id": "04",
                    "src": "library/tarot-foil/cycles_tarot_back_magic_square_glide.mp4",
                    "xfade_offset_sec": 12.0,
                    "end_sec": 16.0,
                },
                "overlays": {
                    "title_tags": [
                        {"id": "t1", "title": "VIRGO", "center_xy": [540, 182], "enter_sec": 1.0, "exit_sec": 5.0},
                        {"id": "t2", "title": "22k Gold-Foil Magic Square", "center_xy": [540, 182], "enter_sec": 3.0, "exit_sec": 6.0},
                    ],
                    "captions": [
                        {"id": 1, "start_sec": 0.5, "end_sec": 3.5, "lines": ["Virgo and Spica shine above Athens."]},
                        {"id": 2, "start_sec": 8.5, "end_sec": 11.5, "lines": ["Tap Virgo live in Pathfindr."], "y0": 1656},
                    ],
                },
            }
            (ep_dir / "edit" / "timeline.json").write_text(json.dumps(tl), encoding="utf-8")
            with mock.patch.object(V, "find_episode_dir", return_value=ep_dir):
                res = V.validate_episode(99, self.rules)
            codes = {e["code"] for e in res["errors"]}
            self.assertIn("BANNED_ASSET_TOKEN", codes)
            self.assertIn("HFLIP_FORBIDDEN", codes)
            self.assertIn("STALE_PLATE_SRC", codes)
            self.assertIn("SAFE_ZONE_DOUBLE_PLAQUE", codes)
            self.assertIn("NON_MERCH_PLAQUE_VIOLATION", codes)
            self.assertIn("NON_MERCH_FINALE_VIOLATION", codes)
            self.assertIn("SAFE_ZONE_CAPTION_PILL_COLLISION", codes)

    def test_synthetic_clean_episode_passes(self):
        with tempfile.TemporaryDirectory() as td:
            ep_dir = Path(td) / "98-clean-pass"
            (ep_dir / "edit").mkdir(parents=True)
            (ep_dir / "qa").mkdir(parents=True)
            tl = {
                "title": "Virgo and Spica Clean",
                "clips": [
                    {
                        "id": "01",
                        "start_sec": 0.0,
                        "duration_sec": 4.0,
                        "src": "episodes/98/lookdev/ep98_v2_nb_astraea.mp4",
                        "kind": "video",
                    },
                    {
                        "id": "02",
                        "start_sec": 4.0,
                        "duration_sec": 4.0,
                        "src": "web-engine-captures/v2-app-demos/mobile_rose_virgo_spica.mp4",
                        "kind": "video",
                        "suppress_live_pill": True,
                    },
                    {
                        "id": "03",
                        "start_sec": 8.0,
                        "duration_sec": 4.0,
                        "src": "episodes/98/lookdev/ep98_v2_nb_athens_temple.mp4",
                        "kind": "video",
                    },
                ],
                "finale_transition": {
                    "id": "04",
                    "src": "web-engine-captures/v2-phone-renders/phone_04_birth_sky.mp4",
                    "xfade_offset_sec": 12.0,
                    "end_sec": 16.0,
                    "suppress_live_pill": True,
                },
                "overlays": {
                    "title_tags": [
                        {"id": "t1", "title": "ASTRAEA", "center_xy": [540, 182], "enter_sec": 0.2, "exit_sec": 3.8},
                    ],
                    "captions": [
                        {"id": 1, "start_sec": 0.2, "end_sec": 3.8, "lines": ["Virgo and Spica shine over Athens."], "y0": 1520},
                        {"id": 2, "start_sec": 4.2, "end_sec": 7.8, "lines": ["Explore Virgo live in Pathfindr."], "y0": 1520},
                    ],
                },
            }
            (ep_dir / "edit" / "timeline.json").write_text(json.dumps(tl), encoding="utf-8")
            with mock.patch.object(V, "find_episode_dir", return_value=ep_dir):
                res = V.validate_episode(98, self.rules)
            self.assertEqual(res["status"], "PASS", f"Unexpected errors: {res['errors']}")
            self.assertEqual(res["error_count"], 0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
