"""Makes lib/papers/assets/fonts.js: the Inter styles printed papers use, cut down to the letters they need.

    python3 -m venv /tmp/v && /tmp/v/bin/pip install fonttools brotli uharfbuzz
    /tmp/v/bin/python scripts/papers/fonts.py

Digits are swapped for Inter's equal-width digits so money lines up in columns. Only needed when the font or the
letters change; the result is committed.
"""
import base64, io, json, zlib
import uharfbuzz as hb
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

SRC = "public/fonts/Inter-Variable.woff2"
STYLES = {"r": ("Inter-Regular", 400, 14), "s": ("Inter-SemiBold", 600, 14), "b": ("Inter-Bold", 700, 14), "d": ("Inter-Display", 750, 32)}
LATIN = list(range(0x20, 0x7F)) + list(range(0xA0, 0x180))
# Hausa, Fulfulde and Yoruba letters, then signs used on papers.
MORE = [0x181, 0x18A, 0x198, 0x199, 0x1B3, 0x1B4, 0x253, 0x257, 0x272, 0x14B, 0x1E62, 0x1E63, 0x1EB8, 0x1EB9, 0x1ECC, 0x1ECD]
MORE += [ord(c) for c in "–—‘’“”•…₦€−≤≥½¼¾→✓"]
KERNED = [ord(c) for c in "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.,:-’()/₦"]


def make(name, wght, opsz, chars):
    f = TTFont(SRC)
    f = instantiateVariableFont(f, {"wght": wght, "opsz": opsz})
    tnum = next(x.Feature for x in f["GSUB"].table.FeatureList.FeatureRecord if x.FeatureTag == "tnum")
    swap = {}
    for i in tnum.LookupListIndex:
        for st in f["GSUB"].table.LookupList.Lookup[i].SubTable:
            swap.update(getattr(getattr(st, "ExtSubTable", st), "mapping", {}))
    cmap = f.getBestCmap()
    # Kerning is read before the layout tables go.
    buf = io.BytesIO(); f.flavor = None; f.save(buf)
    face = hb.Face(buf.getvalue()); font = hb.Font(face); upm = face.upem
    k = lambda v: round(v * 1000 / upm)
    kern = {}
    for a in KERNED:
        for b in KERNED:
            t = hb.Buffer(); t.add_str(chr(a) + chr(b)); t.guess_segment_properties()
            hb.shape(font, t, {"kern": True, "liga": False, "calt": False})
            d = t.glyph_positions[0].x_advance - f["hmtx"][cmap[a]][0]
            if abs(k(d)) >= 8: kern[chr(a) + chr(b)] = k(d)
    for t in f["cmap"].tables:
        for d in range(0x30, 0x3A):
            if d in t.cmap: t.cmap[d] = swap.get(t.cmap[d], t.cmap[d])
    o = subset.Options(); o.layout_features = []; o.hinting = False; o.notdef_outline = True; o.name_IDs = []; o.glyph_names = False
    o.drop_tables += ["GSUB", "GPOS", "GDEF", "STAT", "DSIG", "OS/2", "post", "name", "meta"]
    s = subset.Subsetter(o); s.populate(unicodes=[c for c in chars if c in cmap]); s.subset(f)
    out = io.BytesIO(); f.save(out); ttf = out.getvalue()
    cm = f.getBestCmap(); h, hd = f["hhea"], f["head"]
    glyphs = {chr(u): [f.getGlyphID(g), k(f["hmtx"][g][0])] for u, g in sorted(cm.items())}
    print(name, len(ttf), "bytes,", len(glyphs), "letters,", len(kern), "pairs")
    return {"name": name, "length": len(ttf), "ascent": k(h.ascent), "descent": k(h.descent),
            "box": [k(hd.xMin), k(hd.yMin), k(hd.xMax), k(hd.yMax)],
            "chars": "".join(glyphs), "gids": [g for g, _ in glyphs.values()], "widths": [w for _, w in glyphs.values()],
            "kern": kern, "file": base64.b64encode(zlib.compress(ttf, 9)).decode()}


fonts = {k: make(*v, (LATIN[:95] + MORE[16:] if k == "d" else LATIN + MORE)) for k, v in STYLES.items()}
with open("lib/papers/assets/fonts.js", "w") as f:
    f.write("// Made by scripts/papers/fonts.py from Inter (SIL Open Font License, public/fonts/OFL-Inter.txt). Do not edit.\n")
    f.write("export const FONTS = " + json.dumps(fonts, ensure_ascii=False, separators=(",", ":")) + ";\n")
