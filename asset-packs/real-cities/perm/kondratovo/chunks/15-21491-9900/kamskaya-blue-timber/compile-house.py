"""Export the height-unknown native layout of Kamskaya's photographic blue cottage."""
import json, math, sys
from pathlib import Path
from shapely import constrained_delaunay_triangles, get_parts
from shapely.geometry import Point, Polygon, shape
from shapely.geometry.polygon import orient
from shapely.ops import transform, unary_union

here=Path(__file__).parent
base=Path(sys.argv[1])
id="1580452604"
data=json.loads((base/f"kamskaya-stable-{id}.json").read_text(encoding="utf-8-sig"))
poses=json.loads((base/"kamskaya-blue-house-meta.json").read_text(encoding="utf-8-sig"))["blue"]

def ecef(lon,lat):
    lo,la=map(math.radians,(lon,lat));s,c=math.sin(la),math.cos(la)
    n=6378137/math.sqrt(1-.0066943799901413165*s*s)
    return n*c*math.cos(lo),n*c*math.sin(lo),n*(1-.0066943799901413165)*s

origin=ecef(56.103061,57.977484)
lo,la=map(math.radians,(56.103061,57.977484))
def metric(x,y):
    dx,dy,dz=[v-o for v,o in zip(ecef(x,y),origin)]
    return -math.sin(lo)*dx+math.cos(lo)*dy,-math.sin(la)*(math.cos(lo)*dx+math.sin(lo)*dy)+math.cos(la)*dz

def mm(p):return [round(float(c),3) for c in p]
def blend(a,b,t=.5):return tuple(x+(y-x)*t for x,y in zip(a,b))

g=data["g"]
assert g["id"]==id and not g["generalized"] and len(g["parts"])==1
assert not g["addresses"] and not g["entrances"]
part=g["parts"][0]
assert len(part["fragments"])==1 and part["heightM"] is None
f=part["fragments"][0]
src=f["source"]
assert src["index"]==1175 and src["tile"]=="15/21490/9901" and src["partId"]==id
raw=transform(metric,shape(f["geometry"]))
p=orient(raw,sign=1)
sq=list(p.exterior.coords)[:-1]
assert p.is_valid and len(sq)==4
# Shared image feature across two dates: peak of the blue road-side gable.
# Check the nearest mapped volume from side-to-side parallax; do not move the
# native geometry to the least-squares ray estimate, or treat height as measured.
picks={1759222542:[228,84,144],1759222545:[266,180,231],1758789223:[281,173,210]}
aa=ab=bb=ac=bc=0
probes=[]
for seq,(px,top,eave) in picks.items():
    v=next(x for x in poses if x["p"]["id"].endswith(f"_{seq}"))
    r=math.tan(math.pi/8)
    pitch=-math.atan2(2.4,v["d"])
    us=(2*(px+.5)/784-1)*r
    ut=(240-top-.5)*r/392
    yaw=math.radians(v["yaw"])+math.atan2(us,math.cos(pitch)-ut*math.sin(pitch))
    A,B=math.cos(yaw),-math.sin(yaw)
    C=A*v["e"]+B*v["n"]
    aa+=A*A;ab+=A*B;bb+=B*B;ac+=A*C;bc+=B*C
    span=(eave-top)*r*math.dist((v["e"],v["n"]),p.centroid.coords[0])/392
    assert 1.65<span<3.1
    probes.append([v["p"]["id"],round(span,3)])
den=aa*bb-ab*ab
assert den>.04
anchor=Point((ac*bb-bc*ab)/den,(bc*aa-ac*ab)/den)
assert p.distance(anchor)<3.5,(anchor,p.distance(anchor))
# The photographic outshot is a subdivision of the same single archive
# polygon, not an extension beyond its surveyed footprint.
front=next(i for i,(a,b) in enumerate(zip(sq,sq[1:]+sq[:1])) if a[0]>29 and b[0]>29)
a,b,c,d=sq[front:]+sq[:front]
end=.68
m,n=blend(a,b,end),blend(d,c,end)
r,s=blend(a,m),blend(d,n)
eave,peak,joined,outer=3.63,6.26,3.32,2.52
xyz=lambda pt,h:[*mm(pt),h]
A,B,C,D=xyz(a,eave),xyz(b,outer),xyz(c,outer),xyz(d,eave)
M,N=xyz(m,eave),xyz(n,eave)
U,V=xyz(r,peak),xyz(s,peak)
J,K=xyz(m,joined),xyz(n,joined)
roof=[[A,U,V],[A,V,D],[U,M,N],[U,N,V],[J,B,C],[J,C,K]]
polys=[Polygon([(x,z) for x,z,_ in t]) for t in roof]
projection=unary_union(polys)
assert abs(sum(t.area for t in polys)-projection.area)<.008 and projection.symmetric_difference(p).area<.03
x,z,X,Z=p.bounds
out={"frame":"perm-kondratovo-enu-v1","groups":{id:{
 "bounds":mm(p.bounds),"owner":f"x{math.floor((x+X)/192)}-z{math.floor((z+Z)/192)}",
 "walls":[],"tops":[],
 "plans":[[c for v in list(t.exterior.coords)[:3] for c in mm(v)] for t in get_parts(constrained_delaunay_triangles(p))],
 "source":[[src["tile"],1175,id,0]],
 "facade":[A,U,M,J,B],"rear":[C,K,N,V,D],
 "outshotJoin":[M,N,K,J],"roofTriangles":roof,"heightType":"relative-photo-estimate",
 "views":probes,"ridgeRay":mm(anchor.coords[0]),"ridgeRayProximityM":round(p.distance(anchor),3)}}}
(here/"house.generated.json").write_text(json.dumps(out,separators=(",",":"))+"\n",encoding="utf-8")
print(out["groups"][id])