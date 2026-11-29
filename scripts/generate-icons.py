"""Generates glass-style SVG, PNG, and multi-resolution ICO icons for Glass Notch."""
from __future__ import annotations

import math
import os
import struct
import zlib


def clamp01(v: float) -> float:
    return max(0.0, min(1.0, v))


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def sd_rounded_box(px: float, py: float, bx: float, by: float, r: float) -> float:
    qx = abs(px) - bx + r
    qy = abs(py) - by + r
    return math.hypot(max(qx, 0.0), max(qy, 0.0)) + min(max(qx, qy), 0.0) - r


def blend_over(dst: tuple[float, float, float, float], src: tuple[float, float, float, float]) -> tuple[float, float, float, float]:
    sr, sg, sb, sa = src
    dr, dg, db, da = dst
    out_a = sa + da * (1.0 - sa)
    if out_a <= 1e-6:
        return (0.0, 0.0, 0.0, 0.0)
    return (
        (sr * sa + dr * da * (1.0 - sa)) / out_a,
        (sg * sa + dg * da * (1.0 - sa)) / out_a,
        (sb * sa + db * da * (1.0 - sa)) / out_a,
        out_a,
    )


def render_icon_rgba(size: int) -> bytes:
    """Renders a 2x supersampled glass pill app icon at size x size RGBA."""
    buf = bytearray(size * size * 4)
    sub = 2
    inv_sub = 1.0 / (sub * sub)

    for y in range(size):
        for x in range(size):
            ar = ag = ab = aa = 0.0
            for sy in range(sub):
                for sx in range(sub):
                    u = (x + (sx + 0.5) / sub) / size * 2.0 - 1.0
                    v = (y + (sy + 0.5) / sub) / size * 2.0 - 1.0

                    # Outer squircle glass tile
                    d_tile = sd_rounded_box(u, v, 0.84, 0.84, 0.36)
                    col = (0.0, 0.0, 0.0, 0.0)

                    # Soft shadow under tile
                    d_shadow = sd_rounded_box(u, v - 0.05, 0.84, 0.84, 0.36)
                    if d_shadow < 0.14:
                        sh = clamp01(1.0 - max(0.0, d_shadow) / 0.14) ** 2 * 0.38
                        col = blend_over(col, (0.01, 0.02, 0.05, sh))

                    if d_tile < 0.015:
                        edge = clamp01((0.015 - d_tile) / 0.03)
                        # Rich indigo-cyan frosted backdrop gradient
                        t = clamp01((u + v + 1.6) / 3.2)
                        br = lerp(0.06, 0.03, t)
                        bg = lerp(0.11, 0.07, t)
                        bb = lerp(0.22, 0.14, t)
                        # Subtle top-left cyan glow
                        glow = math.exp(-((u + 0.35) ** 2 + (v + 0.35) ** 2) * 2.4) * 0.42
                        br += 0.12 * glow
                        bg += 0.62 * glow
                        bb += 0.95 * glow
                        col = blend_over(col, (clamp01(br), clamp01(bg), clamp01(bb), edge))

                        # Specular rim highlight
                        rim = clamp01(1.0 - abs(d_tile + 0.015) / 0.028)
                        top_bias = clamp01(0.55 - v * 0.5)
                        col = blend_over(col, (1.0, 1.0, 1.0, rim * (0.14 + 0.28 * top_bias) * edge))

                    # Center floating frosted notch pill
                    d_pill = sd_rounded_box(u, v, 0.56, 0.21, 0.21)
                    if d_pill < 0.02:
                        pedge = clamp01((0.02 - d_pill) / 0.03)
                        col = blend_over(col, (0.05, 0.07, 0.12, 0.92 * pedge))
                        # Specular pill border
                        p_rim = clamp01(1.0 - abs(d_pill + 0.012) / 0.022)
                        col = blend_over(col, (0.75, 0.92, 1.0, p_rim * 0.52 * pedge))

                    # Glowing cyan status dot on left of pill
                    d_dot = math.hypot(u + 0.31, v) - 0.085
                    if d_dot < 0.02:
                        dedge = clamp01((0.02 - d_dot) / 0.028)
                        col = blend_over(col, (0.22, 0.74, 0.97, dedge))

                    # Equalizer micro-bars on right of pill
                    for idx, (bx, bh) in enumerate([(0.16, 0.06), (0.24, 0.10), (0.32, 0.075)]):
                        d_bar = sd_rounded_box(u - bx, v, 0.022, bh, 0.018)
                        if d_bar < 0.012:
                            bedge = clamp01((0.012 - d_bar) / 0.02)
                            c = (0.49, 0.83, 0.99, bedge) if idx != 1 else (0.95, 0.98, 1.0, bedge)
                            col = blend_over(col, c)

                    ar += col[0]
                    ag += col[1]
                    ab += col[2]
                    aa += col[3]

            offset = (y * size + x) * 4
            buf[offset] = int(clamp01(ar * inv_sub) * 255 + 0.5)
            buf[offset + 1] = int(clamp01(ag * inv_sub) * 255 + 0.5)
            buf[offset + 2] = int(clamp01(ab * inv_sub) * 255 + 0.5)
            buf[offset + 3] = int(clamp01(aa * inv_sub) * 255 + 0.5)

    return bytes(buf)


