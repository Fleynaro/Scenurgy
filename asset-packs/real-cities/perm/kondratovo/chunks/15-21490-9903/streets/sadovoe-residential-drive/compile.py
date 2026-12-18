"""Compile the measured Sadovoe east-drive shoulder without moving the map.

Knots are ENU metres. The ramp and pavement fragments are the *uncovered*
part of the dated photographic widths; source road, walking and green meshes
are not replaced. No image, downloaded data or network is needed here.
"""
import argparse
import json
import runpy
from pathlib import Path
from shapely import constrained_delaunay_triangles, make_valid
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

HERE = Path(__file__).resolve().parent
TILE = HERE.parent.parent
LIB = runpy.run_path(str(TILE.parent / 'south-pedestrian-crossings' / 'compile-aprons.py'))
OUT = HERE / 'surfaces.generated.json'
CELL = box(-192, -192, -96, -96)
# [north, carriage edge, outside paved edge]. The outer edge only adds
# fragments where there is neither an original walking ribbon nor a lawn.
PROFILE = [
    (-159.70, -157.55, -158.69), (-157.55, -157.94, -159.08),
    (-155.25, -157.87, -159.34), (-151.31, -157.27, -159.18),
    (-147.00, -156.92, -158.73), (-142.81, -156.70, -158.53),
    (-140.45, -156.10, -158.22), (-137.75, -156.62, -159.05),
    (-135.42, -156.66, -159.47), (-133.34, -156.74, -159.08),
]
GRAVEL = Polygon([
    (-156.90, -140.62), (-153.09, -140.55), (-151.41, -138.23),
    (-150.35, -135.95), (-150.20, -134.37), (-150.09, -132.41), (-157.52, -132.34),
])
PASSAGES = {'1705046', '10074321', '14227597'}


def point_mm(p):
    return [round(v * 1000) for v in p]


def nontrivial(shape):
    return unary_union([p for p in LIB['polys'](make_valid(shape)) if p.area >= .025])


def triangulate(shape):
    triangles = []
    for polygon in LIB['polys'](make_valid(shape)):
        for t in constrained_delaunay_triangles(polygon).geoms:
            points = sorted(point_mm(v) for v in list(t.exterior.coords)[:3])
            if len({tuple(v) for v in points}) != 3:
                continue
            a, b, c = points
            if abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) > 25:
                triangles.append(points)
    return dict(areaM2=round(shape.area, 3), triangles=sorted(triangles))


def lines(shape):
    if shape.geom_type == "LineString" and shape.length > .07:
        yield shape
    else:
        for c in getattr(shape, "geoms", ()):
            yield from lines(c)


def fixed_edge(data):
    """Where the photo curb is within its fit tolerance of a mapped lawn/walk
    edge, take the boundary that exists physically in the archive. Keep the
    raw photo knots as evidence. In particular a 0.6 m northeastward margin
    on the old small lawn must not remain as a slit in front of the kerb.
    Preserve the archive grade rather than paint over the lawn polygon.
    """
    west_green = [f for f in data if f['kind'] == 'green' and f['id'] in {'3836557', '3873460'}]
    green = LIB['archive_cover'](west_green, box(-161, -161, -153, -131))
    walk = next(f for f in data if f['kind'] == 'walk' and f['id'] == '5923235')
    part = next((a, b) for line in walk['lines'] for a, b in zip(line, line[1:])
                if abs(a[1]-b[1]) > 1200 and min(a[0], b[0]) > -16000)
    support = green.union(unary_union(LIB['ribbon'](LIB['metres'](part), 1.6)))
    samples = sorted({z for z, _, _ in PROFILE} | {k/2 for k in range(-319, -266)})
    edge, outer = [], []
    for z in samples:
        a, b = next((a, b) for a, b in zip(PROFILE, PROFILE[1:]) if a[0] <= z <= b[0])
        t = (z - a[0]) / (b[0] - a[0])
        curb = (1-t)*a[1]+t*b[1]
        x = curb
        strip = support.intersection(LineString([(-161, z), (-152, z)]))
        for seg in lines(strip):
            left, right=seg.bounds[0],seg.bounds[2]
            if left < curb + .045 and curb < right < curb + .97:
                x = max(x, right)
        edge.append((x, z))
        outer.append(((1-t)*a[2]+t*b[2], z))
    return edge, outer


def compile_data():
    raw = json.loads((TILE / 'archive-inventory.json').read_text(encoding="utf-8"))
    data = raw['streets']
    road = next(f for f in data if f['kind'] == 'road' and f['id'] == '10663828')
    axis = LineString(LIB['metres'](road['lines'][0]))
    assert road['cls'] == '8' and axis.distance(Point(-149.89, -141.37)) < .001
    edge, outer = fixed_edge(data)
    inner = []
    for _, z in edge:
        cross_section = axis.intersection(LineString([(-166, z), (-140, z)]))
        if cross_section.geom_type != "Point":
            raise ValueError(f"Unmatched or ambiguous registered road station at N={z}")
        inner.append((cross_section.x, z))
    road_envelope = Polygon(edge + inner[::-1]).intersection(CELL)
    foot_envelope = Polygon(edge + outer[::-1]).intersection(CELL)
    cover = LIB['archive_cover'](data, road_envelope.union(foot_envelope).envelope.buffer(3))
    road_wing = nontrivial(road_envelope.difference(cover))
    foot = nontrivial(foot_envelope.difference(cover))
    gravel = nontrivial(road_wing.intersection(GRAVEL))
    asphalt = nontrivial(road_wing.difference(gravel))
    gate = [f for f in data if f['kind'] == 'walk' and f['id'] in PASSAGES]
    assert len({f['id'] for f in gate}) == len(PASSAGES)
    walk_gates = LIB['archive_cover'](gate, LineString(edge).envelope.buffer(3)).buffer(.09)
    curb = [list(c.coords) for c in lines(LineString(edge).difference(walk_gates).intersection(CELL))]
    curb_m = sum(LineString(c).length for c in curb)
    assert 20 < curb_m < 30
    assert 55 < road_wing.area < 120 and 0.25 < foot.area < 55 and 8 < gravel.area < 43
    assert asphalt.intersection(gravel).area < 1e-8
    assert all(cover.intersection(poly).area < 1e-8 for poly in (road_wing, foot))
    return dict(sourceTile=raw['key'],cell='x-2-z-2',sourceRoad='10663828',
                profile=PROFILE,asphalt=triangulate(asphalt),gravel=triangulate(gravel),
                pavement=triangulate(foot),curbM=round(curb_m, 3),
                curb=[[point_mm(v) for v in c] for c in curb])


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--check', action='store_true')
    encoded = json.dumps(compile_data(), separators=(',', ':')) + '\n'
    if args.parse_args().check:
        if OUT.read_text(encoding="utf-8") != encoded:
            raise SystemExit('East-drive receipts no longer match their source')
    else:
        OUT.write_text(encoded, encoding="utf-8")
