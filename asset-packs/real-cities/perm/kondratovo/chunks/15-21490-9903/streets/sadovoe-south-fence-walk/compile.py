"""Bake the missing western sidewalk tip and the outside Sadovoe frontage."""
from pathlib import Path
from math import floor,ceil,hypot
import json,argparse,runpy
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point,box
from shapely.ops import unary_union
from shapely.affinity import scale,rotate

HERE=Path(__file__).resolve().parent
TILE=HERE.parent.parent
LIB=runpy.run_path(str(TILE.parent/"south-pedestrian-crossings"/"compile-aprons.py"))
def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))
J=read(HERE/"source.json")
rows=J["streetReceipts"]
# Native path runs along the outside of the wall, past the west corner.
axis=lambda i:LineString(rows[i]["l"][0])
fence=LineString(J["sourceFence"]["line"])
a,b=J["sourceFence"]["line"]
def boundary_n(x):
    return a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0])
def outside(area):
    w,s,e,n=area.bounds
    return area.intersection(Polygon([(w,s-10),(e,s-10),(e,boundary_n(e)-.16),(w,boundary_n(w)-.16)]))
base=axis("11852634")
path_axis=axis("10020421")
old=read(HERE.parent.parent/"drafts-south-central"/"streets"/"sadovoe-west-public-link.json")
def receipt_poly(r):
    ps=[(x/1000,z/1000) for x,z in r["v"]]
    return unary_union([Polygon([ps[k] for k in r["ix"][i:i+3]]) for i in range(0,len(r["ix"]),3)])
old_walk=unary_union([receipt_poly(v["northWalk"]) for v in old["cells"].values()])
old_asphalt=unary_union([receipt_poly(v["roadMouth"]) for v in old["cells"].values()])
old_leaf=unary_union([receipt_poly(v["leafEdge"]) for v in old["cells"].values()])
road_poly=LIB["archive_cover"]([r for r in read(TILE/"archive-inventory.json")["streets"] if r["kind"] in ("road","parking","walk")],box(50,-373,166,-340)).union(old_asphalt)
west,east=J["pavedReachX"]
walk=outside(path_axis.buffer(.80,cap_style="flat",join_style="mitre").intersection(box(west,-363,east,-341))).difference(road_poly).difference(old_walk)
# Seasonal litter is a small local garnish under the street-side canopy, not
# a wider new surface. Avoid already modeled leaves and any walkway/road.
leaf=rotate(scale(Point(89.36,-353.32).buffer(1.0,quad_segs=5),5.18,1.64),-5,origin=(89.36,-353.32))
leaf=outside(leaf).difference(walk.union(old_walk)).difference(road_poly).difference(old_leaf)
cw,ce=J["westCurbReachX"]
curb=base.offset_curve(3.34,join_style="mitre").intersection(box(cw,-364,ce,-345)).difference(old_asphalt)
fmin,fmax=J["sourceFence"]["observedSpanX"]
fence_vis=fence.intersection(box(fmin,-366,fmax,-341))
fmt=lambda x:round(x,6)
cells={}
areas={}
for kind,g in {"walk":walk,"leaf":leaf}.items():
    w,s,e,n=g.bounds
    acc=0
    for a0 in range(floor(w/96),floor(e/96)+1):
        for b0 in range(floor(s/96),floor(n/96)+1):
            t=g.intersection(box(a0*96,b0*96,(a0+1)*96,(b0+1)*96))
            if t.area<1e-8:continue
            ts=[[[fmt(x),fmt(y)] for x,y in list(p.exterior.coords)[:3]] for p in constrained_delaunay_triangles(t).geoms if p.area>1e-9]
            assert abs(sum(Polygon(r).area for r in ts)-t.area)<.001
            acc+=t.area
            cells.setdefault(f"x{a0}-z{b0}",{})[kind]=ts
    areas[kind]=fmt(acc)
def members(g,kind,spacing):
    pieces=[g] if isinstance(g,LineString) else [o for o in g.geoms if isinstance(o,LineString)]
    done=[]
    for p in pieces:
        if p.length<.23:continue
        n=ceil(p.length/spacing)
        for i in range(n):
            a=p.interpolate(i/n,normalized=True);b=p.interpolate((i+1)/n,normalized=True)
            m=p.interpolate((i+.5)/n,normalized=True)
            d=f"x{floor(m.x/96)}-z{floor(m.y/96)}"
            cells.setdefault(d,{}).setdefault(kind,[]).append(([fmt(a.x),fmt(a.y)],[fmt(b.x),fmt(b.y)]))
            done.append(a.distance(b))
    return fmt(sum(done))
curbLength=members(curb,"curb",1.24)
fenceLength=members(fence_vis,"fence",2.32)
# Photo-ray anchors are fitted to the visible grass band, never put a
# trunk foot on the road/sidewalk just because one ground ray is shallow.
paving=road_poly.union(old_walk).union(walk)
trunk_clearance=[]
for m in J["plants"]:
    r=.31 if m["kind"]=="forkedMature" else .11
    p=Point(m["at"])
    assert paving.distance(p)>r+.02, (m,paving.distance(p))
    trunk_clearance.append(paving.distance(p)-r)
out={"trunkFootPavingClearanceM":fmt(min(trunk_clearance)),"areaM2":areas,"cells":cells,"curbLengthM":curbLength,"originalFenceLengthM":fenceLength,
 "overlapPriorPavedM2":fmt(walk.intersection(road_poly.union(old_walk)).area),
 "eastSeamGapM":fmt(walk.distance(old_walk)),
 "westmostPublicFootwayX":fmt(walk.bounds[0]),"routingChanged":False,"peopleOrVehicles":0,
 "insideSchoolAreaM2":fmt(walk.union(leaf).intersection(Polygon([(65,boundary_n(65)),(167,boundary_n(167)),(167,-329),(65,-329)])).area)}
assert out["overlapPriorPavedM2"]==out["insideSchoolAreaM2"]==0 and out["eastSeamGapM"]<.15
dest=HERE/"walk.generated.json"
raw=json.dumps(out,ensure_ascii=False,sort_keys=True,separators=(",",":"))+"\n"
p=argparse.ArgumentParser()
p.add_argument("--check",action="store_true")
if p.parse_args().check:assert dest.read_text(encoding="utf-8")==raw
else:dest.write_text(raw,encoding="utf-8")
print({k:v for k,v in out.items() if k!="cells"},sorted(cells))