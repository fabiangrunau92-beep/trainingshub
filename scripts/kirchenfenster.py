"""Erzeugt src/theme/kirchenfenster.svg: Glasmosaik (Voronoi) mit Bleiruten. Aufruf: python3 scripts/kirchenfenster.py <ziel>"""
import math, random, sys
W, H = 400, 860
random.seed(5)
pts = []
while len(pts) < 105:
    p = (random.uniform(-20, W + 20), random.uniform(-20, H + 20))
    if all(math.dist(p, q) > 42 for q in pts):
        pts.append(p)
    elif random.random() < .002:
        break
COL = [(38, 62, 150), (24, 84, 128), (108, 28, 60), (134, 34, 44), (28, 98, 78), (78, 38, 132), (150, 96, 26), (52, 44, 128)]
def cell(p):
    poly = [(-30, -30), (W + 30, -30), (W + 30, H + 30), (-30, H + 30)]
    for q in pts:
        if q == p: continue
        mx, my, nx, ny = (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, q[0] - p[0], q[1] - p[1]
        side = lambda a: (a[0] - mx) * nx + (a[1] - my) * ny
        out = []
        for a, b in zip(poly, poly[1:] + poly[:1]):
            sa, sb = side(a), side(b)
            if sa <= 0: out.append(a)
            if sa * sb < 0:
                t = sa / (sa - sb); out.append((a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])))
        poly = out
    return poly
g = ''
for p in pts:
    c = random.choice(COL)
    # Licht fällt von oben ein
    k = (.82 - .38 * p[1] / H) * random.uniform(.8, 1.08)
    g += '<path fill="#%02x%02x%02x" d="M%sZ"/>' % (*[int(v * k) for v in c], 'L'.join('%.0f %.0f' % a for a in cell(p)))
open(sys.argv[1], 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice" stroke="#07050E" stroke-width="3.5" stroke-linejoin="round">{g}</svg>')
