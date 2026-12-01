"""Cut the holographic collector stickers (v2.86) out of the posters art/source/stickers-vol{1..7}.jpg.

Each collector of src/collectors.json is 2-3 pictures of the posters ({frames: [[vol, cell], ...]})
that the game swaps as the phone tilts (lenticular card). Same grids as tools/build_stickers.py.
Pictures made on purpose (Gemini) replace the poster crops of a card (KK = 01..20):
  art/source/collectors/KK-1.png, KK-2.png, KK-3.png  one picture per step (png/jpg/webp), or
  art/source/collectors/KK.png                          one wide picture, steps side by side.
They are centre-cropped to a 5:4 card and resized to 800 x 640.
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
    find = lambda stem: next((p for e in ('png', 'jpg', 'jpeg', 'webp') for p in [SRC / f'{stem}.{e}'] if p.exists()), None)
    n = len(c['steps'])
    parts = [find(f'{k + 1:02d}-{f + 1}') for f in range(n)]
    own = find(f'{k + 1:02d}')
    def card(im):
        # centre crop to a 5:4 card (drops the edges, where Gemini sometimes writes titles)
        w, h = im.size
        cw, ch = (w, round(w * 0.8)) if w * 0.8 <= h else (round(h * 1.25), h)
        im = im.crop(((w - cw) // 2, (h - ch) // 2, (w - cw) // 2 + cw, (h - ch) // 2 + ch))
        return im.resize((800, 640), Image.LANCZOS)
    if all(parts):
        crops = [card(Image.open(p).convert('RGB')) for p in parts]
        own = True
    elif own:
        im = Image.open(own).convert('RGB')
        pw = im.width // n
        m = round(pw * 0.012)  # skip the thin dividing line between panels
        crops = [card(im.crop((f * pw + m, 0, (f + 1) * pw - m, im.height))) for f in range(n)]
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
