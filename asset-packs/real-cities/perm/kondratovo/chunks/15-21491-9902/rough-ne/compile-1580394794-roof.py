"""Fit the public clipped roof of house №42 strictly inside the surveyed plan."""
import json, math
from pathlib import Path
from shapely import constrained_delaunay_triangles
from shapely.geometry import Polygon

here=Path(__file__).resolve().parent
cell=json.loads((here.parents[2]/"stream-data/cells/x4-z2.json").read_text(encoding="utf-8"))
b=next(b for t in cell["tiles"] for b in t["buildings"] if b["id"]=="1580394794")
part=b["parts"][0]
assert len(b["parts"])==1 and part["h"]==6 and len(part["polys"])==1
ring=[(x/100,z/100) for x,z in part["polys"][0]["rings"][0]]
p=Polygon(ring)
origin,east=ring[1:3];l=math.dist(origin,east)
u=((east[0]-origin[0])/l,(east[1]-origin[1])/l); v=(-u[1],u[0])
def local(q):
    dx,dz=q[0]-origin[0],q[1]-origin[1]
    return (dx*u[0]+dz*u[1],dx*v[0]+dz*v[1])
def world(q):
    return (origin[0]+u[0]*q[0]+v[0]*q[1],origin[1]+u[1]*q[0]+v[1]*q[1])
x0,y0,x1,y1=Polygon([local(q) for q in ring]).bounds
def f(q,x):return q[0]*x[0]+q[1]*x[1]+q[2]
def delta(a,b):return tuple(j-i for i,j in zip(a,b))
def mix(a,b,u):return tuple(i+(j-i)*u for i,j in zip(a,b))
def clip(r,v):
    out=[]
    for a,b in zip(r,r[1:]+r[:1]):
        fa,fb=f(v,a),f(v,b)
        if fa>=-1e-10:out.append(a)
        if fa*fb < -1e-17:out.append(mix(a,b,fa/(fa-fb)))
    return out
# Broad lower slopes become abruptly steeper before reaching the short
# ridge. The western gable cannot be inferred merely from the bounding box.
eave=6.76; crest=12.92; z=y0+.53*(y1-y0); splitA=(z-y0)*.39;splitB=(y1-z)*.43
a,b=.47,.50
pa=(crest-eave-a*splitA)/(z-y0-splitA)
pb=(crest-eave-b*splitB)/(y1-z-splitB)
# The outer slopes are shallower, so the compound roof is the upper
# envelope of two individually clipped roofs, with a steep central ridge.
lowPitchA,lowPitchB=.53,.57
low=[(0,lowPitchA,eave-lowPitchA*y0),(0,-lowPitchB,eave+lowPitchB*y1),
     (-.79,0,eave+.79*x1)]
main=[(0,pa,crest-pa*z),(0,-pb,crest+pb*z),
      (.0,.0,crest),(-1.11,0,eave+1.11*x1),(.48,0,crest+.48*3.0)]
layers=[low,main]
start=[(x0-1,y0-1),(x1+1,y0-1),(x1+1,y1+1),(x0-1,y1+1)]
def vertex(p,y):return [round(float(p[0]),6),round(float(y),6),round(float(p[1]),6)]
roof=[]
for layer in layers:
    for i in layer:
        r=start
        for other in layer:
            if i!=other:r=clip(r,delta(i,other))
        remaining=[r]
        for otherLayer in (x for x in layers if x is not layer):
            parts=[]
            for box in remaining:
                for side in otherLayer:
                    parts.append(clip(box,delta(side,i)));box=clip(box,delta(i,side))
            remaining=parts
        for box in remaining:
            if len(box)<3:continue
            q=Polygon([world(x) for x in box]).buffer(0).intersection(p)
            for poly in q.geoms if hasattr(q,"geoms") else [q]:
                if poly.geom_type!="Polygon":continue
                for t in constrained_delaunay_triangles(poly).geoms:
                    if t.area>1e-8:roof.append([vertex(z,f(i,local(z))) for z in list(t.exterior.coords)[:3]])
def H(pt):
    q=local(pt)
    return max(min(f(i,q) for i in v) for v in layers)
flat=[v for V in layers for v in V]
borders=[]
for a,b in zip(ring,ring[1:]+ring[:1]):
    pa,pb=local(a),local(b);sp=[0.,1.]
    for plane in [delta(a,b) for i,a in enumerate(flat) for b in flat[i+1:]]:
        fa,fb=f(plane,pa),f(plane,pb)
        if fa*fb<-1e-15:sp.append(fa/(fa-fb))
    borders.append([vertex(q,H(q)) for t in sorted(set(sp)) if (q:=mix(a,b,t))])
assert abs(sum(Polygon([(x[0],x[2]) for x in t]).area for t in roof)-p.area)<.00025
crest=max(p[1] for t in roof for p in t);assert 12.85<crest<13.01
# Both stacks are corroborated from the west and east. Their positions on
# the plane are estimated from visual projection, not survey landmarks.
out={"schema":"scenurgy.slobodskaya-house-42-roof.v1","id":"1580394794","sourceHeightM":part["h"],
     "roof":roof,"borders":borders,"areaM2":round(p.area,6),"crestEstimateM":crest,
     "chimneys":[vertex(q,H(q)) for q in [(396.0,226.18),(402.72,222.36)]]}
(here/"1580394794.roof.json").write_text(json.dumps(out,separators=(",",":"),allow_nan=False)+"\n",encoding="utf-8",newline="\n")
