#!/usr/bin/env python3
"""Icone verde profissional: fundo escuro esverdeado, anel lima e nos de agentes."""
import math, os
from PIL import Image, ImageDraw

ROOT = os.path.join(os.path.dirname(__file__), "..")
SIZES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}

def draw(size):
    S = size * 4  # supersampling
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    r = int(S * 0.22)
    d.rounded_rectangle([0, 0, S - 1, S - 1], radius=r, fill=(10, 18, 8, 255))
    # brilho verde no canto
    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([S * 0.35, -S * 0.55, S * 1.35, S * 0.45], fill=(120, 220, 60, 70))
    img = Image.alpha_composite(img, glow)
    d = ImageDraw.Draw(img)
    cx, cy, R = S / 2, S / 2, S * 0.30
    lime = (166, 247, 80, 255)
    # anel parcial (como o resumo x/20)
    d.arc([cx - R, cy - R, cx + R, cy + R], start=-90, end=200,
          fill=lime, width=int(S * 0.055))
    d.arc([cx - R, cy - R, cx + R, cy + R], start=205, end=265,
          fill=(45, 66, 32, 255), width=int(S * 0.055))
    # nos ligados (equipe de agentes)
    nodes = [(cx, cy - R * 0.52), (cx - R * 0.55, cy + R * 0.42), (cx + R * 0.55, cy + R * 0.42)]
    for a in nodes:
        for b in nodes:
            d.line([a, b], fill=(120, 190, 70, 200), width=int(S * 0.022))
    for (x, y) in nodes:
        nr = S * 0.075
        d.ellipse([x - nr, y - nr, x + nr, y + nr], fill=lime)
        ir = nr * 0.42
        d.ellipse([x - ir, y - ir, x + ir, y + ir], fill=(13, 24, 8, 255))
    return img.resize((size, size), Image.LANCZOS)

for dens, px in SIZES.items():
    out = os.path.join(ROOT, "res", f"mipmap-{dens}", "ic_launcher.png")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    draw(px).save(out)
draw(512).save(os.path.join(ROOT, "icon-512.png"))
print("OK icone")
