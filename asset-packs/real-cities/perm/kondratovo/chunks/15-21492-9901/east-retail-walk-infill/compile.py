"""Bake exact origin-to-origin sidewalk strips. Runtime cells are only a mesh partition."""
from pathlib import Path
import json, math, sys
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import substring, unary_union

here = Path(__file__).parent
read = lambda file: json.loads((here / file).read_text(encoding="utf-8"))
source = read("source.json")
axes = {r["id"]: LineString(r["points"]) for r in source["axes"]}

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
    *old_mesh("east-artemyevskaya-walk-seam/grounds.generated.json", scale=1),
    *old_mesh("../15-21492-9900/northeast-mulyanka-outer/source.json", ["lane", "parking", "walk"], scale=1),
    *old_mesh("../15-21492-9900/northeast-krasavinskaya-network-gaps/source.json", ["drive", "walk"], scale=1),
])
# This owns holes only, not a second ribbon through the previously paved
# sections. Keep the original axis fixed. The 1230 m boundary belongs to
# the already compiled cap from the adjacent package.
walk = {}
spans = []
new = []
for r in source["axes"]:
    k=r["id"]
    line=axes[k]
    if r["stopAtNorthM"]:
        ymax=r["stopAtNorthM"]
        hit=line.intersection(LineString([(0,ymax),(3000,ymax)]))
        line=substring(line,0,line.project(hit))
    walk[k]=line
    gap=line.difference(old)
    pieces=[] if gap.is_empty else [gap] if gap.geom_type=="LineString" else gap.geoms
    for p in pieces:
        if p.length < .15:
            continue
        a,b=sorted(line.project(Point(q)) for q in (p.coords[0],p.coords[-1]))
        start=max(0,a-.20)
        stop=min(line.length,b+.20)
        strip=substring(line,start,stop).buffer(r["widthFallbackM"]/2,cap_style="square")
        new.append(strip)
        spans.append({"id":k,"fromM":round(a,3),"toM":round(b,3),"gapM":round(p.length,3),
                      "at":[[round(x,5),round(z,5)] for x,z in p.coords]})
neighbor=LineString(source["fullyCoveredNeighbor"]["points"])
assert neighbor.difference(old).length < .002, "Unexpected load-bearing neighbor gap"
assert len(spans) == 2, spans
out=unary_union(new).difference(old)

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
baked = {"lengthM": round(sum(v["gapM"] for v in spans),3),
         "pavingM2": round(out.area,3), "spans": spans,
         "axes": {k:[[round(x,5),round(z,5)] for x,z in line.coords] for k,line in walk.items()}, "cells": cells}
target=here/"grounds.generated.json"
result=json.dumps(baked,separators=(",",":"))+"\n"
if "--check" in sys.argv:
    assert target.read_text(encoding="utf-8") == result
else:
    target.write_text(result,encoding="utf-8")
print("pavement",baked["lengthM"],baked["pavingM2"],"gaps",len(spans),"cells",list(cells))
