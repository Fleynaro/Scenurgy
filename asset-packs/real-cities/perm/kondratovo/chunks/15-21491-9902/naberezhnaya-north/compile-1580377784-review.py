"""Derive house 902 roofs and review anchors; panorama images are never inputs or outputs."""
import json, math, re
from pathlib import Path
from shapely import constrained_delaunay_triangles
from shapely.geometry import Point, Polygon

here=Path(__file__).resolve().parent
# Read the exact centimetre geometry output by the existing area compiler.
source=json.loads(re.search(r"roughOwner\((\{.*\}) as const", (here/"g1580377784.ts").read_text(encoding="utf-8"))[1])
part=next(p for p in source["parts"] if p["id"]=="1580395114")
assert part["h"]==6 and len(part["polys"])==1
ring=[(x/100,z/100) for x,z in part["polys"][0]["rings"][0]]
p=Polygon(ring)
# These two ends and all three lights were separately matched in a pair of
# 84–88 m observations. Absolute Y disagrees between cameras; only relative
# rise across the dark roof is estimated, with the original 6 m eave datum.
origin,far=(558.30,262.54),(559.80,255.65)
ridge=math.dist(origin,far)
u=((far[0]-origin[0])/ridge,(far[1]-origin[1])/ridge);v=(-u[1],u[0])
def local(q):
    dx,dz=q[0]-origin[0],q[1]-origin[1]
    return (dx*u[0]+dz*u[1],dx*v[0]+dz*v[1])
def world(q):
    return (origin[0]+u[0]*q[0]+v[0]*q[1],origin[1]+u[1]*q[0]+v[1]*q[1])
x0,y0,x1,y1=Polygon([local(q) for q in ring]).bounds
rise=6.2;crest=6+rise
a,b,c,d=rise/-y0,rise/y1,rise/-x0,rise/(x1-ridge)
planes=[(0,a,crest),(0,-b,crest),(c,0,crest),(-d,0,crest+d*ridge)]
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
def vertex(p,y):return [round(float(p[0]),6),round(float(y),6),round(float(p[1]),6)]
roof=[]
for i in planes:
    r=[(x0-1,y0-1),(x1+1,y0-1),(x1+1,y1+1),(x0-1,y1+1)]
    for other in planes:
        if i!=other:r=clip(r,delta(i,other))
    q=Polygon([world(x) for x in r]).buffer(0).intersection(p)
    for poly in q.geoms if hasattr(q,"geoms") else [q]:
        if poly.geom_type!="Polygon":continue
        for t in constrained_delaunay_triangles(poly).geoms:
            if t.area>1e-8:roof.append([vertex(z,f(i,local(z))) for z in list(t.exterior.coords)[:3]])
def H(pt):return min(f(i,local(pt)) for i in planes)
borders=[]
for a,b in zip(ring,ring[1:]+ring[:1]):
    pa,pb=local(a),local(b);sp=[0.,1.]
    for plane in [delta(a,b) for i,a in enumerate(planes) for b in planes[i+1:]]:
        fa,fb=f(plane,pa),f(plane,pb)
        if fa*fb<-1e-15:sp.append(fa/(fa-fb))
    borders.append([vertex(q,H(q)) for t in sorted(set(sp)) if (q:=mix(a,b,t))])
assert abs(sum(Polygon([(x[0],x[2]) for x in t]).area for t in roof)-p.area)<.00025
crest=max(p[1] for t in roof for p in t);assert 12.19<crest<12.21
# The left light is projected within the metre-scale view uncertainty onto one roof plane.
raw_lights=[(552.56,263.07),(554.63,257.37),(555.37,252.08)]
lights=[(552.90,262.30),(554.63,257.37),(555.37,252.08)]
assert all(math.dist(a,b)<1 for a,b in zip(raw_lights,lights))
boxes=[]
for x,z in lights:
    q=[(x+a*.37*u[0]+b*.34*v[0],z+a*.37*u[1]+b*.34*v[1]) for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    assert all(p.covers(Point(*v)) for v in q)
    assert all(f(planes[0],local(x))<=H(x)+1e-8 for x in q)
    boxes.append([vertex(x,H(x)+.041) for x in q])
chimney=(560.30,251.83);assert p.covers(Point(*chimney))
out={"schema":"scenurgy.naberezhnaya-house-902.v1","id":"1580377784","sourceMain":"1580395114",
     "sourceHeightM":part["h"],"sourceParts":source["parts"],"roof":roof,"borders":borders,"areaM2":round(p.area,6),"crestEstimateM":crest,
     "observations":["1408456803_648973817_23_1759224846","1408456045_648970650_23_1759224838"],
     "distanceM":[84.52,87.69],"edge":5,"roofLightRayCentresENU":raw_lights,"roofLights":boxes,"chimney":vertex(chimney,H(chimney))}
(here/"g1580377784.review.json").write_text(json.dumps(out,separators=(",",":"),allow_nan=False)+"\n",encoding="utf-8",newline="\n")
