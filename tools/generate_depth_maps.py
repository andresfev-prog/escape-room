#!/usr/bin/env python3
"""
Local CPU-optimized Depth Map Generator for Google Flow Assets (Adjustment #4).
Uses Depth-Anything-V2-Small via Hugging Face transformers on CPU (no CUDA/GPU required)
and exports paired 8-bit grayscale *_depth.webp textures smoothed for WebGL2 Dubois 3D.

Usage:
  python3 -m venv venv && source venv/bin/activate
  pip install -r tools/requirements.txt
  python3 tools/generate_depth_maps.py \
    --input tools/raw_input \
    --output public/assets/cases/physics-blackout \
    --mode room
"""

from __future__ import annotations

import argparse
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

MODEL_ID = "depth-anything/Depth-Anything-V2-Small-hf"
SUPPORTED_EXTS = {".png", ".jpg", ".jpeg", ".webp"}


def load_depth_pipeline():
    import torch
    from transformers import pipeline

    torch.set_num_threads(max(1, torch.get_num_threads()))
    return pipeline(
        task="depth-estimation",
        model=MODEL_ID,
        device=-1,  # Strict CPU execution (no NVIDIA GPU required)
    )


def normalize_depth_array(
    depth_arr: np.ndarray,
    mode: str,
    feather_radius: float,
) -> Image.Image:
    arr = depth_arr.astype(np.float32)
    # Robust percentile clipping prevents isolated outlier pixels from flattening depth range
    p_low, p_high = np.percentile(arr, [2.0, 98.5])
    if p_high - p_low < 1e-5:
        norm = np.full_like(arr, 0.5)
    else:
        norm = np.clip((arr - p_low) / (p_high - p_low), 0.0, 1.0)

    if mode == "closeup":
        # Adjustment #2: Interactive front face anchored tightly at C0 = 0.50
        # (zero disparity for touch precision), while recessed cavities & walls recede (< 0.50).
        norm = np.clip(0.16 + norm * 0.36, 0.0, 0.53)
    elif mode == "jumpscare":
        # Push outstretched hands/visor strongly into [0.85..1.0] pop-out zone
        p_low_j, p_high_j = np.percentile(arr, [2.0, 96.0])
        if p_high_j - p_low_j > 1e-5:
            norm = np.clip((arr - p_low_j) / (p_high_j - p_low_j), 0.0, 1.0)
        norm = np.power(norm, 0.66)
    else:
        # Room exploration: balanced cinematic depth relief
        norm = np.power(norm, 0.90)

    img = Image.fromarray(np.round(norm * 255.0).astype(np.uint8), mode="L")
    if feather_radius > 0:
        img = img.filter(ImageFilter.GaussianBlur(radius=feather_radius))
    return img


def process_folder(
    input_dir: Path,
    output_dir: Path,
    mode: str,
    rgb_quality: int,
    depth_quality: int,
    feather: float,
) -> None:
    output_dir.mkdir(parents=True, exist_ok=True)
    files = sorted(
        p for p in input_dir.iterdir() if p.is_file() and p.suffix.lower() in SUPPORTED_EXTS
    )
    if not files:
        print(f"No images found in {input_dir}")
        return

    print(f"Loading {MODEL_ID} on CPU...")
    pipe = load_depth_pipeline()

    for img_path in files:
        stem = img_path.stem
        if stem.endswith("_depth"):
            continue
        base_name = stem[:-4] if stem.endswith("_rgb") else stem

        rgb_img = Image.open(img_path).convert("RGB")
        result = pipe(rgb_img)
        depth_pil: Image.Image = result["depth"]
        depth_pil = depth_pil.resize(rgb_img.size, Image.Resampling.BILINEAR)
        depth_out = normalize_depth_array(np.array(depth_pil), mode=mode, feather_radius=feather)

        rgb_dest = output_dir / f"{base_name}_rgb.webp"
        depth_dest = output_dir / f"{base_name}_depth.webp"

        rgb_img.save(rgb_dest, format="WEBP", quality=rgb_quality, method=6)
        depth_out.save(depth_dest, format="WEBP", quality=depth_quality, method=6)
        print(f"[OK] {img_path.name} -> {rgb_dest.name} + {depth_dest.name}")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Generate CPU Depth-Anything-V2-Small maps for Google Flow escape-room assets."
    )
    parser.add_argument("--input", type=Path, required=True, help="Directory of source images")
    parser.add_argument("--output", type=Path, required=True, help="Output directory for .webp pairs")
    parser.add_argument(
        "--mode",
        choices=["room", "closeup", "jumpscare"],
        default="room",
        help="Depth curve preset (room, closeup with C0=0.50 face, or jumpscare pop-out)",
    )
    parser.add_argument("--rgb-quality", type=int, default=84)
    parser.add_argument("--depth-quality", type=int, default=88)
    parser.add_argument("--feather", type=float, default=2.2, help="Edge-feathering blur radius")
    args = parser.parse_args()

    process_folder(
        input_dir=args.input,
        output_dir=args.output,
        mode=args.mode,
        rgb_quality=args.rgb_quality,
        depth_quality=args.depth_quality,
        feather=args.feather,
    )


if __name__ == "__main__":
    main()
