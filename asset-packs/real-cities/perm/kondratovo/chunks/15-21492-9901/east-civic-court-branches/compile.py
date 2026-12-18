"""Bake exact origin-to-origin sidewalk strips. Runtime cells are only a mesh partition."""
from pathlib import Path
import re
import json, math, sys
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

here = Path(__file__).parent
read = lambda file: json.loads((here / file).read_text(encoding="utf-8"))
source = read("source.json")
axes = {r["id"]: LineString(r["points"]) for r in source["axes"] + source["existingAxes"]}

def old_mesh(file, layers):
    return [Polygon([(x/1000, z/1000) for x,z in t])
            for c in read("../" + file)["cells"].values()
            for key in layers for t in c.get(key, [])]

# Keep earlier ties, zebra and the existing neighborhood road's mesh ownership.
old = unary_union([
    *old_mesh("river-west-neighborhood/neighborhood.generated.json", ["road", "walk"]),
    *old_mesh("river-west-streetfront/east-through-crossing.generated.json", ["approach", "white", "yellow"]),
    *old_mesh("river-west-streetfront/streetfront.generated.json", ["road", "walk"]),
    *(Polygon(t) for c in read("../east-civic-sidewalk-network/grounds.generated.json")["cells"].values() for t in c),
])
# The previous corridor ends at the exact shared source vertex. A square
# cap on branches bridges the measured centimetre gaps as a surface only.
def ribbon(r):
    return axes[r["id"]].buffer(r["widthFallbackM"]/2,
                cap_style="square" if r["archiveVertexRange"][0] == 0 else "flat",
                join_style="mitre")
road = unary_union([ribbon(r) for r in source["axes"] if r["kind"] == "access"])
walk = unary_union([ribbon(r) for r in source["axes"] if r["kind"] == "walk"])
court = (here / "../river-west-streetfront/court.ts").read_text(encoding="utf-8-sig")
pad = Polygon(json.loads(re.search(r"pad:(\[\[.*?\]\])",court)[1]))
assert (walk | road).intersection(pad).area < .001
patches = {"road": road.difference(old), "walk": walk.difference(old | road)}
out = unary_union(list(patches.values()))
contacts = []
for k, other, end in source["contacts"]:
    p = Point(axes[k].coords[end])
    gap = p.distance(axes[other])
    assert gap < .15, (k, other, end, gap)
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
        cell = box(96*x,96*z,96*(x+1),96*(z+1))
        faces = {k: ts for k,v in patches.items() if (ts := triangles(v.intersection(cell)))}
        if faces:
            cells[f"x{x}-z{z}"] = faces
continuous = unary_union([out, old])
for r in source["axes"]:
    line = axes[r["id"]]
    for i in range(math.ceil(line.length)*2 + 1):
        p = line.interpolate(min(line.length, i*.5))
        assert continuous.distance(p) < .001, (r["id"], p)
baked = {"lengthM": round(sum(axes[r["id"]].length for r in source["axes"]),3),
         "pavingM2": round(out.area,3), "pavingByKind": {k: round(v.area,3) for k,v in patches.items()},
         "contacts": contacts, "cells": cells}
target=here/"grounds.generated.json"
result=json.dumps(baked,separators=(",",":"))+"\n"
if "--check" in sys.argv:
    assert target.read_text(encoding="utf-8") == result
else:
    target.write_text(result,encoding="utf-8")
print("pavement",baked["lengthM"],baked["pavingM2"],"contacts",len(contacts),"cells",list(cells))
