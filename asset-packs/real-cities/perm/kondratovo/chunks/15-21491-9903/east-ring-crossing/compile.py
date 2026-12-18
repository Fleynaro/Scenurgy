"""Compile only uncovered paved margins of the verified eastern Sadovoe crossing.

The three short polygons complement the project-native centreline ribbons and
greens. Their endpoints do not change a public route, boundary or mapped yard.
The compiler reads versioned geometry only. It never uses panorama pixels.
"""
import argparse
import json
import math
import runpy
from pathlib import Path
from shapely.geometry import LineString, Polygon, box

HERE = Path(__file__).resolve().parent
SCR = json.loads((HERE / "evidence.json").read_text(encoding="utf-8"))
LIB = runpy.run_path(str(HERE.parents[1] / "sadovoe-ring-corridor" / "compile-connector.py"))
OUT = HERE / "surfaces.generated.json"


def compile_patch():
    inventory = json.loads((HERE.parent / "archive-inventory.json").read_text(encoding="utf-8"))["streets"]
    ids = {x["id"]: x for x in inventory}
    def cm(seq):
        return [[round(x * 100), round(z * 100)] for x, z in seq]
    if ids[SCR["road"]]["lines"][0][-2:] != cm(SCR["archiveSegment"]):
        raise ValueError("the eastern source road geometry changed")
    west, east = SCR["archiveSegment"]
    south = SCR["south"]
    walk0, walk1 = south["walkStart"], south["walkTail"]
    if ids[south["walk"]]["lines"][0] != cm([walk1, walk0]):
        raise ValueError("the real south walkway ends moved; recheck the landing")
    # At a given E the north/south offset for a 6.5 m road is enlarged by
    # 1/cos of the road angle, exactly as with a perpendicular 3.25 m offset.
    gradient = (east[1] - west[1]) / (east[0] - west[0])
    def edge(e):
        return west[1] + (e - west[0]) * gradient - 3.25 * math.hypot(1, gradient)

    footprint = box(384.0, -480.0, 440.23, -384.0)
    # This original crossing axis will be suppressed in a detail scene,
    # but the rest of the road/path/parking/green inventory still owns its
    # surface. Triangles cover only the photographed exposed margins.
    features = [f for f in inventory if f["kind"] != "crossing"]
    def remaining(raw):
        raw = raw.intersection(footprint)
        covered = LIB["LIB"]["archive_cover"](features, raw)
        return raw.difference(covered)

    staged = {}
    for name in ("leftCurb", "rightCurb"):
        curb = south[name]
        pv = Polygon(curb + [(x, edge(x)) for x, _ in reversed(curb)])
        staged[name] = remaining(pv)
    dx, dz = walk1[0] - walk0[0], walk1[1] - walk0[1]
    d = math.hypot(dx, dz)
    normal = (-dz / d, dx / d)
    # Match the archived 1.6 m path cap on the dot, rather than a second
    # sidewalk over it. The road-side end follows the actual open kerb gap.
    A = (walk0[0] - .8 * normal[0], walk0[1] - .8 * normal[1])
    B = (walk0[0] + .8 * normal[0], walk0[1] + .8 * normal[1])
    left_edge, right_edge = south["leftCurb"][-1][0], south["rightCurb"][0][0]
    seam = Polygon([A, B, (right_edge, edge(right_edge)), (left_edge, edge(left_edge))])
    staged["landing"] = remaining(seam).difference(staged["leftCurb"].union(staged["rightCurb"]))
    if not (2 < staged["leftCurb"].area + staged["rightCurb"].area < 16 and .1 < staged["landing"].area < 1.6):
        raise ValueError([(k, v.area) for k, v in staged.items()])
    # There is no trustworthy underpaint beneath the photographed vehicle.
    # Retain the visible nonuniform outlines, clipping to actually present
    # asphalt and leaving a physical clearance from the concrete curbs.
    travel = ((east[0] - west[0]) / math.dist(west, east), (east[1] - west[1]) / math.dist(west, east))
    north = (-travel[1], travel[0])
    centre = (429.17, -385.99)
    shoulders = staged["leftCurb"].union(staged["rightCurb"])
    street = LineString([west, east]).buffer(3.25, cap_style="flat")
    support = street.union(shoulders).buffer(-.014)
    curbs = LineString(south["leftCurb"]).buffer(.071).union(LineString(south["rightCurb"]).buffer(.071))
    support = support.difference(curbs)
    def at(t, u):
        return (centre[0] + travel[0]*t + north[0]*u, centre[1] + travel[1]*t + north[1]*u)
    white = [(2.08,.32,2.59),(1.33,.33,1.82),(.14,.36,2.19),(-.50,.38,2.65),
             (-1.34,.38,2.82),(-2.23,.35,2.77),(-3.13,.37,2.39)]
    pairs = ((.83,.68),(-1.60,-1.76),(-2.62,-2.81))
    paint = []
    def mark(name, ink, across, w, run, slices=((0,1),)):
        for i, (start, end) in enumerate(slices):
            l, r = across-w/2, across+w/2
            a, b = (start-.5)*run, (end-.5)*run
            shape = Polygon([at(a,l),at(a,r),at(b,r),at(b,l)]).intersection(support)
            if not shape.is_empty:
                paint.append(dict(id=name+"."+str(i),ink=ink,**LIB["triangle_data"](shape)))

    for i, (cross, width, run) in enumerate(white):
        slices = (((.04,.46),(.63,.98)) if i == 1 else ((.12,.91),) if i == 2 else ((.06,.92),) if i == 6 else ((0,1),))
        mark("zebra."+str(i), "roadPaintFadedWhite" if i in (1,2,6) else "roadPaintHistoricWhite", cross, width, run, slices)
    for i, pair in enumerate(pairs):
        for j, cross in enumerate(pair):
            mark(f"oldYellow.{i}.{j}", "roadPaintErodedYellow", cross, .065, 1.82 if i==0 else 2.83,
                 ((.24,.46),(.59,.98)) if i==0 else ((0,.49),(.57,1)))
    if len(set(p["id"].rsplit(".",1)[0] for p in paint))!=13:
        raise ValueError("the existing curb fit removed a documented pigment group")
    return {**{k: LIB["triangle_data"](v) for k, v in staged.items()}, "paint":paint}


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--check", action="store_true")
    content = json.dumps(compile_patch(), separators=(",", ":")) + "\n"
    if args.parse_args().check:
        if OUT.read_text(encoding="utf-8") != content:
            raise SystemExit("Eastern crossing contact geometry changed")
    else:
        OUT.write_text(content, encoding="utf-8")
