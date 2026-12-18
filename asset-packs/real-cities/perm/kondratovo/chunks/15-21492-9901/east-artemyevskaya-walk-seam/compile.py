"""Bake exact origin-to-origin sidewalk strips. Runtime cells are only a mesh partition."""
from pathlib import Path
import json, math, sys
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import substring, unary_union

here = Path(__file__).parent
read = lambda file: json.loads((here / file).read_text(encoding="utf-8"))
source = read("source.json")
axes = {r["id"]: LineString(r["points"]) for r in source["axes"] + source["existingAxes"]}

def old_mesh(file, layers=(), scale=1000):
    for c in read("../" + file)["cells"].values():
        faces = ([face for key, faces in c.items() if not layers or any(key.startswith(k) for k in layers)
                  for face in faces] if isinstance(c, dict) else c)
        for t in faces:
            yield Polygon([(x/scale, z/scale) for x,z in t])

# Keep earlier ties, zebra and the existing neighborhood road's mesh ownership.
old = unary_union([
    *old_mesh("river-west-neighborhood/neighborhood.generated.json", ["road", "walk"]),
    *old_mesh("river-west-streetfront/east-through-crossing.generated.json", ["approach", "white", "yellow"]),
    *old_mesh("river-west-streetfront/streetfront.generated.json", ["road", "walk"]),
    *old_mesh("river-west-streetfront/north-retail-walk.generated.json", ["lane", "walk", "crossing"]),
    *old_mesh("observed-artemyevskaya-inner-court/generated.json", ["lane-", "walk-"]),
    *old_mesh("east-civic-court-branches/grounds.generated.json", scale=1),
    *old_mesh("east-civic-sidewalk-network/grounds.generated.json", scale=1),
    *old_mesh("shkolnaya-public-footway-infill/generated.json"),
])
# Trim 5912672 at the surveyed branch end projected orthogonally to the
# straight original line (< 11 mm away). This only limits the current stage;
# the original station sequence is unchanged and no fictitious connector is added.
walk = {}
for r in source["axes"]:
    k=r["id"]
    line=axes[k]
    if r["startAtProjectedEndOf"]:
        branch=Point(axes[r["startAtProjectedEndOf"]].coords[-1])
        assert line.distance(branch)<.011
        line=substring(line,line.project(branch),line.length)
    walk[k]=line

footprint=Polygon(source["footprintMask"]["ring"]).buffer(.04)
assert all(not line.intersects(footprint) for line in walk.values())
out = unary_union([walk[r["id"]].buffer(r["widthFallbackM"]/2,
                cap_style="square", join_style="mitre") for r in source["axes"]]).difference(old | footprint)
contacts = []
for k, vertex, other in source["contacts"]:
    p = Point(walk[k].coords[vertex])
    gap = p.distance(walk.get(other,axes[other]))
    assert gap < .20, (k, other, vertex, gap)
    contacts.append({"from": k, "to": other, "at": list(p.coords[0]), "offsetM": round(gap, 4)})

def polygons(g):
    if g.geom_type == "Polygon":
        return [] if g.is_empty else [g]
    return [p for child in getattr(g, "geoms", []) for p in polygons(child)]

def triangles(g):
    ret = []
    for p in polygons(g):
        for t in constrained_delaunay_triangles(p).geoms:
            if t.area < .000005:
                continue
            coords = [[round(x,4),round(z,4)] for x,z in t.exterior.coords[:3]]
            if Polygon(coords).area > .000004:
                ret.append(coords)
    return ret

cells = {}
w,s,e,n = out.bounds
for x in range(math.floor(w/96), math.floor(e/96)+1):
    for z in range(math.floor(s/96), math.floor(n/96)+1):
        tris = triangles(out.intersection(box(96*x,96*z,96*(x+1),96*(z+1))))
        if tris:
            cells[f"x{x}-z{z}"] = tris
continuous = unary_union([out, old])
for r in source["axes"]:
    line = walk[r["id"]]
    for i in range(math.ceil(line.length)*2 + 1):
        p = line.interpolate(min(line.length, i*.5))
        assert continuous.distance(p) < .001, (r["id"], p)
baked = {"lengthM": round(sum(v.length for v in walk.values()),3),
         "pavingM2": round(out.area,3), "contacts": contacts,
         "axes": {k:[[round(x,5),round(z,5)] for x,z in line.coords] for k,line in walk.items()}, "cells": cells}
target=here/"grounds.generated.json"
result=json.dumps(baked,separators=(",",":"))+"\n"
if "--check" in sys.argv:
    assert target.read_text(encoding="utf-8") == result
else:
    target.write_text(result,encoding="utf-8")
print("pavement",baked["lengthM"],baked["pavingM2"],"contacts",len(contacts),"cells",list(cells))
