"""Export selected street-visible shells, trim a photo-derived verge behind the mapped walk."""
import argparse,json,math,runpy
from pathlib import Path
from shapely import constrained_delaunay_triangles,make_valid
from shapely.geometry import shape,Point,Polygon,box
from shapely.ops import transform,unary_union
here=Path(__file__).resolve().parent
lib=runpy.run_path(str(here.parents[2]/"area/capture-area.py"))
arg=argparse.ArgumentParser(description=__doc__); arg.add_argument("page",type=Path)
page=json.loads(arg.parse_args().page.read_text(encoding="utf-8-sig"))
assert page["tile"]=="15/21491/9902" and page["frame"]["id"]=="perm-kondratovo-enu-v1"
def feature(id,layer):return next(f for f in page["features"] if f["source"]["id"]==id and f["source"]["layer"]==layer)
def geom(f): return transform(lib["enu"],shape(f["geometry"]))
def point(p):return [round(float(x),6) for x in p]
def write(name,value):(here/name).write_text(json.dumps(value,separators=(",",":"),ensure_ascii=False,allow_nan=False)+"\n",encoding="utf-8",newline="\n")
p=feature("1681789","road");line=geom(p);a,b=line.coords[2:4];L=math.dist(a,b);tx,tz=(b[0]-a[0])/L,(b[1]-a[1])/L
def at(k,v): return (a[0]+tx*k+tz*v,a[1]+tz*k-tx*v)
# Irregular grass behind the established narrower frontage landscaping.
# Distance >16 m from the exact sidewalk baseline avoids the existing
# photobased roadsideTurf/soil strips, their max published offset is 15.2 m.
prop=Polygon([at(k,v) for k,v in [(34,17.1),(43,16.3),(58,17.5),(70,16.4),(84,18.3),
 (93,18.6),(90,24.5),(75,31.7),(61,28.2),(54,22.7),(41,26.8),(32,22.8)]])
obstructions=unary_union([make_valid(geom(f)).buffer(.5) for f in page["features"] if f["source"]["layer"]=="building" and f["source"]["id"] and geom(f).distance(prop)<2.])
prop=prop.difference(obstructions)
tris={}
bounds={}
for x in range(math.floor(prop.bounds[0]/96),math.floor(prop.bounds[2]/96)+1):
 for z in range(math.floor(prop.bounds[1]/96),math.floor(prop.bounds[3]/96)+1):
  key=f"x{x}-z{z}"
  for poly in lib["geoms"](prop.intersection(box(96*x,96*z,96*(x+1),96*(z+1))),"Polygon"):
   if poly.area<.01:continue
   for t in constrained_delaunay_triangles(poly).geoms:
    rows=[[round(v*1000) for v in q] for q in list(t.exterior.coords)[:3]]
    if len(set(map(tuple,rows)))!=3:continue
    tris.setdefault(key,[]).append(rows)
write("source.json",{"schema":"scenurgy.vodoprovodnaya-open-verge.v1","sourceTile":page["tile"],"frame":page["frame"]["id"],
 "vectorSha256":page["source"]["vectorSha256"],"walkRef":[p["source"]["id"],p["source"]["index"]],
 "walkAxis":[point(a),point(b)],"vergeOffsetLowerBoundM":16.3,"vergeM2":round(prop.area,3),"triangles":tris})
for id in ("6985986800","6985985830"):
 f=feature(id,"building");g=geom(f)
 assert f["properties"]["height"]==3 and g.geom_type=="Polygon"
 shape0=lib["encode_polygon"](g)
 assert shape0 and shape0["roof"]
 write("g"+id+".source.json",{"id":id,"ownerTile":page["tile"],"label":id,"refs":[f'{page["tile"]}#{f["source"]["index"]}'],
  "parts":[{"id":f["source"]["partId"],"h":3,"polys":[shape0]}]})