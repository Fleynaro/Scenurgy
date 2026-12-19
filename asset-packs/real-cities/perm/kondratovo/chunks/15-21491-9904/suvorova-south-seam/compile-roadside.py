
"""Small local grass extensions behind the public east pavement, not a resurvey."""
from pathlib import Path
import math,json,argparse
from collections import defaultdict
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point,box
from shapely.ops import substring,unary_union
H=Path(__file__).resolve().parent
load=lambda p: json.loads(p.read_text(encoding="utf-8-sig"))
J=load(H/"surface.generated.json")
S=load(H/"roadside.evidence.json")
L=LineString(J["roadAxis"])
W=LineString(J["walkAxis"])
cell=lambda e,n:f"x{math.floor(e/96)}-z{math.floor(n/96)}"
groups=defaultdict(list)
asphalt=unary_union([Polygon(t) for v in J["cells"].values() for t in v.get("asphalt",[])])
walk=unary_union([Polygon(t) for v in J["cells"].values() for t in v.get("walk",[])])
border=unary_union([Polygon(t) for v in J["cells"].values() for t in v.get("border",[])])
shoulder=unary_union([Polygon(t) for v in J["cells"].values() for t in v.get("shoulder",[])])
known=unary_union([asphalt,walk,border,shoulder])
support={}
for v in S["positions"]:
    p=Point(v["at"])
    assert asphalt.distance(p)>.75 and walk.distance(p)>.65
    near=L.project(p); a,b=L.interpolate(near-.5),L.interpolate(near+.5)
    side=(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x)
    assert (side>0)==(v["side"]=="east") and 4.9<p.distance(L)<10.
    support[v["id"]]=cell(*v["at"])
# Grow only a short irregular patch behind each observed east support. Connect
# back to the existing green strip and leave the measured sidewalk uncovered.
vegetation=[]
for v in (x for x in S["positions"] if x["side"]=="east"):
    p=Point(v["at"])
    u=W.project(p)
    z=[W.interpolate(u+s) for s in (-11.8,-7.2,-4.7,0.,4.1,8.2,12.0)]
    deltas=[.37,1.24,2.01,2.56,2.14,1.54,.18]
    outer=[]
    for i,(q,r) in enumerate(zip(z,deltas)):
        dx,dn=p.x-z[3].x,p.y-z[3].y;l=math.hypot(dx,dn)
        outer.append((q.x+(l+r)*dx/l,q.y+(l+r)*dn/l))
    inner=[(q.x+(1.45)*(p.x-z[3].x)/l,q.y+(1.45)*(p.y-z[3].y)/l) for q in reversed(z)]
    patch=Polygon(outer+inner).buffer(0).difference(known)
    vegetation.append(patch)
    assert patch.buffer(.00002).covers(p) or border.buffer(.00002).covers(p)
g=unary_union(vegetation)
assert g.intersection(known).area<1e-8 and 65<g.area<210
x,z,X,Z=g.bounds
for i in range(math.floor(x/96),math.floor(X/96)+1):
    for j in range(math.floor(z/96),math.floor(Z/96)+1):
        p=g.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
        if p.area<=.001:continue
        for t in constrained_delaunay_triangles(p).geoms:
            if t.area>.00001:
                groups[f"x{i}-z{j}"].append([[round(e,6),round(n,6)] for e,n in list(t.exterior.coords)[:3]])
R={"greens":groups,"grassM2":round(g.area,6),"supports":support}
p=argparse.ArgumentParser();p.add_argument("--check",action="store_true")
f=H/"roadside.generated.json"; raw=json.dumps(R,sort_keys=True,separators=(",",":"))+"\n"
if p.parse_args().check:assert f.read_text(encoding="utf-8")==raw
else:f.write_text(raw,encoding="utf-8")
print({k:v if k!="greens" else {i:len(t) for i,t in v.items()} for k,v in R.items()})
