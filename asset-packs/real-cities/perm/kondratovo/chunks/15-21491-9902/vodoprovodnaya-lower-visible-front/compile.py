"""Export the reviewed lower frontage against its authorized map scene."""
import argparse,json,math,runpy
from pathlib import Path
from shapely import constrained_delaunay_triangles,make_valid
from shapely.geometry import shape,Point,LineString,Polygon,box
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
p=feature("6763973854","building")
g=geom(p); part=lib["encode_polygon"](g)
assert p["properties"]["height"]==3 and part and part["roof"]
st={
 "1408454124_648965967_23_1758790629":(56.110522,57.980229),
 "1408451905_648964934_23_1758789075":(56.110150,57.980321),
 "1408452669_648964070_23_1758789073":(56.110278,57.980398),
}
rings=list(g.exterior.coords); faces=[]
for edge,ids in [(0,[list(st)[0],list(st)[2]]),(3,list(st))]:
 a,b=rings[edge:edge+2];l=math.dist(a,b); x,z=(a[0]+b[0])/2,(a[1]+b[1])/2
 nx,nz=(b[1]-a[1])/l,(a[0]-b[0])/l
 if g.contains(Point(x+.04*nx,z+.04*nz)):nx,nz=-nx,-nz
 cameras=[]
 for id in ids:
  camera=lib["enu"](*st[id])
  assert (camera[0]-x)*nx+(camera[1]-z)*nz>3.7
  r=LineString([camera,[x+.06*nx,z+.06*nz]])
  assert r.intersection(g).length<1e-6
  assert all(r.intersection(geom(f)).length<.12 for f in page["features"] if f["source"]["layer"]=="building" and f["source"]["id"]!=p["source"]["id"])
  cameras.append({"id":id,"at":point(camera)})
 faces.append({"edge":edge,"ends":[point(a),point(b)],"outward":point([nx,nz]),"stations":cameras})
write("g6763973854.source.json",{"id":p["source"]["id"],"ownerTile":page["tile"],"label":p["source"]["id"],
 "refs":[f'{page["tile"]}#{p["source"]["index"]}'],"parts":[{"id":p["source"]["partId"],"h":3,"polys":[part]}],"faces":faces})
main=geom(feature("7678982","road")); side=geom(feature("2442481","road"))
join=main.intersection(side);assert isinstance(join,Point)
mid=main.project(join)
def at(k,v):
 q=main.interpolate(mid+k)
 a=main.interpolate(mid+k-.2);b=main.interpolate(mid+k+.2)
 l=a.distance(b)
 return (q.x-(b.y-a.y)*v/l,q.y+(b.x-a.x)*v/l)
# Exterior shoulder only. Cut out the surveyed junction rather than laying
# a photobased patch over real archive centerlines.
runs=[(-43,6.1),(-36,8.0),(-28,7.4),(-15,8.8),(-7,7.4),(7,6.8),(15,6.3),(24,7.1),(34,6.0)]
edge=[at(i,3.54) for i,_ in runs]; midBand=[at(i,4.35+(w-6)*.19) for i,w in runs]; outer=[at(i,w) for i,w in runs]
roads=unary_union([main.buffer(3.43,cap_style="flat",join_style="mitre"),
 side.buffer(3,cap_style="round"),geom(feature("14963445","road")).buffer(2.2,cap_style="round")])
byCell={}; areas={}
for name,poly in [("soil",Polygon(edge+midBand[::-1])),("grass",Polygon(midBand+outer[::-1]))]:
 poly=make_valid(poly).difference(roads)
 areas[name]=round(poly.area,3)
 for e in range(math.floor(poly.bounds[0]/96),math.floor(poly.bounds[2]/96)+1):
  for n in range(math.floor(poly.bounds[1]/96),math.floor(poly.bounds[3]/96)+1):
   key=f"x{e}-z{n}"
   for piece in lib["geoms"](poly.intersection(box(96*e,96*n,96*(e+1),96*(n+1))),"Polygon"):
    if piece.area<.01:continue
    for t in constrained_delaunay_triangles(piece).geoms:
     row=[[round(v*1000) for v in m] for m in list(t.exterior.coords)[:3]]
     if len(set(map(tuple,row)))!=3:continue
     byCell.setdefault(key,{}).setdefault(name,[]).append(row)
supports=[[386.05,295.24],[398.55,306.19]]
assert all(main.distance(Point(a))>9 and side.distance(Point(a))>5 for a in supports)
write("source.json",{"schema":"scenurgy.vodoprovodnaya-lower-visible-front.v1","sourceTile":page["tile"],"frame":page["frame"]["id"],
 "vectorSha256":page["source"]["vectorSha256"],"streetRef":["7678982",111],"reservedBranchRef":["2442481",140],
 "streetJoin":point(join.coords[0]),"vergeM2":areas,"triangles":byCell,
 "photoPipe":{"supports":supports,"heightM":6,"radiusM":.37,"stationIds":["1408449865_648967304_23_1758789078","1408451905_648964934_23_1758789075","1408452669_648964070_23_1758789073"],
  "axisClearanceM":[round(main.distance(Point(a)),5) for a in supports],"branchClearanceM":[round(side.distance(Point(a)),5) for a in supports]}})