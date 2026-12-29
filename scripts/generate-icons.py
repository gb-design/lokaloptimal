#!/usr/bin/env python3
"""Erzeugt src/lib/icon-paths.ts: SVG-Pfade aus der Schrift "Material Symbols Rounded".

Die Seite lädt keine Icon-Schrift mehr. Neues Icon: Namen unten eintragen und ausführen:

    pip install fonttools brotli
    npm pack @fontsource-variable/material-symbols-rounded@5.3.9 && tar xzf fontsource-variable-*.tgz
    python3 scripts/generate-icons.py package/files/material-symbols-rounded-latin-fill-normal.woff2

Icon-Namen: https://fonts.google.com/icons (Stil "Rounded").
"""
import sys
from pathlib import Path

from fontTools.misc.transform import Transform
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

# Suffix -> Achsen der Schrift. "bold" ist für kleine Icons auf farbigem Grund.
VARIANTS = {
    "": {"FILL": 0, "wght": 520},
    "_bold": {"FILL": 0, "wght": 620},
    "_fill": {"FILL": 1, "wght": 520},
}

REGULAR = """
add arrow_forward arrow_upward autorenew calendar_month call campaign check check_circle close
directions download edit_note event_repeat expand_more extension handshake info language mail
mark_email_read payments person photo_camera psychology qr_code_2 query_stats rate_review
restart_alt rocket_launch star subdirectory_arrow_right trending_up verified verified_user web
auto_awesome
""".split()

BOLD = """
article auto_awesome autorenew balance business_center construction content_cut dentistry
directions_car extension fitness_center forum gynecology handshake help hub local_cafe location_on
medical_services pets qr_code_2 query_stats restaurant reviews route search_off sell shower
smart_toy spa star stethoscope storefront tune verified_user check_circle wysiwyg
""".split()

FILL = "location_on pause play_arrow star verified".split()


def ligatures(font):
    names = {glyph: chr(code) for code, glyph in font.getBestCmap().items()}
    found = {}
    for lookup in font["GSUB"].table.LookupList.Lookup:
        for table in lookup.SubTable:
            table = getattr(table, "ExtSubTable", table)
            if table.LookupType != 4:
                continue
            for first, items in table.ligatures.items():
                for item in items:
                    text = "".join(names.get(glyph, "?") for glyph in [first, *item.Component])
                    found[text] = item.LigGlyph
    return found


def main():
    font = TTFont(sys.argv[1])
    lookup = ligatures(font)
    lines = [
        "// Automatisch erzeugt von scripts/generate-icons.py. Nicht von Hand ändern.",
        "// Quelle: Material Symbols Rounded (Google, Apache License 2.0).",
        "// Einzelne Exporte, damit das Browser-Bundle nur die wirklich verwendeten Icons enthält.",
        "",
        'export const ICON_VIEW_BOX = "0 -960 960 960";',
        "",
    ]
    exports = []
    for suffix, names in (("", REGULAR), ("_bold", BOLD), ("_fill", FILL)):
        glyphs = font.getGlyphSet(location=VARIANTS[suffix])
        for name in sorted(set(names)):
            pen = SVGPathPen(glyphs, ntos=lambda value: str(round(value)))
            glyphs[lookup[name]].draw(TransformPen(pen, Transform(1, 0, 0, -1, 0, 0)))
            exports.append(name + suffix)
            lines.append(f'export const {name + suffix} = "{pen.getCommands()}";')
    lines += ["", "export const iconPaths = {", *(f"  {name}," for name in exports), "};", ""]
    lines += ["export type IconName = keyof typeof iconPaths;", ""]
    target = Path(__file__).resolve().parent.parent / "src/lib/icon-paths.ts"
    target.write_text("\n".join(lines), encoding="utf-8")
    print(f"{len(exports)} Icons -> {target}")


main()
