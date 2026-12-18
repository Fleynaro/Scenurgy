"""Fit the witnessed east gable to the original centimetre-scale house outline."""
import json, math
from pathlib import Path
from shapely import constrained_delaunay_triangles
from shapely.geometry import Polygon

here=Path(__file__).resolve().parent
b=next(b for t in json.loads((here.parents[2]/"stream-data/cells/x4-z2.json").read_text(encoding="utf-8"))["tiles"]
       for b in t["buildings"] if b["id"]=="1580394984")
part=b["parts"][0]
assert len(b["parts"])==1 and part["h"]==6 and len(part["polys"])==1
ring=[(x/100,z/100) for x,z in part["polys"][0]["rings"][0]]
p=Polygon(ring)
origin,c=ring[5:7];l=math.dist(origin,c)
u=((c[0]-origin[0])/l,(c[1]-origin[1])/l);v=(u[1],-u[0])
def local(q):
    dx,dz=q[0]-origin[0],q[1]-origin[1]
    return (dx*u[0]+dz*u[1],dx*v[0]+dz*v[1])
def world(q):
    return (origin[0]+u[0]*q[0]+v[0]*q[1],origin[1]+u[1]*q[0]+v[1]*q[1])
r=[local(q) for q in ring]
x0,y0,x1,y1=Polygon(r).bounds
xT,xR,high=6.30,8.51,7.44
ramp=(high-6)/(xR-xT)
def f(q,x):return q[0]*x[0]+q[1]*x[1]+q[2]
def delta(a,b):return tuple(j-i for i,j in zip(a,b))
def plus(a,b):return tuple(i+j for i,j in zip(a,b))
def mix(a,b,u):return tuple(i+(j-i)*u for i,j in zip(a,b))
def clip(r,v):
    out=[]
    for a,b in zip(r,r[1:]+r[:1]):
        fa,fb=f(v,a),f(v,b)
        if fa>=-1e-10:out.append(a)
        if fa*fb < -1e-17:out.append(mix(a,b,fa/(fa-fb)))
    return out
m=.57
base=[(0,m,-m*y0),(0,-m,m*y1),(m*.85,0,-m*.85*x0),(-m*.85,0,m*.85*x1)]
# From public view: the main apex is near 64.4% of edge 5. The rear ridge
# and elevation are approximate. All patches are clipped to the survey ring.
cx,w,k=l*.644,2.38,.79
cross=[(k,0,k*(w-cx)),(-k,0,k*(w+cx)),(0,-.31,w*k)]
layers=[base,cross]
regions=[(x0-1,xT,(0,0,6)),(xT,xR,(ramp,0,6-ramp*xT)),(xR,x1+1,(0,0,high))]
def H(pt):
    q=local(pt)
    baseHeight=max(6,min(high,6+ramp*(q[0]-xT)))
    return baseHeight+max(0,*(min(f(i,q) for i in v) for v in layers))
def vertex(p,y):return [round(float(p[0]),6),round(float(y),6),round(float(p[1]),6)]
roof=[]
for l0,r0,datum in regions:
    start=[(l0,y0-1),(r0,y0-1),(r0,y1+1),(l0,y1+1)]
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
                        if t.area>1e-8:roof.append([vertex(z,f(plus(i,datum),local(z))) for z in list(t.exterior.coords)[:3]])
flat=[v for V in layers for v in V]
borders=[]
for a,b in zip(ring,ring[1:]+ring[:1]):
    pa,pb=local(a),local(b);sp=[0.,1.]
    for plane in [*(delta(a,b) for i,a in enumerate(flat) for b in flat[i+1:]),(1,0,-xT),(1,0,-xR)]:
        fa,fb=f(plane,pa),f(plane,pb)
        if fa*fb < -1e-15:sp.append(fa/(fa-fb))
    borders.append([vertex(q,H(q)) for t in sorted(set(sp)) if (q:=mix(a,b,t))])
assert abs(sum(Polygon([(x[0],x[2]) for x in t]).area for t in roof)-p.area)<.00025
crest=max(p[1] for t in roof for p in t)
assert 9.48<crest<12.5,(crest,len(roof))
out={"schema":"scenurgy.slobodskaya-house-32-roof.v1","id":"1580394984","sourceHeightM":part["h"],
     "roof":roof,"borders":borders,"areaM2":round(p.area,6),"crestEstimateM":crest,
     "chimneys":[vertex(q,H(q)) for q in [(444.98,217.04),(442.26,221.55)]]}
(here/"1580394984.roof.json").write_text(json.dumps(out,separators=(",",":"),allow_nan=False)+"\n",encoding="utf-8",newline="\n")
