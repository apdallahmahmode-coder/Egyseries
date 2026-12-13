#!/usr/bin/env python3
"""Cinemazika poster title compositor.

Generated (AI-illustrated) posters must be produced WITHOUT text; the Arabic title is
composited here with real shaping (PIL + libraqm, Noto Naskh/Kufi) so it never comes out
garbled like model-rendered Arabic.

Usage: python3 tools/poster_title.py <src> <out> "<title>" [year] [band]
"""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import sys

AR_FONT = "/usr/share/fonts/truetype/noto/NotoSansArabic-Bold.ttf"
import os
if not os.path.exists(AR_FONT):
    for cand in ["/usr/share/fonts/truetype/noto/NotoSansArabic-CondensedBold.ttf",
                 "/usr/share/fonts/truetype/noto/NotoKufiArabic-Bold.ttf",
                 "/usr/share/fonts/truetype/noto/NotoSansArabicUI-Bold.ttf"]:
        if os.path.exists(cand): AR_FONT = cand; break

def fit_font(draw, text, maxw, start, minsize=26):
    size = start
    while size > minsize:
        f = ImageFont.truetype(AR_FONT, size, layout_engine=ImageFont.Layout.RAQM)
        w = draw.textbbox((0,0), text, font=f)[2]
        if w <= maxw: return f, size, w
        size -= 2
    f = ImageFont.truetype(AR_FONT, minsize, layout_engine=ImageFont.Layout.RAQM)
    return f, minsize, draw.textbbox((0,0), text, font=f)[2]

def compose(src, out, title, year=None, band=0.30):
    im = Image.open(src).convert("RGB")
    W, H = im.size
    bh = int(H * band)
    # blur the strip we are covering so the old broken text disappears
    strip = im.crop((0, H - bh, W, H)).filter(ImageFilter.GaussianBlur(26))
    im.paste(strip, (0, H - bh))
    ov = Image.new("RGBA", (W, H), (0,0,0,0))
    d = ImageDraw.Draw(ov)
    for i in range(bh):
        a = int(20 + 215 * (i / bh) ** 1.6)
        d.rectangle([0, H - bh + i, W, H - bh + i + 1], fill=(8, 10, 16, a))
    im = Image.alpha_composite(im.convert("RGBA"), ov).convert("RGB")
    d = ImageDraw.Draw(im)
    pad = int(W * 0.07)
    maxw = W - pad * 2
    f, size, tw = fit_font(d, title, maxw, int(W * 0.155))
    ty = H - bh + int(bh * 0.30)
    # gold rule above the title
    d.rectangle([W - pad - tw, ty - int(size * 0.42), W - pad, ty - int(size * 0.30)], fill=(232, 182, 74))
    d.text((W - pad, ty), title, font=f, fill=(246, 238, 220), anchor="ra", language="ar", direction="rtl")
    if year:
        fy = ImageFont.truetype(AR_FONT, int(size * 0.42), layout_engine=ImageFont.Layout.RAQM)
        d.text((W - pad, ty + int(size * 1.25)), str(year), font=fy, fill=(198, 205, 220), anchor="ra", language="ar", direction="rtl")
    im.save(out, "WEBP", quality=90, method=6)
    return im.size

if __name__ == "__main__":
    a = sys.argv[1:]
    if len(a) < 3:
        print(__doc__); raise SystemExit(1)
    print(compose(a[0], a[1], a[2], a[3] if len(a) > 3 else None, float(a[4]) if len(a) > 4 else 0.30))
