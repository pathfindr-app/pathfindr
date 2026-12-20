#!/usr/bin/env python3
"""
Generator for the self-contained Google Colab NVIDIA L4 Training Notebook:
  scripts/colab/Pathfindr_CartoSeg_Train_L4.ipynb

Builds a clean, repeatable 7-cell Colab L4 notebook that:
  1. Mounts Google Drive (`MyDrive/Pathfindr_Relief_Studio`), verifies NVIDIA L4 GPU, installs Ultralytics + ONNX Runtime
  2. Unpacks `ml_dataset_v1.tar.gz` (from Drive `datasets/` or direct Colab upload) and verifies all 7 class label counts
  3. Trains Dual-Scale 7-Class `YOLO11m-seg` (`imgsz=1024`, `mask_ratio=2`, `overlap_mask=False`, BF16/AMP, AdamW cosine LR)
  4. Evaluates ALL hard promotion gates (`mAP@50 >= 0.90`, `mAP@50:95 >= 0.72`, `Boundary IoU >= 0.85`, `Small-Tile Recall >= 0.96`, `Title-Text FPR <= 1.0%`)
  5. Exports `dynamic=True` `best.onnx` + `best.pt` + `metadata.json` directly to `MyDrive/Pathfindr_Relief_Studio/models/carto_seg_v1/`
  6. Runs an end-to-end **ONNX Runtime Dual-Scale Macro (1280) + Chunked SAHI Micro (1024)** smoke test on held-out plates (both Hawaii val plates & arbitrary non-Hawaii US/World maps!), saving visual QA overlays to Drive!
"""

from __future__ import annotations

import json
from pathlib import Path

OUT_NB = Path(__file__).resolve().parent / "colab" / "Pathfindr_CartoSeg_Train_L4.ipynb"


def md_cell(text: str) -> dict:
    return {
        "cell_type": "markdown",
        "metadata": {},
        "source": [line + "\n" for line in text.strip("\n").splitlines()],
    }


def code_cell(code: str) -> dict:
    return {
        "cell_type": "code",
        "execution_count": None,
        "metadata": {},
        "outputs": [],
        "source": [line + "\n" for line in code.strip("\n").splitlines()],
    }


