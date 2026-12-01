"""Cut the holographic collector stickers (v2.86) out of the posters art/source/stickers-vol{1..7}.jpg.

Each collector of src/collectors.json is 2-3 pictures of the posters ({frames: [[vol, cell], ...]})
that the game swaps as the phone tilts (lenticular card). Same grids as tools/build_stickers.py.
Pictures made on purpose (Gemini): art/source/collectors/KK.png|jpg|webp (KK = 01..20) is one wide
image holding the card's frames side by side, same framing (triptych); when it exists it replaces
the poster crops of that card, split into as many equal panels as the card has steps.
Output, per collector K:
  public/res/stickers/cK-F.webp  frame F at the poster's resolution (viewer, gift reveal)
  public/res/stickers/tcK.webp   220 px square thumbnail of the first frame (album)
"""
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public/res/stickers'
OUT.mkdir(parents=True, exist_ok=True)
for f in list(OUT.glob('c*-*.webp')) + list(OUT.glob('tc*.webp')):
    f.unlink()

GRIDS = {
    1: ([72, 472, 872, 1272], [285, 731, 1177, 1624, 2070], 352, 342),
    4: ([78, 501, 923, 1343], [302, 720, 1137, 1554, 1970], 370, 317),
    5: ([113, 516, 921, 1325], [396, 784, 1171, 1559, 1946], 354, 285),
}
GRIDS[2] = GRIDS[3] = GRIDS[1]
GRIDS[6] = GRIDS[7] = GRIDS[5]
INSET, THUMB = 5, 220

posters = {}
cols = json.loads((ROOT / 'src/collectors.json').read_text())
SRC = ROOT / 'art/source/collectors'
for k, c in enumerate(cols):
    crops = []
    own = next((p for e in ('png', 'jpg', 'jpeg', 'webp') for p in [SRC / f'{k + 1:02d}.{e}'] if p.exists()), None)
    if own:
        im = Image.open(own).convert('RGB')
        n = len(c['steps'])
        pw = im.width // n
        for f in range(n):
            crops.append(im.crop((f * pw, 0, (f + 1) * pw, im.height)))
    for f, (v, cell) in enumerate([] if own else c['frames']):
        im = posters.get(v) or posters.setdefault(v, Image.open(ROOT / f'art/source/stickers-vol{v}.jpg').convert('RGB'))
        X, Y, W, H = GRIDS[v]
        x, y = X[cell % 4], Y[cell // 4]
        crops.append(im.crop((x + INSET, y + INSET, x + W - INSET, y + H - INSET)))
    # all frames of a card share one size (the smallest), so they stack exactly
    w = min(c.size[0] for c in crops)
    h = min(c.size[1] for c in crops)
    for f, crop in enumerate(crops):
        cw, ch = crop.size
        crop = crop.crop(((cw - w) // 2, (ch - h) // 2, (cw - w) // 2 + w, (ch - h) // 2 + h))
        crop.save(OUT / f'c{k}-{f}.webp', quality=84, method=6)
        if f == 0:
            m = min(w, h)
            sq = crop.crop(((w - m) // 2, (h - m) // 2, (w - m) // 2 + m, (h - m) // 2 + m))
            sq.resize((THUMB, THUMB), Image.LANCZOS).save(OUT / f'tc{k}.webp', quality=80, method=6)
print(len(cols), 'collectors ->', OUT)
