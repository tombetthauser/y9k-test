#!/usr/bin/env python3
"""
Normalize a wall-art upload to baseline JPEG, fitting within --max-bytes (output size).

Runs automatically from PHP after uploads (see public/inc/art_upload.php).

Requires Pillow (e.g. apt install python3-pil, or pip install Pillow).
"""

from __future__ import annotations

import argparse
import os
import sys

try:
    from PIL import Image, ImageOps
except ImportError:
    print("Pillow is required (python3-pil or pip install Pillow).", file=sys.stderr)
    sys.exit(2)

try:
    _LANCZOS = Image.Resampling.LANCZOS
except AttributeError:
    _LANCZOS = Image.LANCZOS  # Pillow < 9


def _to_rgb(im: Image.Image) -> Image.Image:
    if im.mode in ("RGBA", "LA"):
        bg = Image.new("RGB", im.size, (255, 255, 255))
        if im.mode == "RGBA":
            bg.paste(im, mask=im.split()[3])
        else:
            bg.paste(im)
        return bg
    if im.mode == "P":
        return im.convert("RGBA").convert("RGB")
    if im.mode != "RGB":
        return im.convert("RGB")
    return im


def _resize_long_edge(im: Image.Image, max_edge: int) -> Image.Image:
    w, h = im.size
    longest = max(w, h)
    if longest <= max_edge:
        return im
    scale = max_edge / longest
    nw = max(1, int(round(w * scale)))
    nh = max(1, int(round(h * scale)))
    return im.resize((nw, nh), _LANCZOS)


def _save_under_cap(im: Image.Image, path: str, max_bytes: int) -> bool:
    """Try lowering JPEG quality; return True if file ends <= max_bytes."""
    for quality in range(92, 36, -4):
        im.save(path, "JPEG", quality=quality, optimize=True)
        if os.path.getsize(path) <= max_bytes:
            return True
    return False


def normalize(src: str, dst: str, max_bytes: int, max_edge: int) -> None:
    with Image.open(src) as im:
        im = ImageOps.exif_transpose(im)
        im = _to_rgb(im)
        im = _resize_long_edge(im, max_edge)

        factor = 0.88
        while True:
            if _save_under_cap(im, dst, max_bytes):
                return
            w, h = im.size
            if max(w, h) < 48:
                im.save(dst, "JPEG", quality=35, optimize=True)
                if os.path.getsize(dst) > max_bytes:
                    raise RuntimeError(
                        f"Cannot compress under {max_bytes} bytes (image too complex at minimum size)."
                    )
                return
            nw = max(1, int(round(w * factor)))
            nh = max(1, int(round(h * factor)))
            im = im.resize((nw, nh), _LANCZOS)


def main() -> int:
    p = argparse.ArgumentParser(description="Normalize image to JPEG within byte budget.")
    p.add_argument("input", help="Source image path")
    p.add_argument("output", help="Destination .jpg path")
    p.add_argument(
        "--max-bytes",
        type=int,
        default=6 * 1024 * 1024,
        help="Maximum output file size (bytes)",
    )
    p.add_argument(
        "--max-edge",
        type=int,
        default=int(os.environ.get("ART_UPLOAD_MAX_EDGE", "8192")),
        help="Maximum longest edge in pixels before JPEG quality loop",
    )
    args = p.parse_args()

    if args.max_bytes < 1024:
        print("--max-bytes must be at least 1024", file=sys.stderr)
        return 1

    try:
        normalize(args.input, args.output, args.max_bytes, args.max_edge)
    except Exception as e:
        print(str(e), file=sys.stderr)
        return 1

    if not os.path.isfile(args.output):
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
