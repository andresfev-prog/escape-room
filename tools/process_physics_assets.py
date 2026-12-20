#!/usr/bin/env python3
"""
Automated asset pipeline for Phase 1 (Physics: Blackout Protocol).
Converts staged Google Flow JPGs (1.jpg..15.jpg) into optimized WebP RGB textures,
CPU Depth-Anything-V2-Small depth maps, and clean edge-decontaminated alpha cutouts.
"""

from __future__ import annotations

from pathlib import Path
import numpy as np
from PIL import Image, ImageOps
from scipy import ndimage

from generate_depth_maps import load_depth_pipeline, normalize_depth_array

STAGING_DIR = Path("assets_staging/physics-blackout")
OUTPUT_DIR = Path("public/assets/cases/physics-blackout")

RGB_QUALITY = 84
DEPTH_QUALITY = 88
ALPHA_QUALITY = 86


def resize_cover(img: Image.Image, target_w: int, target_h: int) -> Image.Image:
    """High-quality LANCZOS cover-fit resize preserving natural geometry (no stretch)."""
    return ImageOps.fit(
        img.convert("RGB"),
        (target_w, target_h),
        method=Image.Resampling.LANCZOS,
        centering=(0.5, 0.5),
    )


def decontaminate_edge_rgb(rgb: np.ndarray, alpha: np.ndarray, band_px: int = 3) -> np.ndarray:
    """
    Replaces dark background bleed on semi-transparent perimeter pixels with nearest
    opaque interior foreground RGB colors so alpha edges have ZERO dark halo.
    """
    solid = alpha >= 0.94
    semi = (alpha > 0.01) & (~solid)
    if not np.any(semi) or not np.any(solid):
        return rgb

    # Dilate solid mask outward by band_px to limit work to edge fringe
    near_solid = ndimage.binary_dilation(solid, iterations=band_px + 2)
    fix_mask = semi & near_solid
    if not np.any(fix_mask):
        return rgb

    # Nearest-neighbor Euclidean distance transform gives exact nearest opaque pixel
    _, indices = ndimage.distance_transform_edt(~solid, return_indices=True)
    nearest_rgb = rgb[indices[0], indices[1]]

    out = rgb.copy()
    # Blend toward pure interior color proportionally to how dark/transparent the edge is
    blend = np.clip((0.94 - alpha[fix_mask]) / 0.94, 0.0, 1.0)[:, None]
    out[fix_mask] = rgb[fix_mask] * (1.0 - blend * 0.85) + nearest_rgb[fix_mask] * (blend * 0.85)
    return out


