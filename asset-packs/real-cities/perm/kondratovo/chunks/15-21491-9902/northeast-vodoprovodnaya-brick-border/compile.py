"""Compile the public sidewalk's real road axis and two observed fence fragments."""
import argparse,json,math,runpy
from pathlib import Path
from shapely.geometry import shape, LineString, Point
from shapely.ops import transform
here=Path(__file__).resolve().parent
lib=runpy.run_path(str(here.parents[2]/"area/capture-area.py"))
arg=argparse.ArgumentParser(description=__doc__);arg.add_argument("page",type=Path)
page=json.loads(arg.parse_args().page.read_text(encoding="utf-8-sig"))
assert page["tile"]=="15/21491/9902"
def f(i):return next(p for p in page["features"] if p["source"]["index"]==i)
def g(i):return transform(lib["enu"],shape(f(i)["geometry"]))
def point(p):return [round(float(x),6) for x in p]
def mid(a,b):return tuple((a+b)*.5 for a,b in zip(a,b))
def ring(i):return list(g(i).exterior.coords)
r=ring(639);q=ring(658)
fences=[(639,mid(r[6],r[7]),mid(r[4],r[8])),(658,mid(q[0],q[1]),mid(q[2],q[4]))]
assert all(LineString([a,b]).difference(g(i).buffer(.005)).length<.05 for i,a,b in fences)
r=g(111);assert f(111)["source"]["id"]=="7678982"
faces=[957,959]; heights=[f(i)["properties"]["height"] for i in faces]; assert heights==[3,3]
assert all(g(i).distance(r)>4.4 for i in faces)
span=[103.30,184.0]; gap=sorted(r.project(Point(j)) for j in [fences[0][1],fences[1][2]])
# Panoramas show an oblique flush approach, not the fence-line seam projected
# vertically. A small additional public ramp sits only on the curb itself.
gap=[round(gap[0]-1.15,6),round(gap[1]+.95,6)]
assert 5.0<gap[1]-gap[0]<8.0
axis=[point(p) for p in list(r.coords)[:10]]
out={"schema":"scenurgy.vodoprovodnaya-brick-border.v1","sourceTile":page["tile"],"frame":page["frame"]["id"],
 "vectorSha256":page["source"]["vectorSha256"],"axis":axis,"roadRef":["7678982",111],"spanM":span,"flushM":gap,
 "fences":[{"index":i,"endpoints":[point(a),point(b)],"lengthM":round(math.dist(a,b),6),"roadClearanceM":round(r.distance(LineString([a,b])),6)} for i,a,b in fences],
 "houses":[[f(i)["source"]["id"],i,f(i)["properties"]["height"]] for i in faces],"witness":["1408443369_648974378_23_1758789088","1408445695_648971941_23_1758789085","1408447735_648969718_23_1758789082","1408449865_648967304_23_1758789078"]}
(here/"source.json").write_text(json.dumps(out,separators=(",",":"),allow_nan=False)+"\n",encoding="utf-8",newline="\n")