"""Erzeugt die Kartengrundlagen in src/lib/geo (ohne Kartendienst, alles liegt in der App).
Quellen: Natural Earth (gemeinfrei, github.com/nvkelso/natural-earth-vector, geojson/) und
GeoNames-Orte aus dem npm-Paket all-the-cities (Daten CC BY 4.0, cities.pbf).
Aufruf: python3 -I scripts/karten.py <Ordner mit ne_*.json> <cities.pbf> <Zielordner>"""
import json, math, os, sys

SRC, PBF, OUT = sys.argv[1:4]
load = lambda n: json.load(open(os.path.join(SRC, n + '.json')))['features']


def rings(g):
    if not g:
        return
    t, c = g['type'], g['coordinates']
    if t == 'Polygon':
        yield from c
    elif t == 'MultiPolygon':
        for p in c:
            yield from p
    elif t == 'LineString':
        yield c
    elif t == 'MultiLineString':
        yield from c


def simplify(p, tol):
    """Douglas-Peucker"""
    if len(p) < 3:
        return p
    keep = {0, len(p) - 1}
    st = [(0, len(p) - 1)]
    while st:
        a, b = st.pop()
        (x0, y0), (x1, y1) = p[a][:2], p[b][:2]
        dx, dy = x1 - x0, y1 - y0
        L = dx * dx + dy * dy
        best, bi = 0, None
        for i in range(a + 1, b):
            x, y = p[i][:2]
            t = max(0, min(1, ((x - x0) * dx + (y - y0) * dy) / L)) if L else 0
            d = math.hypot(x - x0 - t * dx, y - y0 - t * dy)
            if d > best:
                best, bi = d, i
        if bi and best > tol:
            keep.add(bi)
            st += [(a, bi), (bi, b)]
    return [p[i] for i in sorted(keep)]


def clip_poly(p, box):
    """Sutherland-Hodgman gegen ein Rechteck"""
    x0, y0, x1, y1 = box
    for ax, lim, sign in ((0, x0, 1), (0, x1, -1), (1, y0, 1), (1, y1, -1)):
        out = []
        for i, b in enumerate(p):
            a = p[i - 1]
            ia, ib = (a[ax] - lim) * sign >= 0, (b[ax] - lim) * sign >= 0
            if ia != ib:
                t = (lim - a[ax]) / (b[ax] - a[ax])
                out.append([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])])
            if ib:
                out.append(b[:2])
        p = out
        if not p:
            return p
    return p


def clip_line(p, box):
    """Stücke der Linie im Rechteck (ganze Punkte genügen)"""
    x0, y0, x1, y1 = box
    cur = []
    for q in p:
        if x0 <= q[0] <= x1 and y0 <= q[1] <= y1:
            cur.append(q[:2])
        else:
            if len(cur) > 1:
                yield cur
            cur = []
    if len(cur) > 1:
        yield cur


def flat(p, k):
    """[lon, lat, …] als ganze Zahlen, ab dem zweiten Punkt als Differenz"""
    out, px, py = [], 0, 0
    for i, (x, y) in enumerate(p):
        a, b = round(x * k), round(y * k)
        if i and a == px and b == py:
            continue
        out += [a - px, b - py]
        px, py = a, b
    return out


def lines(name, box, tol, k, ok=lambda p: True):
    out = []
    for f in load(name):
        if ok(f['properties']):
            for r in rings(f['geometry']):
                for c in clip_line(r, box):
                    out.append(flat(simplify(c, tol), k))
    return [x for x in out if len(x) >= 4]


def land(name, box, tol, k, small):
    out = []
    for f in load(name):
        for r in rings(f['geometry']):
            c = clip_poly(r, box)
            if len(c) > 3 and max(q[0] for q in c) - min(q[0] for q in c) > small:
                out.append(flat(simplify(c, tol), k))
    return [x for x in out if len(x) >= 8]