def extract_clue_alpha(
    src_path: Path,
    target_size: tuple[int, int],
    has_clip_hole: bool = False,
    pad_ratio: float = 0.04,
) -> Image.Image:
    """
    Removes pitch-black #000000 backdrop around physical paper/blueprint/logcard clues
    using exterior flood-fill (protecting dark interior shadows/rusted metal) plus
    soft anti-aliased alpha feathering and RGB edge decontamination.
    """
    img = Image.open(src_path).convert("RGB")
    rgb = np.asarray(img, dtype=np.float32)
    h, w, _ = rgb.shape
    max_ch = rgb.max(axis=2)

    # Pure-black background candidate mask (generous enough to catch JPEG compression ringing)
    bg_cand = max_ch <= 24.0

    # Connected components of dark pixels
    labeled, _ = ndimage.label(bg_cand)

    # Identify exterior background labels touching any image border
    border_labels = set()
    border_labels.update(np.unique(labeled[0, :]).tolist())
    border_labels.update(np.unique(labeled[-1, :]).tolist())
    border_labels.update(np.unique(labeled[:, 0]).tolist())
    border_labels.update(np.unique(labeled[:, -1]).tolist())
    border_labels.discard(0)

    exterior_bg = np.isin(labeled, list(border_labels))

    if has_clip_hole:
        # For 11.jpg (binder clip): remove pure-black hole strictly inside wire handle
        # located in the top 22% of the image (above the paper body).
        top_zone = np.zeros_like(bg_cand)
        top_zone[: int(h * 0.20), int(w * 0.35) : int(w * 0.65)] = True
        inner_black = (max_ch <= 16.0) & top_zone & (~exterior_bg)
        hole_labels, num_holes = ndimage.label(inner_black)
        for lbl in range(1, num_holes + 1):
            comp = hole_labels == lbl
            if comp.sum() > 1200:  # Wire loop opening is large; tiny dark clip scratches stay solid
                exterior_bg |= comp

    # Soft distance-based anti-aliased edge ramp + subtle luminance ramp right at boundary
    fg_hard = ~exterior_bg
    # Erode 1px into object so dark JPEG anti-alias pixel becomes smoothly feathered
    fg_inner = ndimage.binary_erosion(fg_hard, iterations=1)
    edge_zone = fg_hard & (~fg_inner)

    alpha = fg_hard.astype(np.float32)
    # In the 1-2px edge zone, modulate alpha by brightness so jagged paper fibers stay natural
    alpha[edge_zone] = np.clip((max_ch[edge_zone] - 12.0) / 52.0, 0.0, 1.0)
    # Light 0.7px Gaussian smoothing on alpha for silky anti-aliasing
    alpha = ndimage.gaussian_filter(alpha, sigma=0.7)
    alpha[exterior_bg] = np.minimum(alpha[exterior_bg], 0.0)
    alpha[ndimage.binary_erosion(fg_hard, iterations=3)] = 1.0

    clean_rgb = decontaminate_edge_rgb(rgb, alpha, band_px=4)

    rgba_arr = np.dstack([
        np.clip(np.round(clean_rgb), 0, 255).astype(np.uint8),
        np.clip(np.round(alpha * 255.0), 0, 255).astype(np.uint8),
    ])
    rgba = Image.fromarray(rgba_arr, mode="RGBA")

    # Trim excessive empty border and center cleanly inside exact target canvas with breathing margin
    bbox = rgba.getchannel("A").point(lambda p: 255 if p > 8 else 0).getbbox()
    if bbox:
        rgba = rgba.crop(bbox)

    tw, th = target_size
    avail_w = int(round(tw * (1.0 - 2.0 * pad_ratio)))
    avail_h = int(round(th * (1.0 - 2.0 * pad_ratio)))
    scale = min(avail_w / rgba.width, avail_h / rgba.height)
    new_w = max(1, int(round(rgba.width * scale)))
    new_h = max(1, int(round(rgba.height * scale)))
    resized = rgba.resize((new_w, new_h), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    offset_x = (tw - new_w) // 2
    offset_y = (th - new_h) // 2
    canvas.paste(resized, (offset_x, offset_y), resized)
    return canvas


def smoothstep(edge0: float, edge1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - edge0) / max(1e-6, edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def extract_enemy_stalk_alpha(
    src_path: Path,
    pipe,
    target_size: tuple[int, int] = (1024, 1536),
) -> Image.Image:
    """
    Processes 14.jpg: uses Depth-Anything-V2-Small silhouette + rim-light refinement
    so the dark charred hazmat suit stays 100% opaque while exterior black margins
    and gaps between arms/torso become cleanly transparent with zero dark halo.
    """
    img = Image.open(src_path).convert("RGB")
    rgb = np.asarray(img, dtype=np.float32)
    h, w, _ = rgb.shape
    max_ch = rgb.max(axis=2)

    # Neural depth silhouette cleanly isolates the entire dark figure from the black backdrop
    d_pil = pipe(img)["depth"].resize((w, h), Image.Resampling.BILINEAR)
    d = np.asarray(d_pil, dtype=np.float32)
    d = (d - d.min()) / max(1e-5, d.max() - d.min())

    # Solid figure core from depth (> 0.48 is strictly inside the person)
    body_solid = d >= 0.48
    # Shrink slightly to protect interior from edge refinement, then feather boundary
    deep_interior = ndimage.binary_erosion(body_solid, iterations=5)

    # Smooth depth ramp across silhouette perimeter
    depth_alpha = smoothstep(0.34, 0.50, d)
    # In the narrow outer rim band, gate dark pure-black fringe pixels out while keeping rim-light
    luma_gate = smoothstep(4.0, 26.0, max_ch)
    alpha = np.where(deep_interior, 1.0, depth_alpha * np.maximum(luma_gate, smoothstep(0.46, 0.54, d)))
    alpha = ndimage.gaussian_filter(alpha, sigma=0.75)
    alpha[d < 0.26] = 0.0
    alpha[deep_interior] = 1.0

    clean_rgb = decontaminate_edge_rgb(rgb, alpha, band_px=4)
    rgba_arr = np.dstack([
        np.clip(np.round(clean_rgb), 0, 255).astype(np.uint8),
        np.clip(np.round(alpha * 255.0), 0, 255).astype(np.uint8),
    ])
    rgba = Image.fromarray(rgba_arr, mode="RGBA")

    # Frame cleanly at exact 2:3 centered on the figure without clipping gloved hands
    a_mask = rgba.getchannel("A").point(lambda p: 255 if p > 12 else 0)
    bbox = a_mask.getbbox()
    assert bbox is not None
    x0, _, x1, _ = bbox
    fig_w = x1 - x0
    cx = (x0 + x1) // 2

    crop_w = max(int(round(h * (2 / 3))), fig_w + 56)
    crop_h = int(round(crop_w * 1.5))

    framed = Image.new("RGBA", (crop_w, crop_h), (0, 0, 0, 0))
    src_left = max(0, cx - crop_w // 2)
    src_right = min(w, src_left + crop_w)
    cropped = rgba.crop((src_left, 0, src_right, h))
    paste_x = (crop_w - cropped.width) // 2
    paste_y = crop_h - cropped.height
    framed.paste(cropped, (paste_x, paste_y), cropped)

    return framed.resize(target_size, Image.Resampling.LANCZOS)


def extract_enemy_pass_alpha(
    src_path: Path,
    pipe,
    target_size: tuple[int, int] = (1920, 1080),
) -> Image.Image:
    """
    Processes 15.jpg (1920x1080): combines neural depth silhouette (100% solid suit body)
    with soft luminance-driven alpha for the horizontal motion-blur streaks.
    """
    img = resize_cover(Image.open(src_path), target_size[0], target_size[1])
    w, h = img.size
    rgb = np.asarray(img, dtype=np.float32)
    max_ch = rgb.max(axis=2)

    d_pil = pipe(img)["depth"].resize((w, h), Image.Resampling.BILINEAR)
    d = np.asarray(d_pil, dtype=np.float32)
    d = (d - d.min()) / max(1e-5, d.max() - d.min())

    # 1. Neural solid body mask (including receding rear forearm & backpack > 0.30; backdrop < 0.20)
    body_solid = d >= 0.31
    deep_interior = ndimage.binary_erosion(body_solid, iterations=4)
    depth_alpha = smoothstep(0.21, 0.32, d)
    luma_edge = smoothstep(5.0, 24.0, max_ch)
    body_alpha = np.where(deep_interior, 1.0, depth_alpha * np.maximum(luma_edge, smoothstep(0.30, 0.36, d)))

    # 2. Horizontal motion-blur trails outside the solid body: soft smooth fade to 0
    trail_alpha = smoothstep(6.0, 56.0, max_ch) * 0.85

    alpha = np.maximum(body_alpha, trail_alpha)
    alpha = ndimage.gaussian_filter(alpha, sigma=0.7)
    alpha[(d < 0.19) & (max_ch <= 5.0)] = 0.0
    alpha[deep_interior] = 1.0

    # Decontaminate hard body edges while preserving soft motion-blur streak tones
    clean_rgb = rgb.copy()
    trail_zone = (~body_solid) & (alpha > 0.02) & (alpha < 0.85)
    boost = np.minimum(1.0 / np.maximum(alpha[trail_zone], 0.35), 2.0)
    clean_rgb[trail_zone] = np.clip(rgb[trail_zone] * boost[:, None], 0.0, 255.0)
    clean_rgb = decontaminate_edge_rgb(clean_rgb, np.where(body_solid, alpha, 0.0), band_px=3)

    rgba_arr = np.dstack([
        np.clip(np.round(clean_rgb), 0, 255).astype(np.uint8),
        np.clip(np.round(alpha * 255.0), 0, 255).astype(np.uint8),
    ])
    return Image.fromarray(rgba_arr, mode="RGBA")


def main() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    # Depth-pair jobs: (source_num, output_base, width, height, depth_mode, feather)
    depth_jobs = [
        ("1.jpg", "lobby_keyart", 1920, 1080, "room", 2.2),
        ("2.jpg", "room1_airlock", 2560, 1080, "room", 2.2),
        ("3.jpg", "room2_genbay", 2560, 1080, "room", 2.2),
        ("4.jpg", "room3_workshop", 2560, 1080, "room", 2.2),
        ("5.jpg", "room4_office", 2560, 1080, "room", 2.2),
        ("6.jpg", "closeup_breaker_panel", 1920, 1080, "closeup", 2.0),
        ("7.jpg", "closeup_fuse_console", 1920, 1080, "closeup", 2.0),
        ("8.jpg", "closeup_counterweight", 1920, 1080, "closeup", 2.0),
        ("12.jpg", "enemy_jumpscare_01", 1920, 1080, "jumpscare", 2.0),
        ("13.jpg", "enemy_jumpscare_02", 1920, 1080, "jumpscare", 2.0),
        ("16.jpg", "ending_escape", 1920, 1080, "room", 2.2),
        ("intro_01.jpg", "intro_01", 1920, 1080, "room", 2.2),
        ("intro_02.jpg", "intro_02", 1920, 1080, "room", 2.2),
        ("intro_03.jpg", "intro_03", 1920, 1080, "room", 2.2),
    ]

    active_depth_jobs = [job for job in depth_jobs if (STAGING_DIR / job[0]).exists()]
    alpha_specs = [
        ("9.jpg", "clue_paper_torn_01.webp", lambda p: extract_clue_alpha(p, (1200, 1500), has_clip_hole=False, pad_ratio=0.04)),
        ("10.jpg", "clue_blueprint_02.webp", lambda p: extract_clue_alpha(p, (1600, 1200), has_clip_hole=False, pad_ratio=0.035)),
        ("11.jpg", "clue_logcard_03.webp", lambda p: extract_clue_alpha(p, (1200, 1500), has_clip_hole=True, pad_ratio=0.035)),
        ("14.jpg", "enemy_stalk_silhouette.webp", lambda p: extract_enemy_stalk_alpha(p, pipe, (1024, 1536))),
        ("15.jpg", "enemy_pass_shadow.webp", lambda p: extract_enemy_pass_alpha(p, pipe, (1920, 1080))),
    ]
    active_alpha_specs = [spec for spec in alpha_specs if (STAGING_DIR / spec[0]).exists()]

    print(f"Loading Depth-Anything-V2-Small on CPU ({len(active_depth_jobs)} depth jobs, {len(active_alpha_specs)} alpha jobs)...")
    pipe = load_depth_pipeline()

    for src_name, base, w, h, mode, feather in active_depth_jobs:
        src_path = STAGING_DIR / src_name
        rgb_img = resize_cover(Image.open(src_path), w, h)
        result = pipe(rgb_img)
        depth_pil: Image.Image = result["depth"].resize((w, h), Image.Resampling.BILINEAR)
        depth_out = normalize_depth_array(np.asarray(depth_pil), mode=mode, feather_radius=feather)

        rgb_dest = OUTPUT_DIR / f"{base}_rgb.webp"
        depth_dest = OUTPUT_DIR / f"{base}_depth.webp"
        rgb_img.save(rgb_dest, format="WEBP", quality=RGB_QUALITY, method=6)
        depth_out.save(depth_dest, format="WEBP", quality=DEPTH_QUALITY, method=6)

        d_arr = np.asarray(depth_out, dtype=np.float32) / 255.0
        print(
            f"[DEPTH] {src_name} -> {rgb_dest.name} ({rgb_dest.stat().st_size//1024} KB) "
            f"+ {depth_dest.name} ({depth_dest.stat().st_size//1024} KB) "
            f"[min={d_arr.min():.2f}, p50={np.median(d_arr):.2f}, p95={np.percentile(d_arr,95):.2f}, max={d_arr.max():.2f}]"
        )

    for src_name, dest_name, fn in active_alpha_specs:
        src_path = STAGING_DIR / src_name
        out_img = fn(src_path)
        dest_path = OUTPUT_DIR / dest_name
        out_img.save(dest_path, format="WEBP", quality=ALPHA_QUALITY, alpha_quality=92, method=6)
        print(
            f"[ALPHA] {src_name} -> {dest_path.name} "
            f"({out_img.width}x{out_img.height}, {dest_path.stat().st_size//1024} KB)"
        )

    total_bytes = sum(p.stat().st_size for p in OUTPUT_DIR.glob("*.webp"))
    print(f"\nDONE! Total output size: {total_bytes / (1024 * 1024):.2f} MB across {len(list(OUTPUT_DIR.glob('*.webp')))} files.")


if __name__ == "__main__":
    main()
