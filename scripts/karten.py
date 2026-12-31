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


def countries(near, tol_near, tol_far, box, small):
    """Länder als Flächen. Gemeinsame Grenzen werden nur einmal vereinfacht, damit keine Lücken entstehen."""
    feats = load('ne_10m_admin_0_countries_deu')
    rs = [(f['properties'], [tuple(q[:2]) for q in r[:-1]]) for f in feats for r in rings(f['geometry'])]
    nb = {}
    for _, r in rs:
        for i, q in enumerate(r):
            nb.setdefault(q, set()).update((r[i - 1], r[(i + 1) % len(r)]))
    memo = {}

    def arc(a):
        rev = a[0] > a[-1] or (a[0] == a[-1] and a[1] > a[-2])
        a = tuple(reversed(a)) if rev else tuple(a)
        if a not in memo:
            m = a[len(a) // 2]
            fine = near[0] <= m[0] <= near[2] and near[1] <= m[1] <= near[3]
            h = len(a) // 2
            # geschlossene Inseln in zwei Hälften, sonst fallen sie auf einen Punkt zusammen
            parts = [a[: h + 1], a[h:]] if a[0] == a[-1] else [a]
            out = []
            for x in parts:
                out += simplify(list(x), tol_near if fine else tol_far)[:-1]
            memo[a] = out + [a[-1]]
        o = memo[a]
        return o[::-1] if rev else o

    by = {}
    for p, r in rs:
        w = max(q[0] for q in r) - min(q[0] for q in r)
        inside = near[0] <= r[0][0] <= near[2] and near[1] <= r[0][1] <= near[3]
        if w < (small if inside else small * 4):
            continue
        cut = [i for i, q in enumerate(r) if len(nb[q]) > 2] or [r.index(min(r))]
        out = []
        for j, i in enumerate(cut):
            e = cut[(j + 1) % len(cut)]
            a = r[i:e + 1] if e > i else r[i:] + r[: e + 1]
            out += arc(a)[:-1]
        c = clip_poly(out, box)
        if len(c) > 2:
            c = c + [c[0]]
            by.setdefault(p['ADM0_A3'], [p, []])[1].append(flat(c, 100 if not inside else 1000) + [0 if not inside else 1])
    short = {'Republik China': 'Taiwan', 'Republik Zypern': 'Zypern', 'Vereinigte Arabische Emirate': 'Emirate', 'Bosnien und Herzegowina': 'Bosnien', 'Volksrepublik China': 'China', 'Vereinigtes Königreich': 'Großbritannien', 'Demokratische Republik Kongo': 'Kongo'}
    res = []
    for p, r in by.values():
        name = short.get(p['NAME_DE'], p['NAME_DE'])
        # [Name, Farbe, Rang, Länge, Breite der Beschriftung, Ringe (letzte Zahl: 1 = Tausendstel, 0 = Hundertstel Grad)]
        res.append([name if p['TYPE'] != 'Dependency' and p['LABELRANK'] <= 6 else '', p['MAPCOLOR7'], p['LABELRANK'], round(p['LABEL_X'] * 100), round(p['LABEL_Y'] * 100), r])
    return res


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
# Orte, die jeder kennt: nur sie stehen in der Weitansicht
KNOWN = set("""Berlin Hamburg München Köln Frankfurt Stuttgart Düsseldorf Leipzig Dortmund Essen Bremen Dresden Hannover Nürnberg Bonn Münster Mannheim Karlsruhe
Augsburg Aachen Kiel Lübeck Erfurt Mainz Kassel Rostock Freiburg Koblenz Trier Würzburg Heidelberg Regensburg Ulm Saarbrücken Göttingen Magdeburg Osnabrück Flensburg Konstanz
Wien Salzburg Innsbruck Graz Linz Zürich Bern Basel Genf Amsterdam Rotterdam Utrecht Maastricht Brüssel Antwerpen Brügge Lüttich Luxemburg Paris Lyon Marseille Nizza Bordeaux Toulouse Straßburg Lille Nantes
London Liverpool Manchester Edinburgh Glasgow Dublin Madrid Barcelona Valencia Sevilla Bilbao Málaga Lissabon Porto Rom Mailand Venedig Florenz Neapel Turin Genua Bologna Palermo Verona
Prag Warschau Krakau Danzig Breslau Budapest Bratislava Zagreb Ljubljana Sarajevo Belgrad Sofia Bukarest Athen Tirana Skopje Istanbul Ankara Izmir Antalya Kiew Odessa Minsk Riga Vilnius Tallinn Helsinki
Stockholm Oslo Kopenhagen Göteborg Malmö Bergen Tunis Algier Marrakesch Casablanca Tripolis Moskau""".split()) | {'Den Haag', 'Sankt Petersburg'}
own.update({'İzmir': 'Izmir', 'Genève': 'Genf', 'Brugge': 'Brügge', 'Freiburg im Breisgau': 'Freiburg', 'Frankfurt (Main)': 'Frankfurt'})
# außerhalb des Europa-Ausschnitts: (GeoNames-Name, Land) → deutscher Name
FAR = {('Ankara', 'TR'): 'Ankara', ('Aleppo', 'SY'): 'Aleppo', ('Damascus', 'SY'): 'Damaskus', ('Beirut', 'LB'): 'Beirut', ('Jerusalem', 'IL'): 'Jerusalem', ('Amman', 'JO'): 'Amman', ('Cairo', 'EG'): 'Kairo', ('Alexandria', 'EG'): 'Alexandria', ('Luxor', 'EG'): 'Luxor',
       ('Aswan', 'EG'): 'Assuan', ('Khartoum', 'SD'): 'Khartum', ('Addis Ababa', 'ET'): 'Addis Abeba', ('Nairobi', 'KE'): 'Nairobi', ('Mombasa', 'KE'): 'Mombasa', ('Dar es Salaam', 'TZ'): 'Daressalam', ('Lusaka', 'ZM'): 'Lusaka', ('Harare', 'ZW'): 'Harare',
       ('Johannesburg', 'ZA'): 'Johannesburg', ('Cape Town', 'ZA'): 'Kapstadt', ('Durban', 'ZA'): 'Durban', ('Baghdad', 'IQ'): 'Bagdad', ('Tehran', 'IR'): 'Teheran', ('Riyadh', 'SA'): 'Riad', ('Mecca', 'SA'): 'Mekka', ('Dubai', 'AE'): 'Dubai', ('Moscow', 'RU'): 'Moskau',
       ('Tbilisi', 'GE'): 'Tiflis', ('Tripoli', 'LY'): 'Tripolis', ('Casablanca', 'MA'): 'Casablanca', ('Marrakesh', 'MA'): 'Marrakesch', ('Lagos', 'NG'): 'Lagos', ('Kinshasa', 'CD'): 'Kinshasa', ('Mumbai', 'IN'): 'Mumbai', ('Delhi', 'IN'): 'Delhi'}
orte = []
seen = set()
rows = sorted(((o.get(9, 0), o.get(3), o.get(2), (o.get(7) or ''), lon, lat) for o, lon, lat in cities()), key=lambda r: -r[0])
for pop, cc, name, kind, lon, lat in rows:
    far = FAR.get((name, cc))
    n = far or own.get(name, name)
    inside = E[0] < lon < E[2] and E[1] < lat < E[3]
    if kind.startswith('PPLX') or not (far or inside):
        continue
    known = bool(far or n in KNOWN) and n not in seen
    if known or (inside and pop >= (15000 if cc in NEAR else 100000)):
        seen.add(n)
        orte.append((known, pop, n, lon, lat))
orte.sort(key=lambda r: (not r[0], -r[1]))
print('nicht gefunden:', (KNOWN | set(FAR.values())) - seen)
WORLD = (-25, -36, 125, 72)
SEEN = {'Vänern', 'Vättern', 'Mälaren', 'IJsselmeer', 'Bodensee', 'Lake Constance', 'Lac Léman', 'Lake Geneva', 'Lago di Garda', 'Lake Garda', 'Lake Balaton', 'Balaton', 'Lake Van', 'Van Gölü', 'Tuz Gölü', 'Dead Sea', 'Lake Nasser'}
lakes = []
for f in load('ne_10m_lakes'):
    p = f['properties']
    if (p.get('scalerank') or 9) <= 1 or p.get('name') in SEEN:
        for r in rings(f['geometry']):
            c = clip_poly(simplify(r[:-1], 0.01), WORLD)
            if len(c) > 5:
                lakes.append(flat(c + [c[0]], 100))
# Bundesländer und Kantone als feine Linien, Namen nur für Deutschland und Österreich
STATES = {'DEU', 'AUT', 'CHE', 'BEL', 'NLD', 'POL', 'CZE'}
laender1 = []
for f in load('ne_10m_admin_1_states_provinces'):
    p = f['properties']
    if p['adm0_a3'] in ('DEU', 'AUT') and p['name_de'] not in ('Berlin', 'Hamburg', 'Freie Hansestadt Bremen', 'Wien'):
        laender1.append([p['name_de'], round(p['longitude'] * 1000), round(p['latitude'] * 1000)])
save('karte.json', {
    'laender': countries((-6, 42, 20, 60), 0.008, 0.05, WORLD, 0.08),
    'seen': lakes,
    'linien': lines('ne_10m_admin_1_states_provinces_lines', (-2, 42, 20, 56), 0.008, 1000, lambda p: p['ADM0_A3'] in STATES),
    'regionen': laender1,
    'fluesse': lines('ne_10m_rivers_lake_centerlines', (-2, 42, 20, 56), 0.004, 1000, river) + lines('ne_10m_rivers_europe', (3, 46, 16, 55.5), 0.004, 1000, lambda p: 0 < (p.get('scalerank') or 99) <= 10),
    # [Name, Länge, Breite, Einwohner in Tausend, 1 = allgemein bekannt]
    'orte': [[n, round(x * 1000), round(y * 1000), round(p / 1000), int(k)] for k, p, n, x, y in orte],
})
print(len(orte), [x[2] for x in orte if x[0]])
