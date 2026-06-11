"""Generates the Vital PWA icons (ink square, clay serif-style "V") using
only the Python standard library — no Pillow needed, works on any OS.

Run once: python scripts/gen_icons.py
"""

import math
import struct
import zlib
from pathlib import Path

INK = (28, 24, 20)      # #1C1814 — Vital ink
CLAY = (193, 94, 59)    # #C15E3B — Vital clay accent
OUT_DIR = Path(__file__).resolve().parent.parent / "docs" / "icons"


def dist_to_segment(px, py, x1, y1, x2, y2):
    dx, dy = x2 - x1, y2 - y1
    length_sq = dx * dx + dy * dy
    t = 0.0 if length_sq == 0 else max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / length_sq))
    cx, cy = x1 + t * dx, y1 + t * dy
    return math.hypot(px - cx, py - cy)


def make_icon(size: int) -> bytes:
    # "V": two strokes meeting at the bottom center, round caps via distance.
    s = size
    stroke = s * 0.085
    left = (s * 0.30, s * 0.32, s * 0.50, s * 0.72)
    right = (s * 0.70, s * 0.32, s * 0.50, s * 0.72)
    # small sparkle dot top-right — the Vital AI signifier
    spark = (s * 0.835, s * 0.175)
    spark_r = s * 0.034

    rows = []
    for y in range(s):
        row = bytearray(b"\x00")  # filter byte
        for x in range(s):
            d = min(
                dist_to_segment(x, y, *left),
                dist_to_segment(x, y, *right),
            ) - stroke
            d = min(d, math.hypot(x - spark[0], y - spark[1]) - spark_r)
            # 1px antialias ramp
            alpha = max(0.0, min(1.0, 0.5 - d))
            r = int(INK[0] + (CLAY[0] - INK[0]) * alpha)
            g = int(INK[1] + (CLAY[1] - INK[1]) * alpha)
            b = int(INK[2] + (CLAY[2] - INK[2]) * alpha)
            row += bytes((r, g, b))
        rows.append(bytes(row))
    raw = b"".join(rows)

    def chunk(tag: bytes, data: bytes) -> bytes:
        return (struct.pack(">I", len(data)) + tag + data
                + struct.pack(">I", zlib.crc32(tag + data)))

    ihdr = struct.pack(">IIBBBBB", s, s, 8, 2, 0, 0, 0)  # 8-bit RGB
    return (b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", ihdr)
            + chunk(b"IDAT", zlib.compress(raw, 9))
            + chunk(b"IEND", b""))


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for size in (180, 192, 512):
        path = OUT_DIR / f"icon-{size}.png"
        path.write_bytes(make_icon(size))
        print(f"wrote {path}")


if __name__ == "__main__":
    main()