def encode_png(size: int, rgba: bytes) -> bytes:
    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    raw = bytearray()
    stride = size * 4
    for y in range(size):
        raw.append(0)
        raw.extend(rgba[y * stride : (y + 1) * stride])

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw), level=9)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")


def write_ico(path: str, png_entries: list[tuple[int, bytes]]) -> None:
    header = struct.pack("<HHH", 0, 1, len(png_entries))
    offset = 6 + 16 * len(png_entries)
    dir_entries = bytearray()
    payload = bytearray()
    for sz, png_data in png_entries:
        dim_byte = 0 if sz >= 256 else sz
        dir_entries.extend(struct.pack("<BBBBHHII", dim_byte, dim_byte, 0, 0, 1, 32, len(png_data), offset))
        payload.extend(png_data)
        offset += len(png_data)
    with open(path, "wb") as f:
        f.write(header + dir_entries + payload)


def main() -> None:
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    assets = os.path.join(root, "assets")
    os.makedirs(assets, exist_ok=True)

    sizes = [16, 32, 48, 256]
    png_entries: list[tuple[int, bytes]] = []
    for sz in sizes:
        rgba = render_icon_rgba(sz)
        png_bytes = encode_png(sz, rgba)
        png_entries.append((sz, png_bytes))
        if sz == 256:
            with open(os.path.join(assets, "glass-notch-256.png"), "wb") as f:
                f.write(png_bytes)
        if sz == 32:
            with open(os.path.join(assets, "tray-icon-32.png"), "wb") as f:
                f.write(png_bytes)

    write_ico(os.path.join(assets, "glass-notch.ico"), png_entries)

    svg = """<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f2544"/>
      <stop offset="100%" stop-color="#080d1a"/>
    </linearGradient>
    <linearGradient id="pill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#172033" stop-opacity="0.96"/>
      <stop offset="100%" stop-color="#0b0f19" stop-opacity="0.96"/>
    </linearGradient>
  </defs>
  <rect x="20" y="20" width="216" height="216" rx="52" fill="url(#bg)" stroke="#ffffff" stroke-opacity="0.22" stroke-width="2"/>
  <rect x="52" y="102" width="152" height="52" rx="26" fill="url(#pill)" stroke="#bae6fd" stroke-opacity="0.45" stroke-width="2"/>
  <circle cx="84" cy="128" r="10" fill="#38bdf8"/>
  <rect x="148" y="120" width="6" height="16" rx="3" fill="#7dd3fc"/>
  <rect x="160" y="114" width="6" height="28" rx="3" fill="#f8fafc"/>
  <rect x="172" y="118" width="6" height="20" rx="3" fill="#7dd3fc"/>
</svg>
"""
    with open(os.path.join(assets, "glass-notch.svg"), "w", encoding="utf-8") as f:
        f.write(svg)
    print("Generated icons in", assets)


if __name__ == "__main__":
    main()
