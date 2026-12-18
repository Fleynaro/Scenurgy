"""Export two street-verified owners, paired stations, and the original parking polygon."""
import argparse,json,math,runpy
from pathlib import Path
from shapely import constrained_delaunay_triangles,make_valid
from shapely.geometry import shape,Point,box
from shapely.ops import transform
here=Path(__file__).resolve().parent
lib=runpy.run_path(str(here.parents[2]/"area/capture-area.py"))
arg=argparse.ArgumentParser(description=__doc__); arg.add_argument("page",type=Path)
page=json.loads(arg.parse_args().page.read_text(encoding="utf-8-sig"))
assert page["tile"]=="15/21491/9902" and page["frame"]["id"]=="perm-kondratovo-enu-v1"
def feature(id,layer):return next(f for f in page["features"] if f["source"]["id"]==id and f["source"]["layer"]==layer)
def geom(f): return transform(lib["enu"],shape(f["geometry"]))
def point(p):return [round(float(x),6) for x in p]
def write(name,value):(here/name).write_text(json.dumps(value,separators=(",",":"),ensure_ascii=False,allow_nan=False)+"\n",encoding="utf-8",newline="\n")
ref={
 "6798536654":[3,2,[("1408477979_648938640_23_1788420610",(56.11452104,57.98266249)),("1408477961_648937455_23_1758789036",(56.114518,57.982768))]],
 "1562720929":[6,1,[("1408460364_648955647_23_1758789062",(56.111568,57.981148)),("1408467003_648948629_23_1758789053",(56.112681,57.981773))]],
}
for id,(h,edge,witnesses) in ref.items():
 f=feature(id,"building");g=geom(f)
 assert f["properties"]["height"]==h and g.geom_type=="Polygon"
 shape0=lib["encode_polygon"](g)
 assert shape0 and shape0["roof"]
 ring=list(g.exterior.coords);a,b=ring[edge:edge+2];length=math.dist(a,b)
 cx,cz=(a[0]+b[0])*.5,(a[1]+b[1])*.5
 nx,nz=(b[1]-a[1])/length,(a[0]-b[0])/length
 if g.contains(Point(cx+.05*nx,cz+.05*nz)):nx,nz=-nx,-nz
 from shapely.geometry import LineString
 evidence=[]
 for id0,c in witnesses:
  cam=lib["enu"](*c); ray=LineString([cam,[cx+nx*.063,cz+nz*.063]])
  assert (cam[0]-cx)*nx+(cam[1]-cz)*nz>4
  assert ray.intersection(g).length<1e-6
  for f0 in page["features"]:
   if f0["source"]["layer"]=="building" and f0["source"]["id"]!=id:
    assert ray.intersection(make_valid(geom(f0))).length<.12,(f0["source"],id0)
  evidence.append({"id":id0,"at":point(cam)})
 # Associate by the signed ring endpoints, not by whatever draw order a
 # centimetre-encoded ring or future polygon compiler happens to use.
 write("g"+id+".source.json",{"id":id,"ownerTile":page["tile"],"label":id,"refs":[f'{page["tile"]}#{f["source"]["index"]}'],
  "parts":[{"id":f["source"]["partId"],"h":h,"polys":[shape0]}],
  "visible":{"ends":[point(a),point(b)],"outward":point((nx,nz)),"stations":evidence}})

f=feature("210717","landuse_a"); poly=make_valid(geom(f))
assert f["properties"]["ft_type_name"]=="urban-roadnet-parking-lot"
main=geom(feature("7678982","road"))
walk=geom(feature("1681789","road"))
assert poly.distance(main)>8 and poly.distance(walk)>1
tris={}; bounds={}
for x in range(math.floor(poly.bounds[0]/96),math.floor(poly.bounds[2]/96)+1):
 for z in range(math.floor(poly.bounds[1]/96),math.floor(poly.bounds[3]/96)+1):
  key=f"x{x}-z{z}"
  for piece in lib["geoms"](poly.intersection(box(96*x,96*z,96*(x+1),96*(z+1))),"Polygon"):
   if piece.area<.01:continue
   for t in constrained_delaunay_triangles(piece).geoms:
    rows=[[round(v*1000) for v in q] for q in list(t.exterior.coords)[:3]]
    if len(set(map(tuple,rows)))!=3:continue
    tris.setdefault(key,[]).append(rows)
write("parking.source.json",{"schema":"scenurgy.vodoprovodnaya-photo-parking.v1","sourceTile":page["tile"],"frame":page["frame"]["id"],
 "vectorSha256":page["source"]["vectorSha256"],"parkingRef":[f["source"]["id"],f["source"]["index"]],
 "observed":"1408477979_648938640_23_1788420610","areaM2":round(poly.area,3),"walkAxisClearanceM":round(poly.distance(walk),6),"arterialAxisClearanceM":round(poly.distance(main),6),"bounds":point(poly.bounds),"triangles":tris})