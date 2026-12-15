"""Buat ikon peluncur Android dari web/logo-app.png (dijalankan setelah `npx cap add android`)."""
import sys
from pathlib import Path
from PIL import Image
res = Path(sys.argv[1])  # .../android/app/src/main/res
src = Image.open(Path(__file__).resolve().parent.parent / 'web' / 'logo-app.png').convert('RGBA')
def canvas(size, scale, bg=None):
    c = Image.new('RGBA', (size, size), bg or (0, 0, 0, 0))
    L = src.resize((int(size * scale),) * 2, Image.LANCZOS)
    c.alpha_composite(L, ((size - L.width) // 2, (size - L.height) // 2)); return c
legacy = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
for d, px in legacy.items():
    out = res / f'mipmap-{d}'
    out.mkdir(parents=True, exist_ok=True)
    canvas(px, .78, (255, 255, 255, 255)).save(out / 'ic_launcher.png')
    canvas(px, .78, (255, 255, 255, 255)).save(out / 'ic_launcher_round.png')
    canvas(int(px * 2.25), .5).save(out / 'ic_launcher_foreground.png')  # adaptive (108dp) — logo di zona aman
(res / 'values').mkdir(parents=True, exist_ok=True)
(res / 'values' / 'ic_launcher_background.xml').write_text('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#FFFFFF</color>\n</resources>\n')
print('ikon dibuat')
