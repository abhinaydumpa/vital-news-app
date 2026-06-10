"""One-time helper: generates the PWA icons (teal square with a white plus)
using only the Python standard library — no Pillow needed.

Run once: python scripts/gen_icons.py
"""

import struct
import zlib
from pathlib import Path

TEAL = (15, 110, 99)
WHITE = (255, 255, 255)
OUT_DIR = Path(__file__).resolve().parent.parent / "docs" / "icons"


def make_icon(size: int) -> bytes:
    # White plus sign: bar thickness 18% of size, length 56% of size, centered
    bar = int(size * 0.18)
    arm = int(size * 0.56)
    c = size // 2
    h_bar = (c - bar // 2, c + bar // 2)   # rows of horizontal bar
    v_bar = (c - bar // 2, c + bar // 2)   # cols of vertical bar
    span = (c - arm // 2, c + arm // 2)

    rows = []
    for y in range(size):
        row = bytearray(b"\x00")  # filter byte: none
        for x in range(size):
            in_h = h_bar[0] <= y < h_bar[1] and span[0] <= x < span[1]
            in_v = v_bar[0] <= x < v_bar[1] and span[0] <= y < span[1]
            row += bytes(WHITE if (in_h or in_v) else TEAL)
        rows.append(bytes(row))
    raw = b"".join(rows)

    def chunk(tag: bytes, data: bytes) -> bytes:
        return (struct.pack(">I", len(data)) + tag + data
                + struct.pack(">I", zlib.crc32(tag + data)))

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)  # 8-bit RGB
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
