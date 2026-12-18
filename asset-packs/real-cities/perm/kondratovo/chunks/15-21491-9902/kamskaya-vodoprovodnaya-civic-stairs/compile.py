"""Compile the surveyed civic promenade and two photographed terrace stairs."""
import argparse,json,math,runpy
from pathlib import Path
from shapely.geometry import shape,Point,Polygon,LineString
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
p=feature("5923237","road")
g=geom(p); a,b=g.coords
L=g.length; u=((b[0]-a[0])/L,(b[1]-a[1])/L); n=(u[1],-u[0])
def at(m,v):return (a[0]+u[0]*m+n[0]*v,a[1]+u[1]*m+n[1]*v)
s=feature("2293576","road"); drive=geom(s)
assert drive.distance(Point(b))<1e-8
lids=["1667465","2515229","2261428"]
greens=unary_union([geom(feature(i,"vegetation")) for i in lids])
main=geom(feature("7678982","road"))
assert main.distance(g)>10
stair=[]
for d,w,ids in [(13.76,1.76,["1408436944_648980431_23_1758789100","1408439086_648978668_23_1758789095"]),(31.96,1.34,["1408439086_648978668_23_1758789095","1408441198_648976635_23_1758789091"])]:
 vs=[at(d-w*.5,2.025),at(d+w*.5,2.025),at(d+w*.5,4.52),at(d-w*.5,4.52)]
 poly=Polygon(vs)
 assert poly.intersection(greens).area<.001
 assert poly.distance(main)>4.8 and poly.distance(drive)>6
 assert Point(vs[0]).distance(greens)<1.5
 stair.append({"stationM":d,"widthM":w,"outerM":4.52,"innerM":2.025,"grassClearanceM":round(poly.distance(greens),5),"witnesses":ids})
# Protect drive/walk overlap by terminating the visible raised strip at the
# closest original 4.2 m drive edge. Preserve its untouched planar source
# contact at the exact archive join, also in strict archive mode.
rim=[LineString([at(0,w),at(L,w)]) for w in (-.96,0,2.025)]
edge=drive.buffer(2.1,join_style="mitre",cap_style="flat")
cuts=[]
for r in rim:
 points=r.intersection(edge)
 assert not points.is_empty
 from shapely.ops import nearest_points
 h=nearest_points(Point(r.coords[0]),points)[1];cuts.append(r.project(h))
write("source.json",{
 "schema":"scenurgy.kamskaya-vod-civic-stairs.v1","sourceTile":page["tile"],"frame":page["frame"]["id"],
 "vectorSha256":page["source"]["vectorSha256"],"footwayRef":["5923237",201],"roadRef":["2293576",149],
 "grassIds":lids,"axis":[point(a),point(b)],"lengthM":round(L,6),"clipEndStationsM":point(cuts),
 "cutMaxM":round(L-min(cuts),6),"elevationM":[.052,.525],"stairways":stair,
})