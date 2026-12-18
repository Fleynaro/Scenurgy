"""Bake the surveyed junction strip, not another speculative road graph.
Requires shapely 2.1 to regenerate. The checked JSON is the runtime input."""
import argparse
import json
import math
from pathlib import Path
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import substring, unary_union

HERE = Path(__file__).resolve().parent
s = json.loads((HERE / "source.json").read_text(encoding="utf-8-sig"))
main = LineString(s["roads"]["16017385"]["enu"])
connector = LineString(s["roads"]["12000278"]["enu"])
upper = LineString(s["roads"]["7678982"]["enu"])
gate = LineString(s["gate"]["axis"])
join = main.intersection(connector)
north = main.intersection(upper)
crossgate = main.intersection(gate)
assert all(isinstance(p, Point) for p in (join, north, crossgate))

dist_south = main.project(join)
assert 0 < dist_south < main.project(crossgate) < main.project(north)
# Three metres of physically seen lower junction throat, not a southern
# continuation to the archive's distant endpoint.
south_tip = dist_south - 3.25
main_track = substring(main, south_tip, main.length)
main_painted = main_track.buffer(s["newStreetWidthM"]/2, cap_style="flat", join_style="mitre")
upper_old = upper.buffer(s["oldMainWidthM"]/2, cap_style="flat", join_style="mitre")

cut = Point(s["baselineWestCut"])
assert connector.distance(cut) < .005, "revalidate older cell cap"
connector_track = substring(connector, connector.project(cut), connector.project(join))
q = [tuple(s["baselineWestCut"]), *list(connector_track.coords)[1:]]
assert len(q) >= 3 and q[-1] == (join.x, join.y)
old_seg = LineString([s["baselineWestPreceding"], s["baselineWestCut"]])
old_side = old_seg.buffer(s["oldMainWidthM"]/2, cap_style="flat", join_style="mitre")

def normal(a, b):
    length = math.hypot(b[0]-a[0], b[1]-a[1])
    return ((a[1]-b[1])/length, (b[0]-a[0])/length)

def strip(line, begin, end, last_old):
    """Match the exact flat registry cap; use a stable taper only on fill."""
    d = LineString(line).length
    left, right = [], []
    for i, p in enumerate(line):
        prev = normal(line[i-1], p) if i else last_old
        nxt = normal(p, line[i+1]) if i < len(line)-1 else prev
        frac = LineString(line[:i+1]).length/d if i else 0
        w = (begin+(end-begin)*frac)/2
        if not i:
            x, z = prev
        else:
            c = math.hypot(prev[0]+nxt[0], prev[1]+nxt[1])
            x, z = (prev[0]+nxt[0])/c, (prev[1]+nxt[1])/c
            w /= x*nxt[0]+z*nxt[1]
        left.append((p[0]+x*w, p[1]+z*w))
        right.append((p[0]-x*w, p[1]-z*w))
    return Polygon(left+right[::-1])

connector_painted = strip(q, s["oldMainWidthM"], s["connectorEndWidthM"],
                          normal(s["baselineWestPreceding"], s["baselineWestCut"]))
old = upper_old.union(old_side)
new_road = main_painted.union(connector_painted).difference(old)
assert new_road.geom_type == "Polygon", "junction branch must be connected as a surface"
assert new_road.intersection(old).area < 1e-8
assert new_road.distance(old_side) < 1e-6 and new_road.distance(upper_old) < 1e-6
# Partial worn line: lies entirely on the observed residential stretch
# and is clipped well away from the closed gate and the southern junction.
paint_from = main.project(Point(479.6, 181.4))
paint_to = main.project(Point(470.4, 223.1))
assert paint_from < paint_to < main.project(crossgate)-12
paint = unary_union([substring(main, paint_from+a,
                               min(paint_from+b,paint_to)).buffer(.043,cap_style="flat")
                     for a,b in [(0,6.1),(8.2,12.8),(13.7,18.3),(21.6,30.4),(32.4,35.6),(36.5,42)]])
assert new_road.buffer(1e-7).covers(paint)
fmt=lambda a: round(a,6)
p2=lambda p: [fmt(p.x),fmt(p.y)]
cells,area={}, {"road":0,"paint":0}
for kind,g in [("road",new_road),("paint",paint)]:
    lo,bot,hi,top=g.bounds
    for x in range(math.floor(lo/96),math.floor(hi/96)+1):
        for z in range(math.floor(bot/96),math.floor(top/96)+1):
            piece=g.intersection(box(96*x,96*z,96*(x+1),96*(z+1)))
            if piece.is_empty or piece.area<1e-7:
                continue
            tris=[]
            for v in constrained_delaunay_triangles(piece).geoms:
                if v.area<1e-9: continue
                tris.append([[fmt(a),fmt(b)] for a,b in list(v.exterior.coords)[:3]])
            assert abs(sum(Polygon(t).area for t in tris)-piece.area)<1e-3
            area[kind]+=piece.area
            cells.setdefault(f"x{x}-z{z}",{})[kind]=tris

out={
    "northJunction":p2(north),"southJunction":p2(join),"gateCrossing":p2(crossgate),
    "southThroat":p2(main.interpolate(south_tip)), "signedStreetLengthM":fmt(main.length-dist_south),
    "connectorLengthM":fmt(LineString(q).length),"solidAreaM2":fmt(area["road"]),
    "paintAreaM2":fmt(area["paint"]),"overlapWithOlderRoadsM2":fmt(new_road.intersection(old).area),
    "eastConnectorBeyondSourceJunctionM":0,
    "gateCenterOnBothAxes":True,"populatedCells":cells,
}
parser=argparse.ArgumentParser()
parser.add_argument("--check", action="store_true")
opts=parser.parse_args()
p=HERE/"surface.generated.json"
raw=json.dumps(out,ensure_ascii=False,separators=(",",":"),sort_keys=True)+"\n"
if opts.check:
    assert p.read_text(encoding="utf-8") == raw
else:
    p.write_text(raw,encoding="utf-8")
print({k:v for k,v in out.items() if k != "populatedCells"}, sorted(cells))