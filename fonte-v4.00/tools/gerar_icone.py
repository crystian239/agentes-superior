#!/usr/bin/env python3
"""Icone do app: logo HABBO IA aprovada pelo Crystian (assets/logo-habbo-ia.jpg).
Recorte quadrado central (HABBO grande + agentes) para ler no icone pequeno."""
import os
from PIL import Image, ImageDraw
ROOT = os.path.join(os.path.dirname(__file__), "..")
SIZES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
src = Image.open(os.path.join(ROOT, "assets", "logo-habbo-ia.jpg")).convert("RGB")
# recorte quadrado central da imagem 1536x1024
sq = src.crop((240, 0, 1264, 1024))
def draw(size):
    img = sq.resize((size, size), Image.LANCZOS).convert("RGBA")
    mask = Image.new("L", (size*4, size*4), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0,0,size*4-1,size*4-1], radius=int(size*4*0.18), fill=255)
    img.putalpha(mask.resize((size,size), Image.LANCZOS))
    return img
for dens, px in SIZES.items():
    out = os.path.join(ROOT, "res", f"mipmap-{dens}", "ic_launcher.png")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    draw(px).save(out)
draw(512).save(os.path.join(ROOT, "icon-512.png"))
draw(512).save(os.path.join(ROOT, "assets", "logo-icone.png"))
draw(192).save(os.path.join(ROOT, "assets", "favicon.png"))
print("OK icone logo HABBO IA")
