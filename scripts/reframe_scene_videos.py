"""Reframe existing GAP3D web exports without altering predictions or geometry.

This is a one-time migration of the original 1920x1080 four-panel exports.
The fixed crops were checked against every frame in both supplied scenes.
Only white margins and old layout labels are removed. Camera images, predicted
occupancy, plane wireframes, gray voxel context, and height colors are retained.
No recoloring, interpolation in time, or synthesized scene content is used.

Usage: python scripts/reframe_scene_videos.py INPUT_SCENE_ROOT OUTPUT_SCENE_ROOT
Requires numpy, Pillow, ffmpeg, and ffprobe.
"""
from pathlib import Path
import argparse
import json
import subprocess

import numpy as np
from PIL import Image, ImageDraw, ImageFont

FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
INK = (28, 38, 48)
MUTED = (97, 107, 117)
PLANE_COLORS = ["#2d8f63", "#347fc1", "#ce9529", "#cc5053"]
# Shared across all frames and both scenes: the video never pans or zooms.
OCCUPANCY_CROP = (48, 656, 912, 1055)
PLANE_CROP = (1168, 160, 1718, 516)
HEIGHT_CROP = (976, 780, 1888, 1023)
CAMERA_COLUMNS = [(16, 322), (326, 633), (637, 943)]
CAMERA_ROWS = [(45, 218), (222, 395)]


def label(draw, xy, value, size=26, bold=False, fill=INK, anchor=None):
    draw.text(xy, value, font=ImageFont.truetype(BOLD if bold else FONT, size),
              fill=fill, anchor=anchor)


def contain(canvas, source, box):
    x, y, width, height = box
    scale = min(width / source.width, height / source.height)
    size = (round(source.width * scale), round(source.height * scale))
    image = source.resize(size, Image.Resampling.LANCZOS)
    canvas.paste(image, (x + (width - size[0]) // 2,
                        y + (height - size[1]) // 2))


def compose_main(source, scene):
    out = Image.new("RGB", (1920, 900), "white")
    d = ImageDraw.Draw(out)
    label(d, (20, 9), "Surround-view images", 24, True)
    label(d, (1900, 11), scene, 22, fill=MUTED, anchor="ra")
    for row, (y0, y1) in enumerate(CAMERA_ROWS):
        for col, (x0, x1) in enumerate(CAMERA_COLUMNS):
            i = row * 3 + col
            contain(out, source.crop((x0, y0, x1, y1)),
                    (20 + i * 314, 45, 310, 175))
    label(d, (24, 254), "Semantic occupancy", 30, True)
    label(d, (990, 254), "Adaptive planes", 30, True)
    contain(out, source.crop(OCCUPANCY_CROP), (16, 300, 928, 530))
    contain(out, source.crop(PLANE_CROP), (984, 296, 920, 550))
    for k, color in enumerate(PLANE_COLORS):
        x = 1002 + k * 213
        d.line((x, 859, x + 34, 859), fill=color, width=3)
        label(d, (x + 45, 844), f"Plane {k + 1}", 22)
    label(d, (24, 851), "GAP3D prediction", 22, fill=MUTED)
    return out


def compose_heights(source, scene):
    out = Image.new("RGB", (1280, 400), "white")
    d = ImageDraw.Draw(out)
    label(d, (24, 10), "Learned plane heights", 23, True)
    label(d, (1256, 12), scene, 20, fill=MUTED, anchor="ra")
    contain(out, source.crop(HEIGHT_CROP), (20, 43, 1240, 328))
    label(d, (640, 374), "Height (m; log color scale)", 18,
          fill=MUTED, anchor="ma")
    return out


def video_writer(path, size, fps):
    return subprocess.Popen([
        "ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{size[0]}x{size[1]}", "-r", str(fps), "-i", "pipe:0",
        "-an", "-c:v", "libx264", "-preset", "slow", "-crf", "22",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-threads", "2", str(path)
    ], stdin=subprocess.PIPE)


def process(input_root, output_root, scene):
    src_dir = input_root / scene
    manifest = json.loads((src_dir / "video_manifest.json").read_text())
    src = src_dir / manifest["video"]
    probe = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
        "stream=width,height,nb_frames,r_frame_rate", "-of", "json", str(src)
    ]))["streams"][0]
    if (probe["width"], probe["height"]) != (1920, 1080):
        raise ValueError("This migration expects the original 1920x1080 export.")
    dst = output_root / scene
    dst.mkdir(parents=True, exist_ok=True)
    reader = subprocess.Popen([
        "ffmpeg", "-v", "error", "-i", str(src), "-f", "rawvideo", "-pix_fmt",
        "rgb24", "-threads", "1", "pipe:1"
    ], stdout=subprocess.PIPE)
    main = video_writer(dst / f"{scene}.mp4", (1920, 900), manifest["fps"])
    detail = video_writer(dst / f"{scene}-height-fields.mp4", (1280, 400), manifest["fps"])
    frame_index = 0
    try:
        while True:
            raw = reader.stdout.read(1920 * 1080 * 3)
            if not raw:
                break
            if len(raw) != 1920 * 1080 * 3:
                raise ValueError("Incomplete source video frame")
            source = Image.frombytes("RGB", (1920, 1080), raw)
            primary = compose_main(source, scene)
            fields = compose_heights(source, scene)
            main.stdin.write(primary.tobytes())
            detail.stdin.write(fields.tobytes())
            if frame_index == 0:
                primary.save(dst / f"{scene}-poster.webp", quality=94, method=6)
                fields.save(dst / f"{scene}-height-fields-poster.webp", quality=94, method=6)
            frame_index += 1
    finally:
        reader.stdout.close()
        main.stdin.close()
        detail.stdin.close()
    codes = [reader.wait(), main.wait(), detail.wait()]
    if any(codes) or frame_index != len(manifest["sample_tokens"]):
        raise RuntimeError(f"Invalid export: codes={codes}, frames={frame_index}")
    manifest.update({
        "resolution": [1920, 900],
        "height_fields_video": f"{scene}-height-fields.mp4",
        "height_fields_poster": f"{scene}-height-fields-poster.webp",
        "vertical_exaggeration": 3,
        "display_processing": {
            "type": "fixed_crop_and_layout",
            "occupancy_crop_xyxy": list(OCCUPANCY_CROP),
            "plane_crop_xyxy": list(PLANE_CROP),
            "height_crop_xyxy": list(HEIGHT_CROP),
            "temporal_resampling": False,
            "recoloring": False,
            "notes": "Original rendered geometry and alpha retained. Camera views rearranged into one row. Gray context shows predicted occupied voxel centers."
        }
    })
    (dst / "video_manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print(json.dumps({"scene": scene, "frames": frame_index,
                      "files": {p.name: p.stat().st_size for p in dst.iterdir()}}), flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input_root", type=Path)
    parser.add_argument("output_root", type=Path)
    args = parser.parse_args()
    for scene in ("scene-0268", "scene-0103"):
        process(args.input_root, args.output_root, scene)


if __name__ == "__main__":
    main()
