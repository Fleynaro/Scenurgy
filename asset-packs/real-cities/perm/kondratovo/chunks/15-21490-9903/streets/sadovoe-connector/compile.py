"""Fit the surveyed cross-drive without changing its original centreline.

Photos provide relative widths and clear shoulder types with an approximately
3 m absolute lateral bias. The offsets are transposed to the existing road
basis, not used to shift the road or original lawn. Regeneration is offline.
"""
import argparse
import json
import math
import runpy
from pathlib import Path
from shapely import constrained_delaunay_triangles, make_valid
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

HERE = Path(__file__).resolve().parent
TILE = HERE.parent.parent
LIB = runpy.run_path(str(TILE.parent / 'south-pedestrian-crossings' / 'compile-aprons.py'))
OUT = HERE / 'surfaces.generated.json'
CELL = box(-288, -192, -192, -96)
# [station, north carriage, south carriage, north footway, south unpaved]
# West mouth splays on both sides; no southern sidewalk is extrapolated.
PROFILE = [
    (3.9, 3.17, 3.05, 1.38, 1.22), (5.7, 2.62, 2.64, 1.52, 1.13),
    (8.5, 2.42, 2.34, 1.55, 1.30), (13.7, 2.37, 2.33, 1.60, 1.31),
    (21.9, 2.41, 2.36, 1.58, 1.43), (25.2, 2.52, 2.50, 1.52, 1.26),
    (27.8, 2.80, 2.76, 1.42, 1.05), (29.4, 3.02, 2.98, 1.36, .86),
]


def geom(shape):
    pieces = []
    for p in LIB['polys'](make_valid(shape)):
        if p.area <= .022:
            continue
        for t in constrained_delaunay_triangles(p).geoms:
            points = sorted(tuple(round(v * 1000) for v in q) for q in list(t.exterior.coords)[:3])
            if len(set(points)) != 3:
                continue
            a, b, c = points
            if abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) > 25:
                pieces.append(points)
    return dict(areaM2=round(shape.area, 3), triangles=sorted(pieces))


def wire(points):
    return [[round(x * 1000), round(z * 1000)] for x, z in points]


def compile_data():
    raw = json.loads((TILE / 'archive-inventory.json').read_text(encoding="utf-8"))
    data = raw['streets']
    road = next(f for f in data if f['kind'] == 'road' and f['id'] == '15231247')
    assert road['cls'] == '8' and road['lines'][0] == [[-22960, -15597], [-19659, -15819]]
    assert any(f['kind'] == 'green' and f['id'] == '1667475' for f in data)
    a, b = LIB['metres'](road['lines'][0])
    dx, dz = b[0] - a[0], b[1] - a[1]
    d = math.hypot(dx, dz)
    t = dx / d, dz / d
    n = -dz / d, dx / d
    def p(i, off):
        return a[0] + t[0]*i + n[0]*off, a[1] + t[1]*i + n[1]*off
    north = [p(u, left) for u, left, _, _, _ in PROFILE]
    south = [p(u, -right) for u, _, right, _, _ in PROFILE]
    walk = [p(u, left + w) for u, left, _, w, _ in PROFILE]
    # Close only narrow residual ground against the mapped lawn edge. Sample
    # every source vertex along the same unchanged station axis so a linear
    # envelope cannot leave a green sliver between original and new meshes.
    lawn_row = next(f for f in data if f['kind'] == 'green' and f['id'] == '1667475')
    rings = [LIB['metres'](q) for poly in lawn_row['polys'] for q in poly['rings']]
    lawn = LIB['archive_cover']([lawn_row], CELL)
    def station(q):
        return (q[0]-a[0])*t[0]+(q[1]-a[1])*t[1]
    samples = sorted(set(q[0] for q in PROFILE) |
                     {min(PROFILE[-1][0], max(PROFILE[0][0],station(q))) for ring in rings for q in ring})
    turf = []
    for u in samples:
        A,B=next((A,B) for A,B in zip(PROFILE,PROFILE[1:]) if A[0] <= u <= B[0])
        f=(u-A[0])/(B[0]-A[0])
        side=(1-f)*A[2]+f*B[2]
        width=(1-f)*A[4]+f*B[4]
        ray=LineString([p(u,-side),p(u,-side-2.25)])
        cut=lawn.intersection(ray)
        if not cut.is_empty:
            # Crossing at most 2.25 m toward a visible grass continuation.
            # Clip it back to the untouched source polygon below.
            width=max(width,ray.project(cut.representative_point())+.04)
        turf.append(p(u,-side-width))
    def band(out, inn):
        return Polygon(out + inn[::-1]).intersection(CELL)
    shapes = road_band, walk_band, turf_band = band(north,south),band(walk,north),band(turf,south)
    target=unary_union(shapes).envelope.buffer(3)
    blocked = LIB['archive_cover'](data, target)
    road_fill, walk_fill, verge_fill = [geom(a.difference(blocked)) for a in shapes]
    assert 18 < road_fill['areaM2'] < 49
    assert 32 < walk_fill['areaM2'] < 45
    assert 5 < verge_fill['areaM2'] < 55
    assert all(CELL.covers(Point(q)) for c in (north,south) for q in c)
    return dict(sourceTile=raw['key'],sourceRoad=road['id'],cell='x-3-z-2',profile=PROFILE,
                north=wire(north),south=wire(south),road=road_fill,walk=walk_fill,verge=verge_fill,
                northCurbM=round(LineString(north).length,3),southCurbM=round(LineString(south).length,3))


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--check', action='store_true')
    encoded = json.dumps(compile_data(), separators=(',', ':')) + '\n'
    if args.parse_args().check:
        if OUT.read_text(encoding="utf-8") != encoded:
            raise SystemExit("The cross-drive's checked surface receipt changed")
    else:
        OUT.write_text(encoded, encoding="utf-8")
