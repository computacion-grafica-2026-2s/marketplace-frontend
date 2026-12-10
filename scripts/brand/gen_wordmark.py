"""Convierte la palabra "Nexora" en un trazado SVG (sin fuentes en tiempo de ejecución).

Uso: python3 scripts/brand/gen_wordmark.py [ruta/a/Roboto-Bold.ttf]
Requiere fonttools (pip install fonttools). Imprime el ancho del viewBox y el atributo `d`.
La altura de las mayúsculas se escala a 16 unidades (de y=8 a y=24) y el texto empieza en x=42.
"""

import sys

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

TEXT = "Nexora"
FONT = sys.argv[1] if len(sys.argv) > 1 else "/usr/share/fonts/TTF/Roboto-Bold.ttf"
START_X = 42.0
BASELINE_Y = 24.0
CAP_HEIGHT_UNITS = 16.0
TRACKING = 0.6
RIGHT_MARGIN = 2.0


def main() -> None:
    font = TTFont(FONT)
    glyphs = font.getGlyphSet()
    cmap = font.getBestCmap()
    scale = CAP_HEIGHT_UNITS / font["OS/2"].sCapHeight
    pen = SVGPathPen(glyphs, ntos=lambda v: f"{v:.2f}".rstrip("0").rstrip("."))
    x = START_X
    for char in TEXT:
        name = cmap[ord(char)]
        # y del SVG crece hacia abajo: se invierte el eje y de la fuente.
        transform = (scale, 0, 0, -scale, x, BASELINE_Y)
        glyphs[name].draw(TransformPen(pen, transform))
        x += glyphs[name].width * scale + TRACKING
    print(f"viewBox width: {x - TRACKING + RIGHT_MARGIN:.1f}")
    print(pen.getCommands())


if __name__ == "__main__":
    main()
