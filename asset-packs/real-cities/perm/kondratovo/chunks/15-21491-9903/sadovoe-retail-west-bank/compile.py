"""Compile seen north-bank materials on unchanged archive axes; no photo required."""
import argparse
import json
from pathlib import Path
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

H = Path(__file__).parent
S = json.loads((H / "source.json").read_text(encoding="utf-8"))
A = S["archive"]
archive = json.loads((H.parent / "archive-inventory.json").read_text(encoding="utf-8"))
# Match the deployed archive road footprint, including its local older endpoint.
room = box(384, -384, 480, -288)
road_rows = [f for f in archive["streets"] if f["kind"] == "road"]
paved_lane = unary_union([
    LineString([(a / 100, b / 100) for a, b in r]).buffer(
        3.25 if f["cls"] == "7" else 3.70 if f["cls"] in ("5", "6") else 2.10,
        cap_style="flat", join_style="bevel"
    )
    for f in road_rows for r in f.get("lines", [])
    if LineString([(a / 100, b / 100) for a, b in r]).distance(room) < 4
])
approx = Polygon(S["dirtWing"])
assert approx.is_valid and approx.within(room)
west_core = LineString(A["13683564"])
west_start, east_end = west_core.coords[-1], west_core.coords[0]
west_to_east = LineString([west_start, east_end])
main = west_to_east.buffer(.80, cap_style="flat").difference(paved_lane)
worn = unary_union([
    approx, *(LineString(A[i]).buffer(.80, cap_style="flat", join_style="bevel")
              for i in ("18928614", "1264862", "18385724", "1385545"))
]).intersection(room).difference(paved_lane)
# Only join the hard T-intersection where the picture shows an open braid.
# The separate interior residential path is not widened or remodeled.
# The convergence is visibly earth, not two crossing pristine pavements.
main = main.difference(approx)
approach = worn.difference(main)
assert main.intersection(approach).area < 1e-8
assert approach.distance(main) < 1e-6 and approach.intersection(paved_lane).area < 1e-7
joint = main.union(approach)
plant = Point(S["seenTree"]["trunk"])
assert plant.distance(joint) > .52 and plant.distance(paved_lane) > 2.0
uncovered = {}
for i in ("13683564", "18928614", "1264862", "18385724", "1385545"):
    axis = LineString(A[i]).difference(paved_lane)
    uncovered[i] = round(axis.difference(joint.buffer(.00002)).length, 6)
    assert uncovered[i] < .01, (i, uncovered[i])

def tri(g):
    ps = [[[round(x, 6), round(y, 6)] for x, y in list(p.exterior.coords)[:3]]
          for p in constrained_delaunay_triangles(g).geoms if p.area > 1e-8]
    assert abs(sum(Polygon(p).area for p in ps)-g.area) < .001
    return ps

rail = S["rail"]
a, b = west_start, east_end
t = [(b[i]-a[i])/west_to_east.length for i in (0,1)]
south = (t[1],-t[0])
points = []
for k in range(rail["panels"]+1):
    u = rail["fromWestM"]+(rail["toWestM"]-rail["fromWestM"])*k/rail["panels"]
    pt = [round(a[i]+u*t[i]+rail["southOffsetM"]*south[i],6) for i in (0,1)]
    points.append(pt)
railline = LineString(points)
assert railline.buffer(.07).within(room) and railline.distance(joint) > .65
assert railline.distance(paved_lane) > 1.0
out = {"cell":S["cell"],"materials":{key:tri(poly) for key,poly in
       {"tarmac":main,"earth":approach}.items()},
       "meters":{"archiveSidewalk":round(west_core.length,6),"rail":round(railline.length,6),"sourceAxisUncovered":uncovered,
                 "roadsSeparatedM2":round(joint.intersection(paved_lane).area,6)},
       "areasM2":{"tarmac":round(main.area,6),"earth":round(approach.area,6)},"railPosts":points}
f=H/"surface.generated.json"
raw=json.dumps(out,sort_keys=True,separators=(",",":"))+"\n"
p=argparse.ArgumentParser(description=__doc__)
p.add_argument("--check",action="store_true")
if p.parse_args().check:
    assert f.read_text(encoding="utf-8")==raw
else:
    f.write_text(raw,encoding="utf-8")
print({k:v for k,v in out.items() if k not in ("materials","railPosts")})
