"""Compile the two source shells and the witnessed piecewise roof for group 1580382994."""
import argparse,json,math,runpy
from pathlib import Path
from shapely import constrained_delaunay_triangles
from shapely.geometry import Polygon, Point, shape
from shapely.ops import transform
here=Path(__file__).resolve().parent
lib=runpy.run_path(str(here.parents[2]/"area/capture-area.py"))
ap=argparse.ArgumentParser(description=__doc__);ap.add_argument("page",type=Path)
page=json.loads(ap.parse_args().page.read_text(encoding="utf-8-sig"))
assert page["tile"]=="15/21491/9902"
def get(i):return next(f for f in page["features"] if f["source"]["index"]==i)
def g(i):return transform(lib["enu"],shape(get(i)["geometry"]))
def point(v):return [round(float(x),6) for x in v]
def vtx(p,y):return point((p[0],y,p[1]))
def tris(poly,fn):
 return [[vtx(p,fn(p)) for p in list(t.exterior.coords)[:3]] for q in lib["geoms"](poly,"Polygon")
         for t in lib["geoms"](constrained_delaunay_triangles(q),"Polygon") if t.area>1e-8]
p=g(962); low=get(911);aux=g(911).difference(p);raw=list(p.exterior.coords)[:-1]
a,b=raw[3],raw[4];l=math.dist(a,b);n=((b[1]-a[1])/l,(a[0]-b[0])/l);t=(-n[1],n[0]);ox,oz=p.centroid.coords[0]
def local(x):return ((x[0]-ox)*n[0]+(x[1]-oz)*n[1],(x[0]-ox)*t[0]+(x[1]-oz)*t[1])
def world(x):return (ox+n[0]*x[0]+t[0]*x[1],oz+n[1]*x[0]+t[1]*x[1])
xmin,zmin,xmax,zmax=Polygon([local(x) for x in raw]).bounds
def mix(a,b,u):return ((1-u)*a[0]+u*b[0],(1-u)*a[1]+u*b[1])
cx,cy=local(mix(a,b,.374));sx,sy=local(mix(raw[2],raw[3],.47))
eave=6.57;hip=10.72; west=11.14; south=9.57
def pair(axis,c,half,h):
 k=(h-eave)/half
 return [(k,0,h-c*k),(-k,0,h+c*k)] if axis==0 else [(0,k,h-c*k),(0,-k,h+c*k)]
main=[*pair(0,(xmin+xmax)/2,(xmax-xmin)/2,hip),(0,1.08,eave-zmin*1.08),(0,-1.08,eave+zmax*1.08)]
westWing=[*pair(1,cy,5.75,west),(-.58,0,west+(xmin+5.25)*.58)]
southWing=[*pair(0,sx,3.54,south),(0,-.58,south+(zmin+3.45)*.58)]
layers=[main,westWing,southWing]
start=[(xmin-1,zmin-1),(xmax+1,zmin-1),(xmax+1,zmax+1),(xmin-1,zmax+1)]
def f(q,x):return q[0]*x[0]+q[1]*x[1]+q[2]
def H(q):return max(min(f(i,q) for i in v) for v in layers)
def vec(a,b):return tuple(j-i for i,j in zip(a,b))
def clip(r,v,keep=1):
 res=[]
 for a,b in zip(r,r[1:]+r[:1]):
  s,z=f(v,a)*keep,f(v,b)*keep
  if s>=-1e-10:res.append(a)
  if s*z < -1e-18:res.append(mix(a,b,s/(s-z)))
 return res
roof=[]
for l in layers:
 for v in l:
  a0=start
  for same in l:
   if v!=same:a0=clip(a0,vec(v,same))
  packed=[a0]
  for other in (x for x in layers if x is not l):
   merged=[]
   for r in packed:
    for side in other:
     merged.append(clip(r,vec(side,v)));r=clip(r,vec(v,side))
   packed=merged
  for r in packed:
   if len(r)>=3:
    q=Polygon([world(x) for x in r]).buffer(0).intersection(p)
    roof+=tris(q,lambda t:f(v,local(t)))
borders=[]
flat=[w for L in layers for w in L]
for a,b in zip(raw,raw[1:]+raw[:1]):
 qa,qb=local(a),local(b);sp=[0.,1.]
 for i,w in enumerate(flat):
  for v in flat[i+1:]:
   pa,pb=f(vec(w,v),qa),f(vec(w,v),qb)
   if pa*pb < -1e-15:sp.append(pa/(pa-pb))
 seq=sorted(set(sp));borders.append([vtx(mix(a,b,k),H(local(mix(a,b,k)))) for k in seq])
def footprint_area(t):
 return Polygon([(s[0],s[2]) for s in t]).area
assert abs(sum(map(footprint_area,roof))-p.area)<.00025
assert max(v[1] for t in roof for v in t)>11.12 and len(list(lib["geoms"](aux,"Polygon")))==1
def part(i,poly):
 f=get(i);h=f["properties"]["height"]
 return {"index":i,"partId":f["source"]["partId"],"height":h,"areaM2":round(poly.area,6),
    "ring":[point(r) for r in list(poly.exterior.coords)[:-1]],"rawRoof":tris(poly,lambda x:h)}
out={"schema":"scenurgy.slobodskaya-house-962.v1","sourceTile":page["tile"],"id":"1580382994",
 "sourceHash":page["source"]["vectorSha256"],"main":part(962,p),"aux":part(911,aux),
 "roof":roof,"borders":borders,"review":{"eaveM":eave,"crestM":west,
 "roofObservationsM":[11.20,11.08],"visibleFaceIndices":[2,3,4],"baselineCameraHeightsM":[1.7,1.7],
 "observations":["1408456803_648973817_23_1759224846","1408456045_648970650_23_1759224838"],
 "notes":"Main frame is world-fixed. Heights from two sightlines are an exterior estimate; strict archive retains the source caps."}}
(here/"g1580382994.source.json").write_text(json.dumps(out,separators=(",",":"),allow_nan=False)+"\n",encoding="utf-8",newline="\n")
