#!/usr/bin/env python3
"""
Automated asset pipeline for Phase 2 (Biology: EXP-02 // BIO-CONTAINMENT C2 - The Dormant Strain).
Converts normalized 16:9 JPGs in assets_staging/biology-outbreak/ into optimized WebP RGB textures,
CPU Depth-Anything-V2-Small depth maps, and clean edge-decontaminated alpha cutouts in
public/assets/cases/biology-outbreak/, matching Phase 1 (Physics) compression and conventions.
"""

from __future__ import annotations

from pathlib import Path
import numpy as np
from PIL import Image, ImageOps
from scipy import ndimage

from generate_depth_maps import load_depth_pipeline, normalize_depth_array

STAGING_DIR = Path("assets_staging/biology-outbreak")
OUTPUT_DIR = Path("public/assets/cases/biology-outbreak")

RGB_QUALITY = 84
DEPTH_QUALITY = 88
ALPHA_QUALITY = 86


def resize_cover(img: Image.Image, target_w: int, target_h: int) -> Image.Image:
    """High-quality LANCZOS cover-fit resize preserving natural 16:9 geometry (no stretch)."""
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

    near_solid = ndimage.binary_dilation(solid, iterations=band_px + 2)
    fix_mask = semi & near_solid
    if not np.any(fix_mask):
        return rgb

    _, indices = ndimage.distance_transform_edt(~solid, return_indices=True)
    nearest_rgb = rgb[indices[0], indices[1]]

    out = rgb.copy()
    blend = np.clip((0.94 - alpha[fix_mask]) / 0.94, 0.0, 1.0)[:, None]
    out[fix_mask] = rgb[fix_mask] * (1.0 - blend * 0.85) + nearest_rgb[fix_mask] * (blend * 0.85)
    return out


