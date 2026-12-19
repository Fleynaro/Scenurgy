"""Export complete MapToGame owner 4178889903; keep photo height separate from archive."""
import json, math, sys
from pathlib import Path
from shapely import constrained_delaunay_triangles, get_parts
from shapely.geometry import Polygon, shape
from shapely.geometry.polygon import orient
from shapely.ops import transform, unary_union

here=Path(__file__).parent
base=Path(sys.argv[1])
id="4178889903"
data=json.loads((base/f"kamskaya-stable-{id}.json").read_text(encoding="utf-8-sig"))
wide=json.loads((base/"kirova-north-house-meta.json").read_text(encoding="utf-8-sig"))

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
assert {a["number"] for a in g["addresses"]}=={"23"} and not g["entrances"]
part=g["parts"][0]
assert len(part["fragments"])==1 and part["heightM"]==3
f=part["fragments"][0]
src=f["source"]
assert src["index"]==1176 and src["tile"]=="15/21490/9901" and src["partId"]==id
raw=transform(metric,shape(f["geometry"]))
p=orient(raw,sign=1)
q=list(raw.exterior.coords)[:-1]
walls=[(mm(a),mm(b)) for a,b in zip(p.exterior.coords,list(p.exterior.coords)[1:])]
native=[tuple(sorted(tuple(mm(metric(*z))) for z in v)) for v in f["physicalWallEdgesWgs84"]]
wall_map={str(native.index(tuple(sorted((tuple(a),tuple(b)))))):j for j,(a,b) in enumerate(walls)}
assert len(wall_map)==len(q)==4 and p.is_valid
direct=next(v for v in data["j"]["views"] if v["referenceId"].endswith("_1759222541"))
second=next(v for v in wide["north2"] if v["p"]["id"].endswith("_1759222545"))
assert direct["sourceWall"]["segment"]==1 and direct["estimatedVisibleFraction"]>.9
# Coarse pixel-read brackets at the roof silhouette. The projection deliberately
# uses the nominal 2.2m eye and the mapped house center, not a fabricated survey.
# Vertical range is indicative; the procedural body uses their rounded mid-range.
def height_at(window_px,fov,pitch,e,n):
    distance=math.dist((e,n),p.centroid.coords[0])
    slope=math.tan(math.radians(fov/2))
    θ=math.radians(pitch)+math.atan((240-window_px)*slope/392)
    return 2.2+distance*math.tan(θ)
calc1=height_at(36,direct["fovDeg"],direct["pitchDeg"],direct["positionENU"][0],direct["positionENU"][2])
calc2=height_at(154,66,-math.degrees(math.atan2(2.4,second["d"])),second["e"],second["n"])
assert 7.7<calc1<8.7 and 7.7<calc2<8.7
eave,peak=5.15,8.1
a,b,c,d=q
L,R=blend(a,d),blend(b,c)
r,s=blend(L,R,.47),blend(L,R,.53)
low=lambda p:[*mm(p),eave]
high=lambda p:[*mm(p),peak]
A,B,C,D=map(low,(a,b,c,d));U,V=map(high,(r,s))
roof=[[A,B,V],[A,V,U],[C,D,U],[C,U,V],[B,C,V],[D,A,U]]
polys=[Polygon([(x,z) for x,z,_ in t]) for t in roof]
projection=unary_union(polys)
assert abs(sum(t.area for t in polys)-projection.area)<.008 and projection.symmetric_difference(p).area<.03
x,z,X,Z=p.bounds
out={"frame":"perm-kondratovo-enu-v1","groups":{id:{
 "bounds":mm(p.bounds),"owner":f"x{math.floor((x+X)/192)}-z{math.floor((z+Z)/192)}",
 "walls":[[0,3,*a,*b] for a,b in walls],
 "tops":[[3,*[c for v in list(t.exterior.coords)[:3] for c in mm(v)]] for t in get_parts(constrained_delaunay_triangles(p))],
 "plans":[],"source":[[src["tile"],1176,id,3]],"eave":eave,"peak":peak,
 "address":"23","streetWall":wall_map["1"],"roofTriangles":roof,
 "panoramas":[direct["referenceId"],second["p"]["id"]],
 "heightEvidence":{"mode":"photo-estimate","poseHeightsMeasured":False,"nominalEyeM":2.2,
                  "silhouettePicksFromCropPy":[36,154],"reconstructedM":mm([calc1,calc2])}}}}
(here/"house.generated.json").write_text(json.dumps(out,separators=(",",":"))+"\n",encoding="utf-8")
print(out["groups"][id])