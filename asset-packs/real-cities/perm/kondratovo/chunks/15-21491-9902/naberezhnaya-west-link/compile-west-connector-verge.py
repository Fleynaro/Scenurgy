"""Fit the witnessed open grass shoulder to the installed asphalt, in metres."""
import argparse,json,math,random,runpy
from pathlib import Path
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString,Point,Polygon,shape
from shapely.ops import transform,unary_union
here=Path(__file__).resolve().parent
lib=runpy.run_path(str(here.parents[2]/"area/capture-area.py"))
ap=argparse.ArgumentParser(description=__doc__);ap.add_argument("page",type=Path)
page=json.loads(ap.parse_args().page.read_text(encoding="utf-8-sig"))
road=json.loads((here/"source.json").read_text(encoding="utf-8-sig"))
assert page["tile"]=="15/21491/9902" and road["roadId"]=="12000278"
def feature(i):return next(f for f in page["features"] if f["source"]["index"]==i)
def g(i):return transform(lib["enu"],shape(feature(i)["geometry"]))
def point(p):return [round(float(s),6) for s in p]
def fmt(p):return round(float(p),7)
def triangles(polys):
 return [[point(p) for p in list(t.exterior.coords)[:3]] for p in lib["geoms"](polys,"Polygon")
         for t in lib["geoms"](constrained_delaunay_triangles(p),"Polygon") if t.area>1e-8]
axis=LineString(road["axes"]); raw=g(144); fence=g(647)
start,end=11.,43.
assert axis.length>110 and raw.distance(axis.interpolate(start))<.00001
assert raw.distance(axis.interpolate(end))<.00001
asphalt=unary_union([Polygon([(x/1000,z/1000) for x,z in t]) for meshes in road["triangles"].values() for t in meshes])
assert axis.interpolate(start).distance(asphalt)<.00001 and axis.interpolate(end).distance(asphalt)<.00001
# Use the fixed existing centerline positions. Widths outer from the center are
# visual bounds for the continuous grass, not a resurvey of the road or fence.
span=(11.,13.,17.,23.,29.,34.,40.,43.)
half=(3.18,4.81,5.06,5.64,5.37,5.38,4.75,3.54)
inside=[axis.interpolate(d).coords[0] for d in span]
outside=[]
for d,p,w in zip(span,inside,half):
 a=axis.interpolate(d-.09);b=axis.interpolate(d+.09)
 length=math.hypot(b.x-a.x,b.y-a.y)
 outside.append((p[0]+w*(b.y-a.y)/length,p[1]-w*(b.x-a.x)/length))
band=Polygon(inside+list(reversed(outside))).buffer(0).difference(asphalt.union(fence.buffer(.23)))
assert band.is_valid and band.area>62 and band.intersection(asphalt).area<1e-8
assert band.distance(asphalt)<.000002 and band.distance(fence)>.225
dirt=band.intersection(asphalt.buffer(.34,join_style="mitre"));turf=band.difference(dirt)
r=random.Random(64712000278); tufts=[]
for k in range(520):
 x,z=r.uniform(band.bounds[0],band.bounds[2]),r.uniform(band.bounds[1],band.bounds[3])
 p=Point(x,z)
 if not turf.buffer(-.095).covers(p):continue
 angle=r.uniform(0,6.283);h=r.uniform(.064,.168)
 tufts.append(point((x,z,angle,h,k)))
roof=[g(i) for i in (922,927,924,925,929,935)]
assert not any(band.intersects(g0) for g0 in roof)
dmin=min(band.distance(g0) for g0 in roof)
out={"schema":"scenurgy.naberezhnaya-observed-roadside.v1","sourceTile":page["tile"],"roadId":road["roadId"],
 "archiveLineIndex":144,"fenceIndex":647,"stations":["1408458037_648979543_23_1759224861","1408457435_648976714_23_1759224852"],
 "lengthM":end-start,"asphaltCoverM2":fmt(band.intersection(asphalt).area),"fenceClearanceM":fmt(band.distance(fence)),
 "minimumBuildingClearanceM":fmt(dmin),"widthsM":half,"contacts":[point(p) for p in inside],"bounds":point(band.bounds),
 "dirt":triangles(dirt),"turf":triangles(turf),"tufts":tufts}
(here/"west-connector-verge.json").write_text(json.dumps(out,separators=(",",":"),allow_nan=False)+"\n",encoding="utf-8",newline="\n")
