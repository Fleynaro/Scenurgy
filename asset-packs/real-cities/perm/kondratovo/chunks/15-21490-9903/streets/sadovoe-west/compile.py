"""Fit the surveyed southwest branch mouth, preserving the road and walking axes.
Only uncovered pavement is added. Surface wear has no depth or collider.
"""
import argparse
import json
import runpy
from pathlib import Path
from shapely import constrained_delaunay_triangles, make_valid
from shapely.geometry import Polygon, Point, box

HERE = Path(__file__).resolve().parent
TILE = HERE.parent.parent
LIB = runpy.run_path(str(TILE.parent / 'south-pedestrian-crossings' / 'compile-aprons.py'))
OUT = HERE / 'surfaces.generated.json'
# Native gameplay cell. The three v1 positions are from reciprocal public photographs.
CELL = box(-288, -192, -192, -96)
RAW_APRON = Polygon([
    (-233.7, -175.65), (-232.85, -173.75), (-233.08, -171.30),
    (-234.05, -170.00), (-233.60, -168.68), (-232.36, -168.24),
    (-231.04, -166.79), (-229.88, -167.20), (-228.35, -169.05),
    (-227.23, -171.68), (-226.86, -173.28), (-228.50, -174.11),
    (-231.18, -174.64),
])
RAW_WEAR = Polygon([
    (-230.71, -173.31), (-232.45, -172.01), (-231.28, -169.27),
    (-230.44, -169.82), (-229.41, -170.78), (-230.03, -171.35),
])


def triangulate(shape):
    result = []
    for polygon in LIB['polys'](make_valid(shape)):
        for t in constrained_delaunay_triangles(polygon).geoms:
            points = sorted(tuple(round(n * 1000) for n in p) for p in list(t.exterior.coords)[:3])
            if len(set(points)) == 3:
                a, b, c = points
                area2 = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
                if abs(area2) > 25:
                    result.append(points)
    return dict(areaM2=round(shape.area, 3), triangles=sorted(result))


def compile_data():
    raw = json.loads((TILE / 'archive-inventory.json').read_text(encoding='utf-8'))
    data = raw['streets']
    junction = {'3495268', '11852078'}
    found = {f['id'] for f in data if f['kind'] == 'road'}
    if not junction <= found:
        raise ValueError('The two previously observed road records are missing')
    line_seeds = [LIB['metres'](f['lines'][0]) for f in data if f['id'] in junction]
    if not all(any(Point(p).distance(Point(-228.02, -169.30)) < .05 for p in a) for a in line_seeds):
        raise ValueError('Expected source node has moved; do not generate a guessed junction')
    base = LIB['archive_cover'](data, RAW_APRON.envelope.buffer(4))
    road = LIB['archive_cover']([f for f in data if f['kind'] == 'road'], RAW_APRON.envelope.buffer(4))
    blocked = LIB['archive_cover']([f for f in data if f['kind'] in {'green', 'walk', 'parking'}], RAW_APRON.envelope.buffer(4))
    apron = RAW_APRON.intersection(CELL).difference(base)
    # Tiny isolated survey uncertainty slivers are not patched. A valid piece actually
    # touches an existing road, is outside the previous meshes, and is off the verified lawn.
    from shapely.ops import unary_union
    apron = unary_union([p for p in LIB['polys'](apron) if p.area >= .025 and p.distance(road) < .02])
    wear = RAW_WEAR.intersection(road.union(apron)).difference(blocked).intersection(CELL)
    if apron.area < .25 or apron.area > 20 or wear.area < 1:
        raise ValueError(f'Unexpected photograph residual: apron={apron.area}, wear={wear.area}')
    return dict(cell='x-3-z-2', sourceTile='15/21490/9903', apron=triangulate(apron), wear=triangulate(wear))


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--check', action='store_true')
    encoded = json.dumps(compile_data(), separators=(',', ':')) + '\n'
    if args.parse_args().check:
        if OUT.read_text(encoding='utf-8') != encoded:
            raise SystemExit('Surfaces no longer match their source')
    else:
        OUT.write_text(encoded, encoding='utf-8')
