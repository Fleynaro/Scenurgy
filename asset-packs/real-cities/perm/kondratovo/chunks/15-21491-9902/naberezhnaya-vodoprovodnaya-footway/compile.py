"""Export only the two visible archive owners and the exact sidewalk controls."""
import argparse,json,runpy
from pathlib import Path
from shapely.geometry import shape,Point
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
p=feature("1681789","road");q=feature("11247164","road");line,stub=geom(p),geom(q)
cross=line.intersection(stub);assert isinstance(cross,Point)
v=min(range(len(line.coords)),key=lambda i:Point(line.coords[i]).distance(cross));assert v==2
snapshot={"schema":"scenurgy.naberezhnaya-vodoprovodnaya-footway.v1","sourceTile":page["tile"],"frame":page["frame"]["id"],
 "vectorSha256":page["source"]["vectorSha256"],"walkRef":[p["source"]["id"],p["source"]["index"]],
 "mouthRef":[q["source"]["id"],q["source"]["index"]],"axes":[point(k) for k in line.coords[v-1:v+2]],
 "mouthCross":point(cross.coords[0]),"mouthAxis":[point(k) for k in stub.coords[:2]]}
write("source.json",snapshot)
for id in ("6799074874","6985986880"):
 f=feature(id,"building");g=geom(f)
 assert f["properties"]["height"]==3 and g.geom_type=="Polygon"
 shape0=lib["encode_polygon"](g)
 assert shape0 and shape0["roof"]
 write("g"+id+".source.json",{"id":id,"ownerTile":page["tile"],"label":id,"refs":[f'{page["tile"]}#{f["source"]["index"]}'],
  "parts":[{"id":f["source"]["partId"],"h":3,"polys":[shape0]}]})