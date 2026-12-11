"""Prepare transparent logo + compact tatreez motif for auth pages."""
from collections import deque
from pathlib import Path

from PIL import Image

root = Path(__file__).resolve().parents[1]
out_dir = root / 'public' / 'images' / 'auth'
out_dir.mkdir(parents=True, exist_ok=True)


def is_ivory(r, g, b, a):
    if a < 8:
        return True
    if min(r, g, b) >= 195 and abs(r - g) < 35 and abs(g - b) < 35 and (r + g + b) / 3 > 210:
        return True
    return False


def flood_clear_ivory(im):
    w, h = im.size
    px = im.load()
    visited = [[False] * w for _ in range(h)]
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            q.append((x, y))
            visited[y][x] = True
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x]:
                q.append((x, y))
                visited[y][x] = True
    while q:
        x, y = q.popleft()
        r, g, b, a = px[x, y]
        if not is_ivory(r, g, b, a):
            continue
        px[x, y] = (r, g, b, 0)
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                visited[ny][nx] = True
                q.append((nx, ny))
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a and min(r, g, b) >= 228 and abs(r - g) < 18 and abs(g - b) < 18:
                px[x, y] = (r, g, b, 0)
    return im


def clear_ivory_pixels(im):
    px = im.load()
    w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if r > 230 and g > 220 and b > 210:
                px[x, y] = (r, g, b, 0)
            elif r > 210 and g > 200 and b > 190 and abs(r - g) < 25 and abs(g - b) < 25:
                bright = (r + g + b) / 3
                alpha = int(max(0, min(255, (235 - bright) * 10)))
                px[x, y] = (r, g, b, alpha)
    return im


logo = Image.open(root / 'abu-kharma-login-assets' / 'images' / 'logo.png').convert('RGBA')
flood_clear_ivory(logo)
bbox = logo.getbbox()
if bbox:
    x0, y0, x1, y1 = bbox
    w, h = logo.size
    logo = logo.crop((max(0, x0 - 2), max(0, y0 - 2), min(w, x1 + 2), min(h, y1 + 2)))
logo.save(out_dir / 'logo-transparent.png', 'PNG')
print('logo', logo.size)

border = Image.open(root / 'abu-kharma-login-assets' / 'images' / 'tatreez-border.png').convert('RGBA')
bw, bh = border.size
unit = max(bh, int(bh * 1.35))
best = None
best_score = -1
step = max(1, bw // 40)
for x in range(0, bw - unit, step):
    crop = border.crop((x, 0, x + unit, bh))
    cp = crop.load()
    score = 0
    for yy in range(bh):
        for xx in range(0, unit, 2):
            r, g, b, a = cp[xx, yy]
            if r > 80 and r > g * 1.2 and r > b * 1.2 and (r + g + b) / 3 < 180:
                score += 1
    if score > best_score:
        best_score = score
        best = crop

motif = clear_ivory_pixels(best.copy())
motif = motif.resize((motif.width * 3, motif.height * 3), Image.Resampling.NEAREST)
motif.save(out_dir / 'tatreez-motif.png', 'PNG')
print('motif', motif.size, 'score', best_score)
