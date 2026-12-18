"""Compile the public sidewalk from the photographed brick frontage to the existing Slobodskaya mouth."""
import argparse,json,math,runpy
from pathlib import Path
from shapely.geometry import shape, Point, Polygon, box
from shapely.ops import transform,unary_union
here=Path(__file__).resolve().parent
lib=runpy.run_path(str(here.parents[2]/"area/capture-area.py"))
arg=argparse.ArgumentParser(description=__doc__); arg.add_argument("page",type=Path)
page=json.loads(arg.parse_args().page.read_text(encoding="utf-8-sig"))
assert page["tile"]=="15/21491/9902"
def f(i):return next(p for p in page["features"] if p["source"]["index"]==i)
def g(i):return transform(lib["enu"],shape(f(i)["geometry"]))
def point(p):return [round(float(x),6) for x in p]
def sample(x,y,n):
 return [x+(y-x)*j/n for j in range(n+1)]
axis,side,terminal=g(111),g(160),g(191)
seam=axis.project(Point(side.coords[-1])); assert axis.distance(Point(side.coords[-1]))<1e-6
start=184.0; end=seam
existing=json.loads((here.parent/"lower-slobodskaya-road/surface.generated.json").read_text(encoding="utf-8-sig"))
side_mask=unary_union([Polygon(t) for v in existing["populatedCells"].values() for t in v.get("road",[])])
av=axis.buffer(3.25,join_style="mitre",cap_style="flat")
mask=unary_union([av,side_mask])
build=unary_union([g(p["source"]["index"]) for p in page["features"] if p["source"]["layer"]=="building" and g(p["source"]["index"]).intersects(box(379,261,446,341))])
walk=terminal.buffer(.775,cap_style="flat",join_style="mitre")
def frame(s):
 a=axis.interpolate(s-1.10); b=axis.interpolate(s+1.10); c=axis.interpolate(s)
 t=((b.x-a.x)/a.distance(b),(b.y-a.y)/a.distance(b));return (c.x,c.y),(t[1],-t[0]),t
def pos(s,d):
 p,n,t=frame(s);return (p[0]+n[0]*(3.299+d),p[1]+n[1]*(3.299+d))
def strip(a,b,d0,d1):
 return Polygon([pos(a,d0(a)),pos(b,d0(b)),pos(b,d1(b)),pos(a,d1(a))])
stations=sorted(set([start,end,241.0,245.9,248.5,*sample(start,end,40)]))
paving=[]
for a,b in zip(stations[:-1],stations[1:]):
 # Abut the existing street at its exact rendered geometry. Do not mask the existing travel surface.
 p=strip(a,b,lambda t:.14,lambda t:1.95).difference(mask).difference(walk)
 paving.extend((a,b,o) for o in lib["geoms"](p,"Polygon") if o.area>.000001)
assert sum(o.intersection(mask).area for a,b,o in paving)<1e-8
assert sum(o.intersection(build).area for a,b,o in paving)<1e-8
def layer(poly,conv=lambda p:p):
 out={}
 for i in range(math.floor(poly.bounds[0]/96),math.floor(poly.bounds[2]/96)+1):
  for j in range(math.floor(poly.bounds[1]/96),math.floor(poly.bounds[3]/96)+1):
   cells=poly.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
   out[f"x{i}-z{j}"]=[conv(q) for q in lib["geoms"](cells,"Polygon") if q.area>.000001]
 return {k:v for k,v in out.items() if v}
def triang(p):
 import shapely
 return [[point(v) for v in list(t.exterior.coords)[:3]] for t in lib["geoms"](shapely.constrained_delaunay_triangles(p),'Polygon')]
out={}
def height(p,key):
 s=axis.project(Point(p));d=axis.distance(Point(p))-3.299
 ramp=max(0.,min(1.,(248.5-s)/(248.5-245.90)))
 if key=="walk":return round(.026+ramp*(.071-(max(0.,min(1.,(d-.14)/1.81))*.032)),6)
 if key=="turf":return round(.025+.031*max(0,1-(d-1.95)/.64),6)
 return .0255
def record(k,a,b,p):
 for k0,ls in layer(p,triang).items():
  out.setdefault(k0,{}).setdefault(k,[]).extend([[x,height([x,z],k),z] for x,z in t] for l in ls for t in l)
for a,b,p in paving:record("walk",a,b,p)
# Tapered public-side cover from the new walk to observed meadow. It does not
# enter the blue building plot or cross the other newly reconstructed road.
def turf_w(s):
 f=min(1.,max(0.,(s-184)/6),max(0.,(245.9-s)/6))
 return 1.95+f*(3.92+.84*math.sin(s*.11)+.61*math.sin(s*.257))
for a,b in zip(stations[:-1],stations[1:]):
 if b>245.9:break
 p=strip(a,b,lambda _:1.95,turf_w).difference(mask).difference(build).difference(walk)
 for o in lib["geoms"](p,"Polygon"):
  if o.area>.0001:record("turf",a,b,o)
# Match the visible outside of the beige worn mouth. The surface only flares
# from the footway; only external land outside the existing road is added.
a,b=245.9,end
def flank(s):return 1.95+3*min(1,(s-a)/2.5)
mouth=strip(a,b,lambda _:1.95,flank).difference(mask).difference(walk).difference(build)
for o in lib["geoms"](mouth,"Polygon"):
 if o.area>.0001:record("apron",a,b,o)
bench=(425.096828,306.732000);block=(424.015346,304.962125)
pad=g(878);assert pad.distance(Point(bench))>10
assert all(mask.distance(Point(p))>6 for p in [bench,block])
def project(s,d):return [point(pos(s,d)),round(s,6)]
coords=[{"s":round(s,6),"inner":point(pos(s,0)),"lip":point(pos(s,.14)),"rail":point(pos(s,.34)),"outer":point(pos(s,1.95)),"normal":point(frame(s)[1])} for s in stations if s<=248.5]
out0={"schema":"scenurgy.vodoprovodnaya-junction-walk.v1","sourceTile":page["tile"],"frame":page["frame"]["id"],
 "vectorSha256":page["source"]["vectorSha256"],"roads":[["7678982",111],["16017385",160]],"existingWalk":["1681789",191],
 "sourceJunction":point(side.coords[-1]),"existingWalkCap":point(terminal.coords[0]),"spanM":[start,round(end,6)],"curbEndM":248.5,
 "railEndM":244.70,"placedBench":point(bench),"placedBlock":point(block),"benchAwayFromAxisM":round(axis.distance(Point(bench)),6),
 "benchWitnesses":[["1408451905_648964934_23_1758789075",142,[334,219],[382,216]],["1408452669_648964070_23_1758789073",147,[542,206],[565,206]]],
 "contextWitnesses":["1408449865_648967304_23_1758789078","1408453981_648962599_23_1758789071"],
 "profile":coords,"railJoin":point(pos(183.68,.34)),"ground":out,"pavingM2":round(sum(o.area for a,b,o in paving),6),"roadOverlapM2":0}
(here/"source.json").write_text(json.dumps(out0,separators=(",",":"),allow_nan=False)+"\n",encoding="utf-8",newline="\n")