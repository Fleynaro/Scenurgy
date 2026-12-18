"""Author only the photographed equipment yard in archive parking's existing notch."""
import argparse
import json
from pathlib import Path
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

H = Path(__file__).parent
read = lambda file: json.loads(file.read_text(encoding="utf-8-sig"))
S = read(H / "source.json")
A = S["archive"]
archive = read(H.parent / "archive-inventory.json")
source_tiles = archive["streets"]
ROI = box(352, -334, 386, -301)
cell = box(288, -384, 384, -288)
paths = []
for f in source_tiles:
    if f["kind"] not in ("road", "walk"):
        continue
    for p in f.get("lines", []):
        line = LineString([(e/100, n/100) for e,n in p])
        if line.distance(ROI) > 5:
            continue
        w = .80 if f["kind"] == "walk" else 3.70 if f["cls"] in ("5","6") else 3.25 if f["cls"] == "7" else 2.10
        paths.append(line.buffer(w, cap_style="flat", join_style="bevel"))
parking = unary_union([Polygon(o[0], o[1:]) for o in A["211205"]["polys"]])
polys = [
    p["rings"] for b in archive["buildings"] if b["id"] in S["protectedBuildingIds"]
    for part in b["parts"] for p in part["polys"]
]
shells = unary_union([
    Polygon([(x/100,z/100) for x,z in rings[0]], [[(x/100,z/100) for x,z in r] for r in rings[1:]])
    for rings in polys
])
keep = unary_union([parking, shells, *paths])
observed = Polygon(S["earth"])
assert observed.is_valid and observed.within(cell)
open_court = observed.difference(keep)
beds = unary_union([Polygon(r) for r in S["plantBeds"]]).intersection(open_court)
ground = open_court.difference(beds)
rail = LineString(S["rail"])
assert rail.length>12 and rail.distance(keep)>.045 and open_court.buffer(.001).covers(rail)
assert ground.area>235 and beds.area>25
for p in S["fixtures"]:
    safe = Point(p["at"]).buffer(p["r"])
    assert safe.within(ground),p
    assert safe.distance(rail)>.35,p
for p in S["trees"]:
    g = Point(p["at"])
    assert g.within(beds) and g.buffer(p["r"]*.34).distance(keep)>.15,p
    assert g.distance(rail)>.08,p
assert open_court.intersection(keep).area<1e-8

def tri(g):
    out = [[[round(e,6),round(n,6)] for e,n in list(p.exterior.coords)[:3]]
           for p in constrained_delaunay_triangles(g).geoms if p.area>1e-9]
    assert abs(sum(Polygon(p).area for p in out)-g.area)<.001
    return out

out = {"cell":S["cell"],"bounds":list(open_court.bounds),
       "surfaces":{"ground":tri(ground),"beds":tri(beds)},
       "areasM2":{"ground":round(ground.area,6),"beds":round(beds.area,6)},
       "railLengthM":round(rail.length,6),"parkingOverlapM2":round(open_court.intersection(parking).area,6),
       "laneOverlapM2":round(open_court.intersection(unary_union(paths)).area,6),
       "shellOverlapM2":round(open_court.intersection(shells).area,6)}
raw=json.dumps(out,sort_keys=True,separators=(",",":"))+"\n"
p=argparse.ArgumentParser(description=__doc__)
p.add_argument("--check",action="store_true")
f=H/"surface.generated.json"
if p.parse_args().check:
    assert f.read_text(encoding="utf-8")==raw
else:
    f.write_text(raw,encoding="utf-8")
print({k:v for k,v in out.items() if k != "surfaces"})