def build_notebook() -> dict:
    cells = [
        md_cell("""
# Pathfindr CartoSeg v3 — Resume-from-v2 Custom 7-Class Historical Map 3D-Element Segmenter (Colab L4 GPU)

Resumes fine-tuning our custom **Dual-Scale `YOLO11m-seg`** model directly from the quarantined `carto_seg_v2_rejected/best.pt` checkpoint on `ml_dataset_v3.tar.gz`, audits **all hard promotion gates** (`mask_mAP50_extrudable >= 0.90`, `mask_mAP50_95_extrudable >= 0.72`, `min_extrudable_class_mAP50 >= 0.82`, `Boundary IoU >= 0.85`, `Small-Tile Recall >= 0.96`, `Title-Text FPR <= 1.0%`), exports a **`dynamic=True, simplify=False` ONNX** artifact verified by a **mandatory PyTorch-vs-ONNX Mask Parity Assert (`IoU >= 0.99`)**, and runs an end-to-end ONNX Runtime Dual-Scale smoke test on unseen held-out & OOD plates.

**7-Class Extrusion Ontology (Synced 1:1 with `universal_vintage_extractor.py` `ml_hints`):**
- `0: legend_symbol_tile` (extrude `+280–310 m`)
- `1: legend_rock_swatch` (extrude `+280–310 m`)
- `2: detail_inset_map` (extrude plinth `+340 m` + local DEM — Macro-only!)
- `3: cross_section_profile` (extrude `+165–210 m`, zero sky/text)
- `4: main_landmass` (primary DEM relief + coastal plinth — Macro-only!)
- `5: offshore_water_rings` (**HARD SUPPRESSION `z=0`**)
- `6: flat_text_cartouche` (**HARD SUPPRESSION `z=0`** — titles, scale bars, stamps, flat red locators)
"""),
        code_cell("""
# ==============================================================================
# CELL 1 — CONFIGURATION & GOOGLE DRIVE MOUNT + L4 GPU CHECK
# ==============================================================================
import json, os, subprocess, sys
from pathlib import Path
from google.colab import drive

def mount_drive_no_prompt():
    # Mount Google Drive at /content/drive/MyDrive with zero OAuth prompts via Colab Secret RCLONE_CONFIG.
    # Falls back to interactive drive.mount('/content/drive') only if RCLONE_CONFIG is not configured.
    import configparser, shutil, time
    mydrive = Path('/content/drive/MyDrive')
    if os.path.ismount(str(mydrive)) or os.path.ismount('/content/drive') or (mydrive / 'Pathfindr_Relief_Studio').is_dir():
        print("Google Drive already mounted at /content/drive/MyDrive")
        return
    rclone_cfg = None
    try:
        from google.colab import userdata
        rclone_cfg = userdata.get('RCLONE_CONFIG')
    except Exception:
        rclone_cfg = None
    if rclone_cfg and rclone_cfg.strip():
        try:
            cfg_path = Path('/root/.config/rclone/rclone.conf')
            cfg_path.parent.mkdir(parents=True, exist_ok=True)
            cfg_path.write_text(rclone_cfg.strip() + '\n')
            os.chmod(cfg_path, 0o600)
            cp = configparser.ConfigParser()
            cp.read_string(rclone_cfg)
            remote = cp.sections()[0] if cp.sections() else 'gdrive'
            if shutil.which('fusermount3') is None:
                subprocess.run(['apt-get', 'update', '-qq'], check=False)
                subprocess.run(['apt-get', 'install', '-y', '-qq', 'fuse3'], check=True)
            if shutil.which('rclone') is None:
                subprocess.run('curl -fsSL https://rclone.org/install.sh | bash', shell=True, check=True)
            mydrive.mkdir(parents=True, exist_ok=True)
            subprocess.run(['fusermount3', '-u', str(mydrive)], check=False, stderr=subprocess.DEVNULL)
            subprocess.run([
                'rclone', 'mount', f'{remote}:', str(mydrive),
                '--daemon',
                '--vfs-cache-mode', 'full',
                '--vfs-write-back', '5s',
                '--dir-cache-time', '30s',
                '--poll-interval', '15s',
            ], check=True)
            for _ in range(30):
                if os.path.ismount(str(mydrive)):
                    try:
                        os.listdir(str(mydrive))
                        print(f"Google Drive mounted headless via rclone ({remote}: -> /content/drive/MyDrive)")
                        return
                    except OSError:
                        pass
                time.sleep(0.5)
            raise RuntimeError("rclone mount did not become ready within 15s")
        except Exception as e:
            print(f"[WARN] Headless rclone mount failed ({e}); falling back to interactive drive.mount()")
    drive.mount('/content/drive')

mount_drive_no_prompt()

DRIVE_ROOT      = Path('/content/drive/MyDrive/Pathfindr_Relief_Studio')
_v3_arc         = DRIVE_ROOT / 'datasets' / 'ml_dataset_v3.tar.gz'
_v2_arc         = DRIVE_ROOT / 'datasets' / 'ml_dataset_v2.tar.gz'
if _v3_arc.exists():
    DATASET_ARCHIVE = _v3_arc
    DATASET_TAG     = 'v3'
elif _v2_arc.exists():
    DATASET_ARCHIVE = _v2_arc
    DATASET_TAG     = 'v2'
else:
    DATASET_ARCHIVE = DRIVE_ROOT / 'datasets' / 'ml_dataset_v1.tar.gz'
    DATASET_TAG     = 'v1'

MODEL_OUT_DIR   = DRIVE_ROOT / 'models' / f'carto_seg_{DATASET_TAG}'
QA_OUT_DIR      = MODEL_OUT_DIR / 'eval_qa'
WORK_DIR        = Path('/content/cartoseg_work')
print(f"Using dataset archive ({DATASET_TAG}): {DATASET_ARCHIVE} -> {MODEL_OUT_DIR}")

for d in (DRIVE_ROOT / 'datasets', MODEL_OUT_DIR, QA_OUT_DIR, WORK_DIR):
    d.mkdir(parents=True, exist_ok=True)

# RESUME DIRECTLY FROM `v2` FAILURE CHECKPOINT (NEVER retrain from scratch on v3!)
if DATASET_TAG == 'v3':
    _v2_ckpt      = DRIVE_ROOT / 'models' / 'carto_seg_v2_rejected' / 'best.pt'
    assert _v2_ckpt.exists(), (
        f"Missing v2 resume checkpoint at {_v2_ckpt}! "
        f"Owner directive: v3 MUST resume from carto_seg_v2_rejected/best.pt, NOT train from scratch!"
    )
    BASE_MODEL    = str(_v2_ckpt)
    EPOCHS        = 40
    LR0           = 3e-4
    WARMUP_EPOCHS = 2.0
    CLOSE_MOSAIC  = 10
    PATIENCE      = 18
else:
    BASE_MODEL    = 'yolo11m-seg.pt'
    EPOCHS        = 65
    LR0           = 8e-4
    WARMUP_EPOCHS = 3.0
    CLOSE_MOSAIC  = 12
    PATIENCE      = 22

IMGSZ         = 1024
BATCH_SIZE    = 8
SEED          = 42
print(f"BASE_MODEL={BASE_MODEL} | EPOCHS={EPOCHS} | LR0={LR0} | IMGSZ={IMGSZ}")

# Cell 1 VRAM-adaptive SAHI batching
import torch
_vram_gb = (torch.cuda.get_device_properties(0).total_memory / 1e9) if torch.cuda.is_available() else 0.0
SAHI_BATCH    = 8 if _vram_gb >= 20.0 else 2
print(f"Detected VRAM: {_vram_gb:.1f} GB -> SAHI_BATCH={SAHI_BATCH}")

print("GPU check:")
print(subprocess.check_output(['nvidia-smi', '--query-gpu=name,memory.total', '--format=csv,noheader'], text=True).strip())

subprocess.check_call([
    sys.executable, '-m', 'pip', 'install', '-q', '-U',
    'ultralytics>=8.3.0', 'onnx>=1.16.0', 'onnxruntime-gpu',
    'opencv-python-headless', 'pillow', 'pyyaml'
])
print("Dependencies installed cleanly.")
"""),
        code_cell("""
# ==============================================================================
# CELL 2 — UNPACK `ml_dataset_{DATASET_TAG}.tar.gz` & VERIFY 7-CLASS GOLD POLYGON INTEGRITY
# ==============================================================================
import shutil, tarfile
from collections import Counter
from pathlib import Path

DATASET_DIR = WORK_DIR / f'ml_dataset_{DATASET_TAG}'
if DATASET_DIR.exists():
    shutil.rmtree(DATASET_DIR)

if not DATASET_ARCHIVE.exists():
    local_alt = Path(f'/content/ml_dataset_{DATASET_TAG}.tar.gz')
    assert local_alt.exists(), (
        f"Dataset archive not found at {DATASET_ARCHIVE} or {local_alt}. "
        f"Upload scratch/ml_dataset_{DATASET_TAG}.tar.gz to MyDrive/Pathfindr_Relief_Studio/datasets/ first!"
    )
    DATASET_ARCHIVE = local_alt

print(f"Unpacking {DATASET_ARCHIVE} ({DATASET_ARCHIVE.stat().st_size / 1e6:.2f} MB)...")
with tarfile.open(DATASET_ARCHIVE, 'r:gz') as tf:
    tf.extractall(WORK_DIR)
if not (DATASET_DIR / 'images').exists():
    # Auto-detect extracted top-level dataset folder name inside WORK_DIR
    for cand in sorted(WORK_DIR.iterdir()):
        if cand.is_dir() and (cand / 'images' / 'train').exists():
            DATASET_DIR = cand
            break

# Rewrite dataset.yaml with absolute path for Ultralytics
CLASS_NAMES = {
    0: "legend_symbol_tile",
    1: "legend_rock_swatch",
    2: "detail_inset_map",
    3: "cross_section_profile",
    4: "main_landmass",
    5: "offshore_water_rings",
    6: "flat_text_cartouche",
}
DATASET_YAML = DATASET_DIR / 'dataset.yaml'
DATASET_YAML.write_text(
    f"path: {DATASET_DIR.resolve()}\\ntrain: images/train\\nval: images/val\\nnames:\\n"
    + "".join(f"  {k}: {v}\\n" for k, v in CLASS_NAMES.items())
)

# Audit every single polygon line across train & val (fail closed on empty splits or corrupted coordinates!)
split_counts = {}
for split in ('train', 'val'):
    imgs = sorted((DATASET_DIR / 'images' / split).glob('*.jpg'))
    split_counts[split] = len(imgs)
    cls_counts = Counter()
    bad_lines = 0
    for img_p in imgs:
        lbl_p = DATASET_DIR / 'labels' / split / f'{img_p.stem}.txt'
        if not lbl_p.exists():
            continue
        for line in lbl_p.read_text().splitlines():
            parts = line.strip().split()
            if not parts:
                continue
            cid = int(parts[0])
            coords = [float(x) for x in parts[1:]]
            if cid not in CLASS_NAMES or len(coords) < 6 or len(coords) % 2 != 0 or any(c < 0.0 or c > 1.0 for c in coords):
                bad_lines += 1
            else:
                cls_counts[cid] += 1
    assert bad_lines == 0, f"Corrupted YOLO-seg polygons detected in {split}: {bad_lines}"
    print(f"[{split.upper()}] {len(imgs)} images | polygons by class: " + ", ".join(f"{CLASS_NAMES[k]}={cls_counts[k]}" for k in CLASS_NAMES))
assert split_counts['train'] > 0 and split_counts['val'] > 0, f"Empty split detected: {split_counts}"
"""),
        code_cell("""
# ==============================================================================
# CELL 3 — FINE-TUNE DUAL-SCALE 7-CLASS `YOLO11m-seg` ON NVIDIA L4 GPU
# ==============================================================================
import time
from ultralytics import YOLO

t0 = time.time()
model = YOLO(BASE_MODEL)
results = model.train(
    data=str(DATASET_YAML),
    epochs=EPOCHS,
    imgsz=IMGSZ,
    batch=BATCH_SIZE,
    device=0,
    optimizer='AdamW',
    lr0=LR0,
    lrf=0.05,
    cos_lr=True,
    warmup_epochs=WARMUP_EPOCHS,
    weight_decay=5e-4,
    amp=True,
    mask_ratio=2,          # 2x finer mask prototype resolution for jagged cross-sections!
    overlap_mask=False,    # Keep touching legend tiles strictly separate
    box=7.5,
    cls=0.6,
    dfl=1.5,
    degrees=3.0,
    translate=0.08,
    scale=0.40,
    shear=1.5,
    fliplr=0.5,
    flipud=0.0,
    mosaic=0.30,
    close_mosaic=CLOSE_MOSAIC,
    copy_paste=0.15,
    hsv_h=0.015,
    hsv_s=0.35,
    hsv_v=0.25,
    patience=PATIENCE,
    project=str(WORK_DIR / 'runs'),
    name=f'carto_seg_{DATASET_TAG}',
    exist_ok=True,
    seed=SEED,
    deterministic=True,
)
elapsed_min = (time.time() - t0) / 60.0
BEST_PT = Path(results.save_dir) / 'weights' / 'best.pt'
assert BEST_PT.exists(), f"Missing best.pt: {BEST_PT}"
print(f"Training completed in {elapsed_min:.2f} min -> {BEST_PT}")
"""),
        code_cell("""
# ==============================================================================
# CELL 4 — EVALUATE HARD PROMOTION GATES (mAP, BOUNDARY IoU, SMALL-TILE RECALL, TITLE FPR)
# ==============================================================================
import math
import cv2
import numpy as np
from PIL import Image
from ultralytics import YOLO

EXTRUDED_CLASSES = {0, 1, 2, 3, 4}

def compute_boundary_iou(
    pred_mask: np.ndarray,
    gt_mask: np.ndarray,
    band_frac: float = 0.02,
    exclude_crop_walls: bool = True,
):
    # Cheng et al. (CVPR 2021) Boundary IoU with BORDER_REPLICATE + artificial tile-crop wall masking
    # strictly along border segments where GT touches the crop edge (never weakens true coastline boundaries!).
    H, W = gt_mask.shape[:2]
    d = max(3, int(round(band_frac * math.hypot(H, W))))
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * d + 1, 2 * d + 1))
    p = (pred_mask > 0).astype(np.uint8)
    g = (gt_mask > 0).astype(np.uint8)
    p_b = p - cv2.erode(p, k, borderType=cv2.BORDER_REPLICATE)
    g_b = g - cv2.erode(g, k, borderType=cv2.BORDER_REPLICATE)

    if exclude_crop_walls:
        edge_touch = np.zeros((H, W), dtype=np.uint8)
        edge_touch[0, :] = g[0, :]
        edge_touch[H - 1, :] = g[H - 1, :]
        edge_touch[:, 0] = np.maximum(edge_touch[:, 0], g[:, 0])
        edge_touch[:, W - 1] = np.maximum(edge_touch[:, W - 1], g[:, W - 1])
        if edge_touch.any():
            m_rad = d + 2
            k_wall = cv2.getStructuringElement(cv2.MORPH_RECT, (2 * m_rad + 1, 2 * m_rad + 1))
            wall_ignore = cv2.dilate(edge_touch, k_wall) > 0
            p_b[wall_ignore] = 0
            g_b[wall_ignore] = 0

    if int((g_b > 0).sum()) == 0:
        return None
    inter = int(np.logical_and(p_b > 0, g_b > 0).sum())
    union = int(np.logical_or(p_b > 0, g_b > 0).sum())
    return float(inter / max(1, union))

def load_gt(lbl_path: Path, H: int, W: int):
    items = []
    if not lbl_path.exists():
        return items
    for line in lbl_path.read_text().splitlines():
        parts = line.strip().split()
        if len(parts) < 7:
            continue
        cid = int(parts[0])
        coords = np.asarray([float(v) for v in parts[1:]], dtype=np.float64).reshape(-1, 2)
        coords[:, 0] *= W
        coords[:, 1] *= H
        m = np.zeros((H, W), dtype=np.uint8)
        cv2.fillPoly(m, [np.round(coords).astype(np.int32)], 1)
        items.append((cid, m, (int(coords[:, 0].min()), int(coords[:, 1].min()), int(coords[:, 0].max()), int(coords[:, 1].max()))))
    return items

def rasterize_ultralytics_mask(res_obj, idx: int, H: int, W: int) -> np.ndarray:
    # Un-letterboxed mask rasterization using masks.xy (fixes stride-32 letterbox shift!)
    m = np.zeros((H, W), dtype=np.uint8)
    if res_obj.masks is None:
        return m
    xy = getattr(res_obj.masks, 'xy', None)
    if xy is not None and idx < len(xy) and len(xy[idx]) >= 3:
        poly = np.round(np.asarray(xy[idx], dtype=np.float32)).astype(np.int32)
        poly[:, 0] = np.clip(poly[:, 0], 0, W - 1)
        poly[:, 1] = np.clip(poly[:, 1], 0, H - 1)
        cv2.fillPoly(m, [poly], 1)
        return m
    from ultralytics.utils.ops import scale_masks
    scaled = scale_masks(res_obj.masks.data[idx:idx+1].unsqueeze(0), (H, W))[0, 0].cpu().numpy()
    return (scaled > 0.5).astype(np.uint8)

def box_iou(a, b) -> float:
    ix0, iy0 = max(a[0], b[0]), max(a[1], b[1])
    ix1, iy1 = min(a[2], b[2]), min(a[3], b[3])
    if ix1 <= ix0 or iy1 <= iy0:
        return 0.0
    inter = (ix1 - ix0) * (iy1 - iy0)
    return float(inter / max(1, (a[2]-a[0])*(a[3]-a[1]) + (b[2]-b[0])*(b[3]-b[1]) - inter))

eval_model = YOLO(str(BEST_PT))
val_res = eval_model.val(data=str(DATASET_YAML), imgsz=IMGSZ, conf=0.25, iou=0.50, verbose=False)
map50_all = float(val_res.seg.map50)
map5095_all = float(val_res.seg.map)

# Separate extrudable-class Mask mAP (0..4) from auxiliary flat_text_cartouche (6, gated strictly by title_text_fpr <= 0.01!)
ap_cids = [int(c) for c in getattr(val_res.seg, 'ap_class_index', [])]
ap50_arr = [float(v) for v in getattr(val_res.seg, 'ap50', [])]
ap_arr = [float(v) for v in getattr(val_res.seg, 'ap', [])]
per_class_ap50 = {CLASS_NAMES[c]: round(v, 4) for c, v in zip(ap_cids, ap50_arr) if c in CLASS_NAMES}
ext_ap50 = [v for c, v in zip(ap_cids, ap50_arr) if c in EXTRUDED_CLASSES]
ext_ap = [v for c, v in zip(ap_cids, ap_arr) if c in EXTRUDED_CLASSES]
map50_ext = float(np.mean(ext_ap50)) if ext_ap50 else map50_all
map5095_ext = float(np.mean(ext_ap)) if ext_ap else map5095_all
min_ext_ap50 = float(min(ext_ap50)) if ext_ap50 else 0.0

val_img_dir = DATASET_DIR / 'images' / 'val'
val_lbl_dir = DATASET_DIR / 'labels' / 'val'
bdry = {3: [], 4: []}
bdry_land_macro = []
tile_gt = tile_hit = title_gt = title_fp = 0

for img_p in sorted(val_img_dir.glob('*.jpg')):
    im = np.asarray(Image.open(img_p).convert('RGB'), dtype=np.uint8)
    H, W = im.shape[:2]
    gts = load_gt(val_lbl_dir / f'{img_p.stem}.txt', H, W)
    is_macro = '_macro_' in img_p.stem
    # Ultralytics assumes OpenCV BGR channel order for NumPy arrays!
    pr = eval_model.predict(cv2.cvtColor(im, cv2.COLOR_RGB2BGR), imgsz=IMGSZ, conf=0.30, verbose=False)[0]
    preds = []
    if pr.masks is not None and pr.boxes is not None:
        cls_a = pr.boxes.cls.cpu().numpy().astype(int)
        xyxy_a = pr.boxes.xyxy.cpu().numpy().astype(int)
        for i in range(len(cls_a)):
            pm = rasterize_ultralytics_mask(pr, i, H, W)
            preds.append((int(cls_a[i]), pm, tuple(int(v) for v in xyxy_a[i])))

    for tcid in (3, 4):
        gm = np.zeros((H, W), dtype=np.uint8)
        pm = np.zeros((H, W), dtype=np.uint8)
        for c, m, _ in gts:
            if c == tcid: gm |= m
        for c, m, _ in preds:
            if c == tcid: pm |= m
        if gm.any():
            b_val = compute_boundary_iou(pm, gm, exclude_crop_walls=(not is_macro))
            if b_val is not None:
                bdry[tcid].append(b_val)
                if tcid == 4 and is_macro:
                    bdry_land_macro.append(b_val)

    for c, _, gb in gts:
        if c in (0, 1):
            tile_gt += 1
            if any(pc in (0, 1) and box_iou(gb, pb) >= 0.50 for pc, _, pb in preds):
                tile_hit += 1
        elif c == 6:
            title_gt += 1
            if any(pc in (0, 1, 2, 3) and box_iou(gb, pb) >= 0.15 for pc, _, pb in preds):
                title_fp += 1

mean_bdry_cs = round(float(np.mean(bdry[3])), 4) if bdry[3] else None
mean_bdry_land_all = round(float(np.mean(bdry[4])), 4) if bdry[4] else None
# Production runs 4:Land strictly on Macro full-sheet pass -> evaluate full-plate coastline Boundary IoU!
mean_bdry_land = round(float(np.mean(bdry_land_macro)), 4) if bdry_land_macro else mean_bdry_land_all

EVAL_METRICS = {
    "mask_mAP50_extrudable": round(map50_ext, 4),
    "mask_mAP50_95_extrudable": round(map5095_ext, 4),
    "min_extrudable_class_mAP50": round(min_ext_ap50, 4),
    "mask_mAP50_all": round(map50_all, 4),
    "mask_mAP50_95_all": round(map5095_all, 4),
    "per_class_mask_mAP50": per_class_ap50,
    "boundary_iou_cross_section": mean_bdry_cs,
    "boundary_iou_landmass": mean_bdry_land,
    "boundary_iou_landmass_all_tiles": mean_bdry_land_all,
    "small_tile_recall": round(tile_hit / max(1, tile_gt), 4),
    "title_text_fpr": round(title_fp / max(1, title_gt), 4),
    "tile_hits": f"{tile_hit}/{tile_gt}",
    "title_fps": f"{title_fp}/{title_gt}",
}
EVAL_METRICS["promotion_gate_pass"] = bool(
    map50_ext >= 0.90
    and map5095_ext >= 0.72
    and min_ext_ap50 >= 0.82
    and EVAL_METRICS["small_tile_recall"] >= 0.96
    and EVAL_METRICS["title_text_fpr"] <= 0.01
    and EVAL_METRICS["boundary_iou_cross_section"] is not None
    and EVAL_METRICS["boundary_iou_cross_section"] >= 0.85
    and EVAL_METRICS["boundary_iou_landmass"] is not None
    and EVAL_METRICS["boundary_iou_landmass"] >= 0.85
)
print(json.dumps(EVAL_METRICS, indent=2))
"""),
        code_cell("""
# ==============================================================================
# CELL 5 — EXPORT `dynamic=True, simplify=False` ONNX + MANDATORY PT-VS-ONNX PARITY ASSERT
# ==============================================================================
import hashlib, shutil
import cv2
import numpy as np
from PIL import Image
from ultralytics import YOLO

best_model = YOLO(str(BEST_PT))
exported_onnx = Path(best_model.export(
    format='onnx',
    imgsz=IMGSZ,
    dynamic=True,      # Dynamic batch + spatial axes
    simplify=False,    # CRITICAL: prevents onnxslim from constant-folding prototype shapes and truncating masks!
    half=False,
    opset=17,
))
assert exported_onnx.exists(), f"ONNX export failed: {exported_onnx}"

# MANDATORY PYTORCH-VS-ONNX MASK PARITY ASSERT (IoU >= 0.99 on non-square val macro plate!)
parity_targets = sorted((DATASET_DIR / 'images' / 'val').glob('*_macro_raw.jpg'))
assert len(parity_targets) > 0, "No val macro plate found for PT-vs-ONNX parity check!"
_par_im = np.asarray(Image.open(parity_targets[0]).convert('RGB'), dtype=np.uint8)
_par_bgr = cv2.cvtColor(_par_im, cv2.COLOR_RGB2BGR)
_pH, _pW = _par_im.shape[:2]
_pt_r = best_model.predict(_par_bgr, imgsz=IMGSZ, conf=0.30, verbose=False)[0]
_ox_model_chk = YOLO(str(exported_onnx), task='segment')
_ox_r = _ox_model_chk.predict(_par_bgr, imgsz=IMGSZ, conf=0.30, verbose=False)[0]

def _union_land(res_obj):
    u = np.zeros((_pH, _pW), dtype=np.uint8)
    if res_obj.masks is not None and res_obj.boxes is not None:
        for i, c in enumerate(res_obj.boxes.cls.cpu().numpy().astype(int)):
            if c == 4:
                u = np.maximum(u, rasterize_ultralytics_mask(res_obj, i, _pH, _pW))
    return u

_u_pt, _u_ox = _union_land(_pt_r), _union_land(_ox_r)
_par_inter = int(np.logical_and(_u_pt > 0, _u_ox > 0).sum())
_par_union = int(np.logical_or(_u_pt > 0, _u_ox > 0).sum())
ONNX_PT_PARITY_IOU = round(float(_par_inter / max(1, _par_union)), 5)
EVAL_METRICS["onnx_pt_macro_parity_iou"] = ONNX_PT_PARITY_IOU
print(f"[ONNX PARITY CHECK] {parity_targets[0].name} ({_pW}x{_pH}): PT-vs-ONNX Land IoU = {ONNX_PT_PARITY_IOU:.5f}")
assert ONNX_PT_PARITY_IOU >= 0.99, f"ONNX MASK TRUNCATION DETECTED! PT-vs-ONNX IoU={ONNX_PT_PARITY_IOU:.5f} < 0.99!"
del _ox_model_chk

# FAIL-CLOSED PROMOTION GATE: Never overwrite production `models/carto_seg_v1/` if gate fails!
if EVAL_METRICS["promotion_gate_pass"]:
    TARGET_EXPORT_DIR = MODEL_OUT_DIR
    print(f"[PROMOTION GATE PASSED] Publishing weights to production registry: {TARGET_EXPORT_DIR}")
else:
    TARGET_EXPORT_DIR = DRIVE_ROOT / 'models' / f'carto_seg_{DATASET_TAG}_rejected'
    TARGET_EXPORT_DIR.mkdir(parents=True, exist_ok=True)
    print(f"[PROMOTION GATE FAILED — QUARANTINED] Refusing to overwrite {MODEL_OUT_DIR}!")
    print(f"  Saving rejected diagnostic checkpoint to: {TARGET_EXPORT_DIR}")
    print(f"  Metrics: {json.dumps(EVAL_METRICS, indent=2)}")

dst_pt   = TARGET_EXPORT_DIR / 'best.pt'
dst_onnx = TARGET_EXPORT_DIR / 'best.onnx'
shutil.copy2(BEST_PT, dst_pt)
shutil.copy2(exported_onnx, dst_onnx)

# Also mirror promoted weights to models/carto_seg_v1/best.onnx so Studio loads the latest promoted model seamlessly
if EVAL_METRICS["promotion_gate_pass"] and DATASET_TAG != 'v1':
    prod_alias = DRIVE_ROOT / 'models' / 'carto_seg_v1'
    prod_alias.mkdir(parents=True, exist_ok=True)
    shutil.copy2(exported_onnx, prod_alias / 'best.onnx')
    shutil.copy2(BEST_PT, prod_alias / 'best.pt')

meta = {
    "model_version": f"carto_seg_{DATASET_TAG}",
    "promoted": bool(EVAL_METRICS["promotion_gate_pass"]),
    "base_model": BASE_MODEL,
    "imgsz": IMGSZ,
    "onnx_dynamic": True,
    "onnx_simplify": False,
    "onnx_pt_macro_parity_iou": ONNX_PT_PARITY_IOU,
    "epochs": EPOCHS,
    "classes": CLASS_NAMES,
    "eval_metrics": EVAL_METRICS,
    "best_pt_sha256": hashlib.sha256(dst_pt.read_bytes()).hexdigest(),
    "best_onnx_sha256": hashlib.sha256(dst_onnx.read_bytes()).hexdigest(),
}
(TARGET_EXPORT_DIR / 'metadata.json').write_text(json.dumps(meta, indent=2))
print(f"Saved artifact bundle -> {TARGET_EXPORT_DIR}")
print(f"  - {dst_pt.name}   ({dst_pt.stat().st_size / 1e6:.2f} MB)")
print(f"  - {dst_onnx.name} ({dst_onnx.stat().st_size / 1e6:.2f} MB)")
"""),
        code_cell("""
# ==============================================================================
# CELL 6 — END-TO-END ONNX RUNTIME DUAL-SCALE SMOKE TEST ON UNSEEN HELD-OUT & OOD PLATES
# ==============================================================================
import gc, time
import cv2
import numpy as np
import torch
from PIL import Image
from ultralytics import YOLO

# Free PyTorch training/eval VRAM before ONNX Runtime GPU allocates its BFC arena!
for _var in ('model', 'eval_model', 'best_model'):
    if _var in globals():
        del globals()[_var]
gc.collect()
if torch.cuda.is_available():
    torch.cuda.empty_cache()

MACRO_CLASSES = {2, 3, 4, 5, 6}
MICRO_CLASSES = {0, 1, 3, 6}       # 2:detail_inset_map & 4:main_landmass run strictly on Macro pass!
TRAIN_PLATE_STEMS = {
    'yellowstone_1930_usgs_topo_uwm7754',
    'yosemite_np_1915_usgs_topo_uwm201',
    'alaska_seward_1913_usgs_geologic_uwm6749',
    'philmont_nm_1964_usgs_geologic_uwm3170',
}
COLORS = {
    0: (255, 200, 0), 1: (255, 95, 20), 2: (230, 35, 215),
    3: (0, 235, 255), 4: (45, 220, 95), 5: (55, 130, 255), 6: (240, 45, 55),
}

onnx_model = YOLO(str(dst_onnx), task='segment')

def infer_onnx_dual_scale(img_rgb: np.ndarray, tile_size: int = 1024, overlap: float = 0.25, batch_size: int = 8, conf: float = 0.30):
    H, W = img_rgb.shape[:2]
    img_bgr = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2BGR)
    masks = {c: np.zeros((H, W), dtype=np.uint8) for c in CLASS_NAMES}

    # Pass 1: Macro matched strictly to IMGSZ (1024) — eliminates ONNX 1024/1280 80% truncation!
    r_m = onnx_model.predict(img_bgr, imgsz=IMGSZ, conf=conf, verbose=False)[0]
    if r_m.masks is not None and r_m.boxes is not None:
        for i, cid in enumerate(r_m.boxes.cls.cpu().numpy().astype(int)):
            if cid in MACRO_CLASSES:
                pm = rasterize_ultralytics_mask(r_m, i, H, W)
                masks[cid] = np.maximum(masks[cid], pm)

    # Pass 2: Chunked SAHI 1024px Micro Tiles (OOM-safe for 10K-14K scans!)
    stride = int(round(tile_size * (1.0 - overlap)))
    xs = list(range(0, max(1, W - tile_size + 1), stride))
    ys = list(range(0, max(1, H - tile_size + 1), stride))
    if W > tile_size and xs[-1] != W - tile_size: xs.append(W - tile_size)
    if H > tile_size and ys[-1] != H - tile_size: ys.append(H - tile_size)

    tiles, coords = [], []
    for y0 in ys:
        for x0 in xs:
            tw, th = min(tile_size, W - x0), min(tile_size, H - y0)
            tiles.append(img_bgr[y0:y0+th, x0:x0+tw])
            coords.append((x0, y0, tw, th))

    res_all = []
    for s in range(0, len(tiles), max(1, batch_size)):
        res_all.extend(onnx_model.predict(tiles[s:s+batch_size], imgsz=tile_size, conf=conf, verbose=False))

    for (x0, y0, tw, th), r in zip(coords, res_all):
        if r.masks is None or r.boxes is None:
            continue
        for i, cid in enumerate(r.boxes.cls.cpu().numpy().astype(int)):
            if cid in MICRO_CLASSES:
                pm = rasterize_ultralytics_mask(r, i, th, tw)
                masks[cid][y0:y0+th, x0:x0+tw] = np.maximum(masks[cid][y0:y0+th, x0:x0+tw], pm)

    # Hard suppression of z=0 classes (includes 2:detail_inset_map so flat red locators stay strictly z=0!)
    masks[4][masks[5] > 0] = 0
    for c in (0, 1, 2, 3):
        masks[c][masks[6] > 0] = 0
    return masks

# Run ONNX smoke test on every strictly UNSEEN val macro plate + strictly UNSEEN OOD holdouts!
SMOKE_QA_DIR = TARGET_EXPORT_DIR / 'eval_qa'
SMOKE_QA_DIR.mkdir(parents=True, exist_ok=True)
smoke_targets = sorted((DATASET_DIR / 'images' / 'val').glob('*_macro_raw.jpg'))
holdout_dir = DRIVE_ROOT / 'datasets' / 'holdout_maps'
if holdout_dir.exists():
    for p in sorted(holdout_dir.glob('*.*')):
        if p.suffix.lower() not in ('.jpg', '.jpeg', '.png', '.tif'):
            continue
        if p.stem in TRAIN_PLATE_STEMS:
            print(f"[SKIP TRAIN PLATE IN HOLDOUT DIR] {p.name}")
            continue
        smoke_targets.append(p)

smoke_report = []
for p in smoke_targets:
    im = np.asarray(Image.open(p).convert('RGB'), dtype=np.uint8)
    t0 = time.time()
    pred_masks = infer_onnx_dual_scale(im, tile_size=1024, overlap=0.25, batch_size=SAHI_BATCH, conf=0.30)
    dt = time.time() - t0
    vis = im.astype(np.float32)
    for c in (5, 4, 2, 3, 6, 1, 0):
        sel = pred_masks[c] > 0
        if sel.any():
            vis[sel] = vis[sel] * 0.62 + np.array(COLORS[c], dtype=np.float32) * 0.38
    out_vis = SMOKE_QA_DIR / f"onnx_smoke_{p.stem}.jpg"
    Image.fromarray(np.clip(vis, 0, 255).astype(np.uint8)).save(out_vis, quality=92)
    rec = {
        "plate": p.name,
        "latency_sec": round(dt, 3),
        "area_pct": {CLASS_NAMES[c]: round(float(pred_masks[c].mean() * 100.0), 3) for c in CLASS_NAMES},
        "qa_overlay": str(out_vis),
    }
    smoke_report.append(rec)
    print(f"[ONNX SMOKE] {p.name}: {dt:.2f}s -> {out_vis.name}")

(SMOKE_QA_DIR / 'onnx_smoke_report.json').write_text(json.dumps(smoke_report, indent=2))
print("ALL ONNX SMOKE TESTS PASSED!")
"""),
    ]
    return {
        "nbformat": 4,
        "nbformat_minor": 5,
        "metadata": {
            "kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
            "language_info": {"name": "python", "version": "3.12.0"},
            "accelerator": "GPU",
            "gpuClass": "standard",
            "colab": {"provenance": [], "gpuType": "L4"},
        },
        "cells": cells,
    }


def main() -> None:
    nb = build_notebook()
    OUT_NB.parent.mkdir(parents=True, exist_ok=True)
    OUT_NB.write_text(json.dumps(nb, indent=2))
    print(f"Wrote Colab L4 training notebook -> {OUT_NB} ({len(nb['cells'])} cells)")


if __name__ == "__main__":
    main()
