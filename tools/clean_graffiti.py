"""Quita del grafiti el Metrocable (esquina superior izquierda) y el colibri con su corona
(esquina superior derecha), pintando encima muro limpio.

Entrada:  generated/graffiti/wide_a.png  (original de Higgsfield, se conserva intacto)
Salida:   generated/graffiti/wide_a_limpio.png  y  export/img/graffiti.webp (2048x1360 q80)

El relleno es un mosaico espejado de un trozo de muro sin pintura (esquina inferior derecha).
Como el muro es oscuro, graffiti.js lo vuelve transparente en la mascara alpha, asi que en la
escena esas zonas muestran la pared 3D real.

Uso: python3 tools/clean_graffiti.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'generated/graffiti/wide_a.png'
OUT = ROOT / 'generated/graffiti/wide_a_limpio.png'
WEBP = ROOT / 'export/img/graffiti.webp'

im = Image.open(SRC).convert('RGB')
W, H = im.size
a = np.asarray(im).astype(np.float32) / 255

# Zonas a borrar (x0, y0, x1, y1), en pixeles de la imagen 2048x1360.
BOXES = [
    (0, 0, 330, 345),      # Metrocable + cable (el panel cian empieza en x~345)
    (1715, 0, 2048, 345),  # cuerpo y alas del colibri, gotas
    (1640, 0, 1715, 132),  # pico y corona, por encima del soporte del panel cian
]
# gotas sueltas que bajan mas que las cajas grandes, junto al contorno rosa de las letras
DRIPS = [(70, 340, 115, 405), (155, 340, 185, 380), (205, 340, 235, 372), (1895, 340, 1960, 395)]
mask = np.zeros((H, W), np.float32)
for x0, y0, x1, y1 in BOXES:
    mask[y0:y1, x0:x1] = 1
# Gotas sueltas junto al brillo rosa de las letras: aqui solo se borran los pixeles de la gota
# (cian: azul muy por encima del rojo; o el violeta claro de la gota del colibri), no la caja
# entera, para no cortar el halo rosa.
r, g, b = a[..., 0], a[..., 1], a[..., 2]
drip = ((b - r > 0.18) & (b > 0.35)) | ((b > 0.45) & (r > 0.35) & (g < 0.3))
drip = np.asarray(Image.fromarray((drip * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7))) / 255
hard = np.zeros((H, W), np.float32)
for x0, y0, x1, y1 in DRIPS:
    hard[y0:y1, x0:x1] = drip[y0:y1, x0:x1]
mask = np.maximum(mask, hard)

# Mosaico de muro limpio, espejado para que no se vean costuras.
tile = a[1152:1360, 1824:2048]
row = np.concatenate([tile, tile[:, ::-1]], axis=1)
block = np.concatenate([row, row[::-1]], axis=0)
reps = (H // block.shape[0] + 1, W // block.shape[1] + 1, 1)
wall = np.tile(block, reps)[:H, :W]

# Borde suave para que la transicion con el muro original no se note.
soft = np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(10))) / 255
# ...pero sin invadir las letras ni el panel: fuera de las cajas la mezcla se corta.
grow = np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9))) / 255
soft = np.maximum(np.minimum(soft * 1.6, 1) * grow, hard)
out = a * (1 - soft[..., None]) + wall * soft[..., None]

res = Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8))
res.save(OUT)
res.save(WEBP, quality=80, method=6)
print(f'{OUT.name} y {WEBP.relative_to(ROOT)} listos')
