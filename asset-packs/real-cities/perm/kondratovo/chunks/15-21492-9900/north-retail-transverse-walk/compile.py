"""Subtract both already displayed sidewalk packages before emitting the missing pavement."""
from pathlib import Path
import json, math, sys
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import substring, unary_union

here=Path(__file__).parent
read=lambda file:json.loads((here/file).read_text(encoding="utf-8"))
s=read("source.json")
axis=LineString(s["axis"])

def existing(file):
    return [Polygon(t) for c in read("../"+file)["cells"].values()
            for k in ["lane","parking","walk"] for t in c.get(k,[])
            if Polygon(t).area>1e-8]

old=unary_union(existing("northeast-mulyanka-outer/source.json") + existing("northeast-mulyanka-first-block/source.json"))
miss=axis.difference(old)
if miss.geom_type!="LineString":
    parts=[g for g in miss.geoms if g.geom_type=="LineString" and g.length>.02]
    assert len(parts)==1, parts
    miss=parts[0]
l=miss.length
assert 6.5 < l < 6.8
a,b=sorted(axis.project(Point(miss.coords[i])) for i in [0,-1])
short=substring(axis,a-.22,b+.22)
half=s["widthFallbackM"]/2
walk=short.buffer(half,cap_style="square",join_style="mitre").difference(old)
edges=substring(axis,a+.29,b-.29)
curb=edges.buffer(half+.065,cap_style="flat",join_style="mitre").difference(
    edges.buffer(half,cap_style="flat",join_style="mitre") | walk | old)
fused=old | walk
assert all(fused.distance(axis.interpolate(t/1000))<.0004 for t in range(int(axis.length*1000)+1))

def polygons(g):
    if g.geom_type=="Polygon":
        return [] if g.is_empty else [g]
    return [p for child in getattr(g,"geoms",[]) for p in polygons(child)]

def triangles(g):
    out=[]
    for p in polygons(g):
        for t in constrained_delaunay_triangles(p).geoms:
            coords=[[round(x,4),round(z,4)] for x,z in t.exterior.coords[:3]]
            if Polygon(coords).area>.000008:
                out.append(coords)
    return out

w,z,e,n=(walk|curb).bounds
cells={}
for x in range(math.floor(w/96),math.floor(e/96)+1):
    for y in range(math.floor(z/96),math.floor(n/96)+1):
        cell=box(x*96,y*96,(x+1)*96,(y+1)*96)
        layers={k:ts for k,g in [("walk",walk),("curb",curb)] if (ts:=triangles(g.intersection(cell)))}
        if layers:
            cells[f"x{x}-z{y}"]=layers
baked={"gapM":round(l,3),"walkM2":round(walk.area,3),"curbM2":round(curb.area,3),
       "gapAxis":[[round(x,5),round(z,5)] for x,z in miss.coords],"cells":cells}
target=here/"grounds.generated.json"
result=json.dumps(baked,separators=(",",":"))+"\n"
if "--check" in sys.argv:
    assert target.read_text(encoding="utf-8")==result
else:
    target.write_text(result,encoding="utf-8")
print("pavement",baked["gapM"],baked["walkM2"],"edging",baked["curbM2"],"cells",list(cells))
