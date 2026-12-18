"""Derive local render complements, preserving both original Sadovoe source tiles.

The one confirmed missing sidewalk link joins recorded path nodes across the
tile boundary. The small photo-fitted turn fan is extra pavement only at the
junction of two existing road axes; archive strips, walk paths, grass and
parking are cut out of the addition before triangulation. No archive writes.
"""
import argparse
import json
import math
import runpy
from pathlib import Path

from shapely import constrained_delaunay_triangles, make_valid
from shapely.geometry import Polygon

HERE = Path(__file__).resolve().parent
BASE = HERE.parent
OUT = HERE / "connector.generated.json"
LIB = runpy.run_path(str(BASE / "south-pedestrian-crossings" / "compile-aprons.py"))
PAIRS = ("15-21490-9903", "15-21491-9903")


def path_section(nodes, width, tail):
    """Offset path nodes and match the final existing ribbon's edge tangent."""
    left, right = [], []
    for i, q in enumerate(nodes):
        a = nodes[max(0, i - 1)]
        b = nodes[i + 1] if i + 1 < len(nodes) else tail
        east, north = b[0] - a[0], b[1] - a[1]
        m = math.hypot(east, north)
        if i + 1 == len(nodes):
            east, north = tail[0] - q[0], tail[1] - q[1]
            m = math.hypot(east, north)
        ne, nn = -north / m * width / 2, east / m * width / 2
        left.append((q[0] + ne, q[1] + nn))
        right.append((q[0] - ne, q[1] - nn))
    return Polygon(left + right[::-1])


def triangle_data(shape):
    """Quantise to millimetres after clipping, not before the source fit."""
    t = []
    for p in LIB["polys"](make_valid(shape)):
        for tr in constrained_delaunay_triangles(p).geoms:
            q = tuple((round(e * 1000), round(n * 1000)) for e, n in tr.exterior.coords[:3])
            area2 = sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(q, q[1:] + q[:1]))
            if abs(area2) > 25:
                t.append(sorted(q))
    return dict(areaM2=round(shape.area, 3), triangles=sorted(t))


def compile_data():
    """Use one 96m game owner here; the two geographical cuts are not game cells."""
    files = [json.loads((BASE / t / "archive-inventory.json").read_text(encoding="utf-8")) for t in PAIRS]
    west, east = files
    data = west["streets"] + east["streets"]
    source = lambda a, key: next(x for x in a["streets"] if x["id"] == key)
    lead = LIB["metres"](source(west, "18787653")["lines"][0])[-1]
    path = LIB["metres"](source(east, "10020421")["lines"][0])
    if path[0][0] > path[-1][0]:
        path = path[::-1]
    trail, continuation = path[:2]
    if not (222 < lead[0] < 224 and 243 < trail[0] < 244):
        raise ValueError("The expected two walk nodes are no longer adjacent")
    raw = make_valid(path_section([lead, (227.1, -361.52), (234.0, -362.08), trail], 1.6, continuation))
    excluded = LIB["archive_cover"]([f for f in data if f["kind"] in ("walk", "green")], raw)
    foot = raw.difference(excluded)
    # Situated between the documented strip and the real public side drive.
    # Short offsets fit the visible corners, not a legal curb-radius survey.
    turn = Polygon([
        (234.47, -372.55), (239.55, -372.52), (246.68, -373.30),
        (247.31, -374.56), (245.87, -375.54), (244.78, -376.75),
        (244.11, -379.68), (242.53, -382.30), (238.43, -382.05),
        (237.30, -378.24), (236.45, -375.48), (235.23, -374.47),
    ])
    corner = turn.difference(LIB["archive_cover"](data, turn))
    # Preserve both published endpoint records. Bridge only the remaining
    # 4cm geometrical cut in the renderer, not a fabricated prolongation.
    pa, pb = LIB["metres"](source(west, "11852634")["lines"][0])[-2:]
    pc, pd = LIB["metres"](source(east, "11852634")["lines"][0])[:2]
    def side(a, b, p, k):
        e, n = b[0] - a[0], b[1] - a[1]
        m = math.hypot(e, n)
        return (p[0] - n * k * 3.25 / m, p[1] + e * k * 3.25 / m)
    seam = make_valid(Polygon([side(pa, pb, pb, 1), side(pc, pd, pc, 1),
                               side(pc, pd, pc, -1), side(pa, pb, pb, -1)]))
    seam = seam.difference(LIB["archive_cover"]([f for f in data if f["kind"] == "road"], seam))
    return {"date": "2025-09-15", "cell": "x2-z-4", "foot": triangle_data(foot),
            "corner": triangle_data(corner), "sourceJoin": triangle_data(seam)}


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--check", action="store_true")
    a = args.parse_args()
    output = json.dumps(compile_data(), separators=(",", ":")) + "\n"
    if a.check:
        if OUT.read_text(encoding="utf-8") != output:
            raise SystemExit("Generated corridor geometry does not match the archive")
    else:
        OUT.write_text(output, encoding="utf-8")
