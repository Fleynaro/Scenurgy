"""Compile the public Slobodskaya row from layered source building parts, not stacked ground extrusions."""
import argparse,json,math,runpy
from pathlib import Path
from shapely import constrained_delaunay_triangles
from shapely.geometry import shape, Point, Polygon, LineString
from shapely.ops import transform,unary_union
here=Path(__file__).resolve().parent
lib=runpy.run_path(str(here.parents[2]/"area/capture-area.py"))
arg=argparse.ArgumentParser(description=__doc__); arg.add_argument("page",type=Path)
page=json.loads(arg.parse_args().page.read_text(encoding="utf-8-sig"))
assert page["tile"]=="15/21491/9902"
def f(i):return next(p for p in page["features"] if p["source"]["index"]==i)
def g(i):return transform(lib["enu"],shape(f(i)["geometry"]))
def point(v):return [round(float(x),6) for x in v]
def vtx(p,y):return [round(p[0],6),round(y,6),round(p[1],6)]
def triangles(geo,y):
 return [[vtx(p,y(p) if callable(y) else y) for p in list(t.exterior.coords)[:3]]
         for p in lib["geoms"](geo,"Polygon") for t in lib["geoms"](constrained_delaunay_triangles(p),'Polygon') if t.area>1e-8]
def shape_rings(geo):
 return [[[point(p) for p in list(q.coords)[:-1]] for q in [p.exterior,*p.interiors]] for p in lib["geoms"](geo,'Polygon')]
def refs(i):return {"index":i,"id":f(i)["source"]["id"],"part":f(i)["source"]["partId"],"height":f(i)["properties"]["height"]}
base_idx=951; base=g(base_idx); upper_idx=[944,943,945,1025,1026]; aux_idx=[939,1020]
uppers=unary_union([g(i) for i in upper_idx]);assert len(list(lib["geoms"](uppers,'Polygon')))==5
base_cap=base.difference(uppers); roof_coverage=base.intersection(uppers)
assert abs(roof_coverage.area+base_cap.area-base.area)<.00001
assert all(g(i).intersection(base).area/g(i).area>.987 for i in upper_idx)
road=g(160).buffer(2.90);assert road.distance(base)>12
def orient_gable(p,z,floor=6,long_ridge=False):
 xy=list(p.exterior.coords)[:-1]; e=(max if long_ridge else min)(zip(xy,xy[1:]+xy[:1]),key=lambda e:math.dist(*e))
 u=((e[1][0]-e[0][0])/math.dist(*e),(e[1][1]-e[0][1])/math.dist(*e))
 n=(u[1],-u[0]); nproj=lambda q:q[0]*n[0]+q[1]*n[1];tproj=lambda q:q[0]*u[0]+q[1]*u[1]
 a,b=min(map(nproj,xy)),max(map(nproj,xy)); m=(a+b)*.5
 west,east=min(map(tproj,xy))-5,max(map(tproj,xy))+5
 def at(t,n0):return (t*u[0]+n0*n[0],t*u[1]+n0*n[1])
 start=floor+.17
 half=[Polygon([at(west,a-3),at(east,a-3),at(east,m),at(west,m)]),Polygon([at(west,m),at(east,m),at(east,b+3),at(west,b+3)])]
 def y(q):return start+(z-start)*(1-min(1,abs(nproj(q)-m)/((b-a)*.5)))
 seat=[]
 # Split using 2 real slope planes so the centre ridge appears even for a four-point ring.
 for mask in half:seat.extend(triangles(p.intersection(mask),y))
 gables=[]
 for a0,b0 in zip(xy,xy[1:]+xy[:1]):
  points=[a0,b0]; d0=nproj(a0)-m;d1=nproj(b0)-m
  if d0*d1<0:
   r=d0/(d0-d1);j=(a0[0]+(b0[0]-a0[0])*r,a0[1]+(b0[1]-a0[1])*r);points=[a0,j,b0]
  gables.extend([[vtx(q,floor),vtx(r,floor),vtx(r,y(r)),vtx(q,y(q))] for q,r in zip(points[:-1],points[1:])])
 return seat,gables