def smoothstep(edge0: float, edge1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - edge0) / max(1e-6, edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def keep_lit_creature_component(mask: np.ndarray, max_ch: np.ndarray) -> np.ndarray:
    """
    Keeps only the dominant connected component with real foreground luminance
    (mean max_ch > 18), cleanly rejecting any pitch-black corner depth hallucinations.
    """
    labeled, num = ndimage.label(mask)
    if num == 0:
        return mask
    best_label = 0
    best_score = -1.0
    for lbl in range(1, num + 1):
        comp = labeled == lbl
        area = int(comp.sum())
        if area < 500:
            continue
        mean_luma = float(max_ch[comp].mean())
        if mean_luma < 18.0:
            continue
        score = area * mean_luma
        if score > best_score:
            best_score = score
            best_label = lbl
    if best_label == 0:
        return mask
    return labeled == best_label


def extract_enemy_stalk_alpha(
    src_path: Path,
    pipe,
    target_size: tuple[int, int] = (1024, 1536),
) -> Image.Image:
    """
    Processes bio_09a / bio_09b: uses Depth-Anything-V2-Small anatomical silhouette
    filtered by foreground luminance (eliminating black corner depth hallucinations
    while keeping dark inner-thigh/rib shadows 100% solid) + rim-light refinement
    + RGB edge decontamination, framed cleanly centered at 2:3.
    """
    img = Image.open(src_path).convert("RGB")
    rgb = np.asarray(img, dtype=np.float32)
    h, w, _ = rgb.shape
    max_ch = rgb.max(axis=2)

    d_pil = pipe(img)["depth"].resize((w, h), Image.Resampling.BILINEAR)
    d = np.asarray(d_pil, dtype=np.float32)
    d = (d - d.min()) / max(1e-5, d.max() - d.min())

    # Isolate Specimen C2's full anatomical silhouette from neural depth (rejects pitch-black corners)
    raw_solid = d >= 0.44
    creature = keep_lit_creature_component(raw_solid, max_ch)
    creature = ndimage.binary_fill_holes(creature)

    # Trim dark JPEG ringing halo just outside bright skin while protecting shadowed interior
    near_creature = ndimage.binary_dilation(creature, iterations=18)
    deep_interior = ndimage.binary_erosion(creature, iterations=6)

    depth_alpha = smoothstep(0.36, 0.50, d)
    luma_gate = smoothstep(8.0, 28.0, max_ch)
    alpha = np.where(
        deep_interior,
        1.0,
        np.where(near_creature, depth_alpha * np.maximum(luma_gate, smoothstep(0.47, 0.55, d)), 0.0),
    )
    # Remove any faint dark halo strictly outside illuminated skin along top/outer crown
    outer_ring = near_creature & (~deep_interior)
    alpha[outer_ring & (max_ch <= 11.0)] = 0.0
    alpha = ndimage.gaussian_filter(alpha, sigma=0.75)
    alpha[~near_creature] = 0.0
    alpha[deep_interior] = 1.0

    clean_rgb = decontaminate_edge_rgb(rgb, alpha, band_px=4)
    rgba_arr = np.dstack([
        np.clip(np.round(clean_rgb), 0, 255).astype(np.uint8),
        np.clip(np.round(alpha * 255.0), 0, 255).astype(np.uint8),
    ])
    rgba = Image.fromarray(rgba_arr, mode="RGBA")

    # Tightly frame centered on Specimen C2 at exact 2:3 with ~8% top headroom
    ys, xs = np.where(alpha > 0.15)
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    fig_w = x1 - x0
    fig_h = y1 - y0

    desired_h = int(round(fig_h / 0.90))
    desired_w = max(int(round(desired_h * (2.0 / 3.0))), int(round(fig_w * 1.16)))
    desired_h = int(round(desired_w * 1.5))

    cropped = rgba.crop((x0, y0, x1, y1))
    framed = Image.new("RGBA", (desired_w, desired_h), (0, 0, 0, 0))
    paste_x = (desired_w - cropped.width) // 2
    paste_y = desired_h - cropped.height
    framed.paste(cropped, (paste_x, paste_y), cropped)

    return framed.resize(target_size, Image.Resampling.LANCZOS)


def extract_enemy_pass_alpha(
    src_path: Path,
    pipe,
    target_size: tuple[int, int] = (1920, 1080),
) -> Image.Image:
    """
    Processes bio_10_enemy_pass (1920x1080): uses Depth-Anything-V2-Small silhouette
    filtered by foreground luminance (100% solid rear leg/body, zero corner artifacts)
    plus soft luminance-driven alpha for the trailing motion droplets.
    """
    img = resize_cover(Image.open(src_path), target_size[0], target_size[1])
    w, h = img.size
    rgb = np.asarray(img, dtype=np.float32)
    max_ch = rgb.max(axis=2)

    d_pil = pipe(img)["depth"].resize((w, h), Image.Resampling.BILINEAR)
    d = np.asarray(d_pil, dtype=np.float32)
    d = (d - d.min()) / max(1e-5, d.max() - d.min())

    # Isolate Specimen C2's full solid silhouette (rejects all pitch-black corner triangles!)
    raw_solid = d >= 0.31
    body_solid = keep_lit_creature_component(raw_solid, max_ch)
    body_solid = ndimage.binary_fill_holes(body_solid)
    deep_interior = ndimage.binary_erosion(body_solid, iterations=5)
    near_body_tight = ndimage.binary_dilation(body_solid, iterations=14)

    depth_alpha = smoothstep(0.24, 0.34, d)
    luma_edge = smoothstep(8.0, 26.0, max_ch)
    body_alpha = np.where(
        deep_interior,
        1.0,
        np.where(near_body_tight, depth_alpha * np.maximum(luma_edge, smoothstep(0.33, 0.40, d)), 0.0),
    )
    outer_ring = near_body_tight & (~deep_interior)
    body_alpha[outer_ring & (max_ch <= 10.0)] = 0.0

    # Preserve genuine trailing water-droplet streaks behind Specimen C2
    trail_zone_bounds = ndimage.binary_dilation(body_solid, iterations=170)
    trail_alpha = np.where(trail_zone_bounds, smoothstep(14.0, 56.0, max_ch) * 0.80, 0.0)

    alpha = np.maximum(body_alpha, trail_alpha)
    alpha = ndimage.gaussian_filter(alpha, sigma=0.7)
    alpha[(~deep_interior) & (max_ch <= 8.0)] = 0.0
    alpha[deep_interior] = 1.0

    clean_rgb = rgb.copy()
    trail_zone = (~body_solid) & (alpha > 0.02) & (alpha < 0.85)
    boost = np.minimum(1.0 / np.maximum(alpha[trail_zone], 0.35), 2.0)
    clean_rgb[trail_zone] = np.clip(rgb[trail_zone] * boost[:, None], 0.0, 255.0)
    clean_rgb = decontaminate_edge_rgb(clean_rgb, np.where(body_solid, alpha, 0.0), band_px=4)

    rgba_arr = np.dstack([
        np.clip(np.round(clean_rgb), 0, 255).astype(np.uint8),
        np.clip(np.round(alpha * 255.0), 0, 255).astype(np.uint8),
    ])
    return Image.fromarray(rgba_arr, mode="RGBA")


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser(description="Process Phase 2 Biology assets into WebP + depth + alpha cutouts.")
    parser.add_argument("--alpha-only", action="store_true", help="Only regenerate the 3 Specimen C2 alpha cutouts.")
    args = parser.parse_args()

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    # All 18 scene/depth pairs are native 16:9 (1920x1080) — zero vertical cropping
    depth_jobs = [
        ("bio_01_lobby.jpg", "bio_01_lobby", 1920, 1080, "room", 2.2),
        ("bio_02a_room1_airlock_suit.jpg", "bio_02a_room1_airlock_suit", 1920, 1080, "room", 2.2),
        ("bio_02b_room1_airlock_nosuit.jpg", "bio_02b_room1_airlock_nosuit", 1920, 1080, "room", 2.2),
        ("bio_03_room2_wetlab.jpg", "bio_03_room2_wetlab", 1920, 1080, "room", 2.2),
        ("bio_04_room3_genetics.jpg", "bio_04_room3_genetics", 1920, 1080, "room", 2.2),
        ("bio_05_room4_microlab.jpg", "bio_05_room4_microlab", 1920, 1080, "room", 2.2),
        ("bio_06_closeup_osmosis.jpg", "bio_06_closeup_osmosis", 1920, 1080, "closeup", 2.0),
        ("bio_07_closeup_dna.jpg", "bio_07_closeup_dna", 1920, 1080, "closeup", 2.0),
        ("bio_08_closeup_antibiotic.jpg", "bio_08_closeup_antibiotic", 1920, 1080, "closeup", 2.0),
        ("bio_17_closeup_ventpurge.jpg", "bio_17_closeup_ventpurge", 1920, 1080, "closeup", 2.0),
        ("bio_11_jumpscare_01.jpg", "bio_11_jumpscare_01", 1920, 1080, "jumpscare", 2.0),
        ("bio_12_jumpscare_02.jpg", "bio_12_jumpscare_02", 1920, 1080, "jumpscare", 2.0),
        ("bio_13_intro_01.jpg", "bio_13_intro_01", 1920, 1080, "room", 2.2),
        ("bio_14_intro_02.jpg", "bio_14_intro_02", 1920, 1080, "room", 2.2),
        ("bio_15_intro_03.jpg", "bio_15_intro_03", 1920, 1080, "room", 2.2),
        ("bio_16a_ending_unlocked.jpg", "bio_16a_ending_unlocked", 1920, 1080, "room", 2.2),
        ("bio_16b_ending_press_button.jpg", "bio_16b_ending_press_button", 1920, 1080, "room", 2.2),
        ("bio_16c_ending_escape.jpg", "bio_16c_ending_escape", 1920, 1080, "room", 2.2),
    ]

    print("Loading Depth-Anything-V2-Small on CPU...")
    pipe = load_depth_pipeline()

    if not args.alpha_only:
        active_depth_jobs = [job for job in depth_jobs if (STAGING_DIR / job[0]).exists()]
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
                f"[DEPTH] {src_name} -> {rgb_dest.name} ({rgb_dest.stat().st_size // 1024} KB) "
                f"+ {depth_dest.name} ({depth_dest.stat().st_size // 1024} KB) "
                f"[min={d_arr.min():.2f}, p50={np.median(d_arr):.2f}, p95={np.percentile(d_arr, 95):.2f}, max={d_arr.max():.2f}]"
            )

    alpha_specs = [
        ("bio_09a_enemy_stalk.jpg", "bio_09a_enemy_stalk.webp", lambda p: extract_enemy_stalk_alpha(p, pipe, (1024, 1536))),
        ("bio_09b_enemy_stalk_alt.jpg", "bio_09b_enemy_stalk_alt.webp", lambda p: extract_enemy_stalk_alpha(p, pipe, (1024, 1536))),
        ("bio_10_enemy_pass.jpg", "bio_10_enemy_pass.webp", lambda p: extract_enemy_pass_alpha(p, pipe, (1920, 1080))),
    ]
    active_alpha_specs = [spec for spec in alpha_specs if (STAGING_DIR / spec[0]).exists()]

    for src_name, dest_name, fn in active_alpha_specs:
        src_path = STAGING_DIR / src_name
        out_img = fn(src_path)
        dest_path = OUTPUT_DIR / dest_name
        out_img.save(dest_path, format="WEBP", quality=ALPHA_QUALITY, alpha_quality=92, method=6)
        print(
            f"[ALPHA] {src_name} -> {dest_path.name} "
            f"({out_img.width}x{out_img.height}, {dest_path.stat().st_size // 1024} KB)"
        )

    all_webp = sorted(OUTPUT_DIR.glob("*.webp"))
    total_bytes = sum(p.stat().st_size for p in all_webp)
    print(f"\nDONE! Total Biology output size: {total_bytes / (1024 * 1024):.2f} MB across {len(all_webp)} WebP files.")


if __name__ == "__main__":
    main()
