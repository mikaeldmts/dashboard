#!/usr/bin/env python3
"""Gera public/og.png (1200x630) do observatório e do portfólio.

Preto, esmeralda e JetBrains Mono. Sem mascote e sem grade.
Precisa de Pillow e fontTools (woff2): pip install pillow fonttools brotli
"""
from pathlib import Path

from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
FONT_WOFF2 = (
    ROOT
    / "node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2"
)
FONT_WOFF2_MED = (
    ROOT
    / "node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff2"
)
OUT = ROOT / "public" / "og.png"
TMP = ROOT / "scripts" / ".og-font.ttf"
TMP_MED = ROOT / "scripts" / ".og-font-med.ttf"

WIDTH, HEIGHT = 1200, 630
BLACK = (0, 0, 0)
EMERALD = (52, 211, 153)
TEXT = (242, 242, 242)
MUTED = (143, 143, 143)


def to_ttf(source: Path, dest: Path) -> None:
    font = TTFont(source)
    font.flavor = None
    font.save(dest)


def main() -> None:
    to_ttf(FONT_WOFF2, TMP)
    to_ttf(FONT_WOFF2_MED, TMP_MED)
    regular = ImageFont.truetype(str(TMP), 28)
    medium = ImageFont.truetype(str(TMP_MED), 64)
    small = ImageFont.truetype(str(TMP), 26)

    image = Image.new("RGB", (WIDTH, HEIGHT), BLACK)
    draw = ImageDraw.Draw(image)
    x, y = 88, 176
    draw.text((x, y), "MIKAEL F. DE MATOS", font=regular, fill=MUTED)
    y += 64
    draw.rectangle((x, y, x + 168, y + 2), fill=EMERALD)
    y += 36
    draw.text((x, y), "Observatório & Portfólio", font=medium, fill=TEXT)
    y += 96
    draw.text(
        (x, y),
        "globo 3D   ·   análise em tempo real   ·   GitHub",
        font=small,
        fill=MUTED,
    )

    OUT.parent.mkdir(parents=True, exist_ok=True)
    image.save(OUT, "PNG", optimize=True)
    TMP.unlink(missing_ok=True)
    TMP_MED.unlink(missing_ok=True)
    print(f"wrote {OUT} {OUT.stat().st_size} bytes")


if __name__ == "__main__":
    main()
