"""Fit a street-observed three-pine group, using two saved camera bearings."""
import argparse,json,math,random,runpy
from pathlib import Path
from shapely import constrained_delaunay_triangles
from shapely.geometry import Polygon, Point, shape
from shapely.ops import transform,unary_union
here=Path(__file__).resolve().parent
lib=runpy.run_path(str(here.parents[2]/"area/capture-area.py"))
ap=argparse.ArgumentParser(description=__doc__);ap.add_argument("page",type=Path)
page=json.loads(ap.parse_args().page.read_text(encoding="utf-8-sig"))
def read(path):return json.loads((here/path).read_text(encoding="utf-8-sig"))
def g(i):return transform(lib["enu"],shape(next(o for o in page["features"] if o["source"]["index"]==i)["geometry"]))
def point(p):return [round(float(s),6) for s in p]
def fmt(p):return round(float(p),7)
def xyz_polys(arr):return [Polygon([(x,z) for x,_,z in t]) for t in arr]
def triangles(arr):
 return [[point(p) for p in list(t.exterior.coords)[:3]] for p in lib["geoms"](arr,"Polygon")
         for t in lib["geoms"](constrained_delaunay_triangles(p),"Polygon") if t.area>1e-8]
assert page["tile"]=="15/21491/9902"
photos=[{"station":"1408458753_648982878_23_1759224869","lonlat":[56.111298,57.978723],"yaw":38.195725166,"fov":91},
        {"station":"1408458037_648979543_23_1759224861","lonlat":[56.111178,57.979020],"yaw":145.857609004,"fov":82}]
def az(p,x,y):
 u=(2*(x+.5)/784-1)*math.tan(math.radians(p["fov"]/2))
 t=(1-2*(y+.5)/480)*math.tan(math.radians(p["fov"]/2))*480/784
 pitch=math.radians(-4)
 return math.radians(p["yaw"])+math.atan2(u,math.cos(pitch)-t*math.sin(pitch))
def cross(a,b):return a[0]*b[1]-a[1]*b[0]
A=lib["enu"](*photos[0]["lonlat"]);B=lib["enu"](*photos[1]["lonlat"])
delta=(B[0]-A[0],B[1]-A[1])
stems=[]
# Approximate projected near-base centres, not survey-grade individual tree coordinates.
digits=(((142,259),(325,291),2.65,1.15,321),
        ((245,274),(373,281),4.05,1.66,972),
        ((386,310),(445,256),5.72,2.20,485))
south=read("source.json")["southRoad"]
link=read("../naberezhnaya-west-link/source.json")
previous=read("../naberezhnaya-west-link/west-connector-verge.json")
corner=read("../naberezhnaya-west-link/west-connector-corner.json")
mainRoad=unary_union(xyz_polys(south["road"]))
linkRoad=unary_union([Polygon([(x/1000,z/1000) for x,z in t]) for c in link["triangles"].values() for t in c])
roads=mainRoad.union(linkRoad)
imported=g(160)
assert imported.distance(Point(south["axis"][0]))<1e-5 and imported.distance(Point(south["axis"][1]))<1e-5
guard=roads.union(unary_union(xyz_polys(south["shoulder"]))).union(unary_union([Polygon(t) for t in previous["turf"]+previous["dirt"]+corner["lawn"]]))
fence=unary_union([g(647),g(653)])
area=Polygon([(487.05,164.31),(490.63,164.13),(495.64,158.43),(497.70,150.41),(497.50,141.85),(488.89,140.83),(488.39,150.55)]).difference(guard.union(fence.buffer(.105)))
public_edge=mainRoad.union(unary_union(xyz_polys(south["shoulder"])))
area=unary_union([p for p in lib["geoms"](area,"Polygon") if p.distance(public_edge)<.00001])
assert area.area>48 and area.intersection(guard).area<1e-8
assert area.bounds[2]<501 and area.bounds[3]<165
for left,right,h,r,s in digits:
 a,b=az(photos[0],*left),az(photos[1],*right);u=(math.sin(a),math.cos(a));v=(math.sin(b),math.cos(b))
 D=cross(u,v);ra=cross(delta,v)/D; rb=cross(delta,u)/D
 assert ra>0 and rb>0 and abs(D)>.65
 q=Point(A[0]+u[0]*ra,A[1]+u[1]*ra)
 dr=q.distance(roads);df=q.distance(fence)
 assert area.buffer(-.13).covers(q) and dr-r>.50 and df>.23
 stems.append({"at":point(q.coords[0]),"height":h,"radius":r,"seed":s,"roadClearanceM":fmt(dr-r),"fenceClearanceM":fmt(df),
               "rays":[point((math.degrees(a),ra)),point((math.degrees(b),rb))],"groundUncertaintyM":.9})
duff=area.intersection(unary_union([Point(p["at"]).buffer(.47*p["radius"],quad_segs=5) for p in stems]))
grass=area.difference(duff)
assert grass.area+duff.area>48 and grass.intersection(duff).area<1e-8
out={"schema":"scenurgy.slobodskaya-pine-verge.v1","sourceTile":page["tile"],"roadId":"16017385","observations":photos,"boundaryIndices":[647,653],
 "stems":stems,"bounds":point(area.bounds),"areaM2":fmt(area.area),"previousSurfaceOverlapM2":fmt(area.intersection(guard).area),
 "grass":triangles(grass),"duff":triangles(duff)}
(here/"pine-verge.json").write_text(json.dumps(out,separators=(",",":"),allow_nan=False)+"\n",encoding="utf-8",newline="\n")