def cities():
    b = open(PBF, 'rb').read()
    pos = lon = lat = 0

    def varint():
        nonlocal pos
        r = s = 0
        while True:
            c = b[pos]
            pos += 1
            r |= (c & 127) << s
            s += 7
            if c < 128:
                return r

    zz = lambda v: (v >> 1) ^ -(v & 1)
    while pos < len(b):
        end = varint()
        end += pos
        o = {}
        while pos < end:
            key = varint()
            tag, wt = key >> 3, key & 7
            if wt == 2:
                n = varint()
                o[tag] = b[pos:pos + n].decode()
                pos += n
            elif wt == 0:
                v = varint()
                if tag == 10:
                    lon += zz(v)
                elif tag == 11:
                    lat += zz(v)
                else:
                    o[tag] = v
            else:
                raise SystemExit(f'unbekanntes Feld {tag}/{wt}')
        yield o, lon / 1e5, lat / 1e5


def save(name, d):
    p = os.path.join(OUT, name)
    json.dump(d, open(p, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(name, os.path.getsize(p) // 1024, 'KB')


# Europa genauer, Asien grob (für den Weg des Jahres), Flüsse und Orte rund um Deutschland fein
E = (-12, 34, 32, 61)
river = lambda p: (p.get('scalerank') or 99) <= 7 and p.get('featurecla') == 'River'
NEAR = {'DE', 'AT', 'CH', 'NL', 'BE', 'LU'}
own = {'Saint Petersburg': 'Sankt Petersburg', 'Kyiv': 'Kiew', 'Zulpich': 'Zülpich', 'Tangier': 'Tanger', 'Algiers': 'Algier', 'Genoa': 'Genua', 'Padova': 'Padua', 'Lyon': 'Lyon', 'Cologne': 'Köln', 'Munich': 'München', 'Nuremberg': 'Nürnberg', 'Hannover': 'Hannover', 'Vienna': 'Wien', 'Brussels': 'Brüssel', 'The Hague': 'Den Haag', 'Zürich': 'Zürich', 'Geneva': 'Genf', 'Prague': 'Prag', 'Warsaw': 'Warschau', 'Copenhagen': 'Kopenhagen', 'Rome': 'Rom', 'Milan': 'Mailand', 'Venice': 'Venedig', 'Florence': 'Florenz', 'Naples': 'Neapel', 'Turin': 'Turin', 'Lisbon': 'Lissabon', 'Athens': 'Athen', 'Belgrade': 'Belgrad', 'Bucharest': 'Bukarest', 'Strasbourg': 'Straßburg', 'Luxembourg': 'Luxemburg', 'Antwerpen': 'Antwerpen', 'Liège': 'Lüttich', 'Nice': 'Nizza', 'Gdańsk': 'Danzig', 'Wrocław': 'Breslau', 'Poznań': 'Posen', 'Kraków': 'Krakau', 'Frankfurt am Main': 'Frankfurt'}
orte = []
for o, lon, lat in cities():
    pop, cc = o.get(9, 0), o.get(3)
    if not (E[0] < lon < E[2] and E[1] < lat < E[3]) or (o.get(7) or '').startswith('PPLX'):
        continue
    if pop >= (15000 if cc in NEAR else 100000):
        orte.append((pop, own.get(o[2], o[2]), lon, lat))
orte.sort(reverse=True)
save('karte.json', {
    'land': land('ne_50m_land', E, 0.02, 100, 0.12) + land('ne_50m_land', (E[2], 5, 125, E[3]), 0.06, 100, 0.5) + land('ne_50m_land', (E[0], 5, E[2], E[1]), 0.06, 100, 0.5),
    'grenzen': lines('ne_10m_admin_0_boundary_lines_land', (-2, 42, 20, 56), 0.008, 1000),
    'fluesse': lines('ne_10m_rivers_lake_centerlines', (-2, 42, 20, 56), 0.004, 1000, river) + lines('ne_10m_rivers_europe', (3, 46, 16, 55.5), 0.004, 1000, lambda p: 0 < (p.get('scalerank') or 99) <= 10),
    'orte': [[n, round(x * 1000), round(y * 1000), round(p / 1000)] for p, n, x, y in orte],
})
print(len(orte), [x[1] for x in orte[:60]])
