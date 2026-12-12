#!/usr/bin/env python3
"""Writes monograms.json: the two letters of each framework gem, as SVG paths.

The host gems of ../../works-on/hosts.json show a framework as a monogram. A gem is an SVG
image, so it cannot load a font: the letters must be paths. This script draws them once from
Inter ExtraBold (SIL Open Font License 1.1), and build.mjs reads the paths.

Run it only when hosts.json gets a new monogram:

    python3 -m venv /tmp/ft && /tmp/ft/bin/pip install fonttools
    /tmp/ft/bin/python monograms.py [path/to/Inter-ExtraBold.otf]
"""

import json
import sys
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

HERE = Path(__file__).parent
FONT = sys.argv[1] if len(sys.argv) > 1 else "/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf"

# The place of a monogram in the 64-unit tile: centred on x = 32, on the baseline y = 39.5,
# above the amber socket. Two letters are 23 units high (the em), three letters 18.
CENTRE, BASELINE, TRACK = 32, 39.5, -0.6


def monogram(font, text):
    glyphs = font.getGlyphSet()
    cmap = font.getBestCmap()
    upem = font["head"].unitsPerEm
    size = 23 if len(text) <= 2 else 18
    scale = size / upem
    names = [cmap[ord(ch)] for ch in text]
    widths = [glyphs[n].width * scale for n in names]
    total = sum(widths) + TRACK * (len(names) - 1)
    x = CENTRE - total / 2
    pen = SVGPathPen(glyphs, ntos=lambda v: f"{v:.2f}".rstrip("0").rstrip("."))
    for name, width in zip(names, widths):
        glyphs[name].draw(TransformPen(pen, (scale, 0, 0, -scale, x, BASELINE)))
        x += width + TRACK
    return pen.getCommands()


def main():
    hosts = json.loads((HERE / "../../works-on/hosts.json").read_text())["hosts"]
    texts = sorted({h["monogram"] for h in hosts if h.get("monogram")})
    font = TTFont(FONT)
    out = {text: monogram(font, text) for text in texts}
    (HERE / "monograms.json").write_text(json.dumps(out, indent=2, sort_keys=True) + "\n")
    print(f"monograms.json: {len(out)} monograms from {Path(FONT).name}")


if __name__ == "__main__":
    main()
