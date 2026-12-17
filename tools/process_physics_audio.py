#!/usr/bin/env python3
"""
Automated offline audio pipeline for Phase 1 (Physics: Blackout Protocol).
Trims dead silence, extracts tight SFX bursts (e.g., 05_spark short/long and
08_heavy_steps pair), normalizes levels, keeps stereo for 00_intro and 09_pass_by,
and outputs lightweight MP3 assets (< 1.5 MB total) into
public/assets/cases/physics-blackout/audio/.
"""

from __future__ import annotations

from pathlib import Path
import subprocess

STAGING_AUDIO = Path("assets_staging/physics-blackout/audio")
OUTPUT_AUDIO = Path("public/assets/cases/physics-blackout/audio")


def run_ffmpeg(args: list[str]) -> None:
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", *args]
    subprocess.run(cmd, check=True)


def main() -> None:
    OUTPUT_AUDIO.mkdir(parents=True, exist_ok=True)

    # 00_intro: Stereo cinematic bed for the ~17s Intro ONLY (never used during room exploration)
    run_ffmpeg([
        "-ss", "0.0", "-t", "18.5",
        "-i", str(STAGING_AUDIO / "00_intro.mp3"),
        "-af", "dynaudnorm=f=150:g=15:p=0.85,afade=t=in:st=0:d=0.25,afade=t=out:st=17.9:d=0.6",
        "-ac", "2", "-ar", "44100", "-b:a", "112k",
        str(OUTPUT_AUDIO / "00_intro.mp3"),
    ])

    # 01_ambience: Soft low-passed bunker ambience (tames sharp water-drip highs), seamless ~16.3s loop
    run_ffmpeg([
        "-ss", "1.5", "-t", "16.0", "-i", str(STAGING_AUDIO / "01_ambience.mp3"),
        "-ss", "0.0", "-t", "1.5", "-i", str(STAGING_AUDIO / "01_ambience.mp3"),
        "-filter_complex",
        (
            "[0:a][1:a]acrossfade=d=1.2:c1=tri:c2=tri,"
            "lowpass=f=1350,highpass=f=45,loudnorm=I=-20:TP=-3:LRA=9[out]"
        ),
        "-map", "[out]",
        "-ac", "1", "-ar", "44100", "-b:a", "96k",
        str(OUTPUT_AUDIO / "01_ambience.mp3"),
    ])

    # 02_door_move: Full heavy steel blast-door impact/movement (trimmed dead tail)
    run_ffmpeg([
        "-ss", "0.0", "-t", "1.30",
        "-i", str(STAGING_AUDIO / "02_door_move.wav"),
        "-af", "loudnorm=I=-15:TP=-1.5:LRA=7,afade=t=out:st=1.08:d=0.22",
        "-ac", "1", "-ar", "44100", "-b:a", "96k",
        str(OUTPUT_AUDIO / "02_door_move.mp3"),
    ])

    # 03_switch_click: Crisp mechanical industrial switch throw
    run_ffmpeg([
        "-ss", "0.0", "-t", "0.42",
        "-i", str(STAGING_AUDIO / "03_switch_click.wav"),
        "-af", "loudnorm=I=-16:TP=-1.5:LRA=7,afade=t=out:st=0.32:d=0.10",
        "-ac", "1", "-ar", "44100", "-b:a", "96k",
        str(OUTPUT_AUDIO / "03_switch_click.mp3"),
    ])

    # 04_paper: Physical paper rustle for Field Notes pickup/tab turn
    run_ffmpeg([
        "-ss", "0.0", "-t", "0.95",
        "-i", str(STAGING_AUDIO / "04_paper.mp3"),
        "-af", "loudnorm=I=-17:TP=-2:LRA=7,afade=t=out:st=0.80:d=0.15",
        "-ac", "1", "-ar", "44100", "-b:a", "96k",
        str(OUTPUT_AUDIO / "04_paper.mp3"),
    ])

    # 05_spark_long: ~0.90s intense electric short/overload arc burst
    run_ffmpeg([
        "-ss", "10.75", "-t", "0.90",
        "-i", str(STAGING_AUDIO / "05_spark.mp3"),
        "-af", "loudnorm=I=-15:TP=-1.5:LRA=7,afade=t=in:st=0:d=0.02,afade=t=out:st=0.74:d=0.16",
        "-ac", "1", "-ar", "44100", "-b:a", "96k",
        str(OUTPUT_AUDIO / "05_spark_long.mp3"),
    ])

    # 05_spark_short: ~0.35s brief electrical crackle for flickers & small sparks
    run_ffmpeg([
        "-ss", "0.95", "-t", "0.36",
        "-i", str(STAGING_AUDIO / "05_spark.mp3"),
        "-af", "loudnorm=I=-16:TP=-2:LRA=7,afade=t=in:st=0:d=0.015,afade=t=out:st=0.26:d=0.10",
        "-ac", "1", "-ar", "44100", "-b:a", "96k",
        str(OUTPUT_AUDIO / "05_spark_short.mp3"),
    ])

    # 06_metal_lock: Heavy iron weight clink / counterweight bolt lock & final release
    run_ffmpeg([
        "-ss", "0.0", "-t", "1.25",
        "-i", str(STAGING_AUDIO / "06_metal_lock.mp3"),
        "-af", "loudnorm=I=-15:TP=-1.5:LRA=7,afade=t=out:st=1.05:d=0.20",
        "-ac", "1", "-ar", "44100", "-b:a", "96k",
        str(OUTPUT_AUDIO / "06_metal_lock.mp3"),
    ])

    # 07_gas_mask_breath: ~7.6s deep gas-mask breathing loop (2 complete inhale/exhale cycles)
    run_ffmpeg([
        "-ss", "1.15", "-t", "7.60",
        "-i", str(STAGING_AUDIO / "07_gas_mask_breath.mp3"),
        "-af", "loudnorm=I=-17:TP=-2:LRA=9,afade=t=in:st=0:d=0.18,afade=t=out:st=7.25:d=0.35",
        "-ac", "1", "-ar", "44100", "-b:a", "96k",
        str(OUTPUT_AUDIO / "07_gas_mask_breath.mp3"),
    ])

    # 08_heavy_steps: ~3.9s rhythmic heavy boot steps (played fast in Intro chase, slow+LP for enemy approach)
    run_ffmpeg([
        "-ss", "1.30", "-t", "3.90",
        "-i", str(STAGING_AUDIO / "08_heavy_steps.mp3"),
        "-af", "loudnorm=I=-15:TP=-1.5:LRA=8,afade=t=in:st=0:d=0.05,afade=t=out:st=3.65:d=0.25",
        "-ac", "1", "-ar", "44100", "-b:a", "96k",
        str(OUTPUT_AUDIO / "08_heavy_steps.mp3"),
    ])

    # 08_steps_pair: Tight 2-step clip (~1.15s) paired with softened door move for room transitions
    run_ffmpeg([
        "-ss", "1.95", "-t", "1.15",
        "-i", str(STAGING_AUDIO / "08_heavy_steps.mp3"),
        "-af", "loudnorm=I=-17:TP=-2:LRA=8,afade=t=in:st=0:d=0.04,afade=t=out:st=0.95:d=0.20",
        "-ac", "1", "-ar", "44100", "-b:a", "96k",
        str(OUTPUT_AUDIO / "08_steps_pair.mp3"),
    ])

    # 09_pass_by: Stereo whoosh/presence sweep for darkened corridor passing event
    run_ffmpeg([
        "-ss", "0.10", "-t", "2.65",
        "-i", str(STAGING_AUDIO / "09_pass_by.mp3"),
        "-af", "loudnorm=I=-15:TP=-1.5:LRA=8,afade=t=in:st=0:d=0.08,afade=t=out:st=2.35:d=0.30",
        "-ac", "2", "-ar", "44100", "-b:a", "128k",
        str(OUTPUT_AUDIO / "09_pass_by.mp3"),
    ])

    # 10_jumpscare: Deep low-end roar capped safely for school headphones (no shrill screech)
    run_ffmpeg([
        "-ss", "0.0", "-t", "2.40",
        "-i", str(STAGING_AUDIO / "10_jumpscare.mp3"),
        "-af", "lowpass=f=4800,loudnorm=I=-14:TP=-1.5:LRA=7,afade=t=out:st=1.95:d=0.45",
        "-ac", "1", "-ar", "44100", "-b:a", "112k",
        str(OUTPUT_AUDIO / "10_jumpscare.mp3"),
    ])

    total_bytes = 0
    for f in sorted(OUTPUT_AUDIO.glob("*.mp3")):
        sz = f.stat().st_size
        total_bytes += sz
        dur = subprocess.check_output([
            "ffprobe", "-v", "error", "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1", str(f),
        ]).decode().strip()
        print(f"[AUDIO] {f.name:24s} {float(dur):5.2f}s  {sz // 1024:4d} KB")

    print(f"\nDONE! Total audio size: {total_bytes / 1024:.1f} KB ({total_bytes / (1024*1024):.2f} MB)")


if __name__ == "__main__":
    main()