units=[]
for j,i in enumerate(upper_idx):
 p=g(i);h=f(i)["properties"]["height"];roof,gables=orient_gable(p,h)
 units.append({"ref":refs(i),"rings":shape_rings(p),"roof":roof,"gables":gables,"archiveCap":triangles(p,h),"hiddenFallbackCap":triangles(p.intersection(base),6),
  "soffit":triangles(p.difference(base),6),"supportedRatio":round(p.intersection(base).area/p.area,7),"photo":j<3})
# Both the support shell and all upper parts retain their own source identity.
aux=[]
for i in aux_idx:
 p=g(i).difference(base)
 p0=max(lib["geoms"](p,"Polygon"),key=lambda q:q.area)
 gr,gw=orient_gable(p0,3.38 if i==939 else 3.51,2.52,True)
 rr=list(p0.exterior.coords)[:-1]
 candidates=[(LineString([a,b]).distance(road),j) for j,(a,b) in enumerate(zip(rr,rr[1:]+rr[:1])) if math.dist(a,b)>2.35]
 front=min(candidates)[1]
 aux.append({"ref":refs(i),"rings":shape_rings(p),"cap":triangles(p,3),"roof":gr,"gable":gw,"streetEdge":front,
  "witness":["1408459296_648985820_23_1759224874","1408458753_648982878_23_1759224869" if i==939 else "1408459976_648988852_23_1759224881"]})
old=json.loads((here.parent/"lower-slobodskaya-road/surface.generated.json").read_text(encoding="utf-8-sig"))
oldroad=unary_union([Polygon(t) for v in old["populatedCells"].values() for t in v.get("road",[])])
midroad=g(160); cut=Point(old["southThroat"]); assert midroad.distance(cut)<.00001
axis=LineString([cut.coords[0],midroad.coords[1]])
assert axis.length>110 and axis.length<114
ribbon=axis.buffer(2.90,cap_style="flat",join_style="mitre").difference(oldroad)
assert ribbon.intersection(oldroad).area<1e-8 and ribbon.distance(oldroad)<.00001
assert axis.distance(base)>15 and ribbon.distance(base)>12
verge=axis.buffer(3.47,cap_style="flat",join_style="mitre").difference(ribbon.union(oldroad))
newroad={"ref":refs(160) if "height" in f(160)["properties"] else {"id":"16017385","index":160},
 "axis":[point(p) for p in axis.coords],"lengthM":round(axis.length,6),"widthM":5.8,"areaM2":round(ribbon.area,6),
 "sourceResidualM":round(midroad.distance(cut),8),"publishedOverlapM2":round(ribbon.intersection(oldroad).area,8),
 "road":triangles(ribbon,.025),"shoulder":triangles(verge,.024)}

out={"southRoad":newroad,"schema":"scenurgy.slobodskaya-terraced-brick-row.v1","sourceTile":page["tile"],"frame":page["frame"]["id"],
 "vectorSha256":page["source"]["vectorSha256"],"roadRef":["16017385",160],"base":{"ref":refs(base_idx),"rings":shape_rings(base),
 "cap":triangles(base_cap,6),"areaM2":round(base.area,6),"roofCoverageM2":round(roof_coverage.area,6),"exposedCapM2":round(base_cap.area,6)},
 "units":units,"aux":aux,"clearanceM":round(road.distance(base),6),
 "witness":["1408458037_648979543_23_1759224861","1408458753_648982878_23_1759224869","1408459296_648985820_23_1759224874","1408459976_648988852_23_1759224881"],
 "facadeEdges":[1,3,5,7,9,11]}
(here/"source.json").write_text(json.dumps(out,separators=(",",":"),allow_nan=False)+"\n",encoding="utf-8",newline="\n")