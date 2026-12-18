"""Fit a photographed upper shop approach to the two unchanged source shells."""
import argparse,json,math,runpy
from pathlib import Path
from shapely.geometry import shape, Point, Polygon, LineString, box
from shapely.ops import transform, unary_union
here=Path(__file__).resolve().parent
lib=runpy.run_path(str(here.parents[2]/"area/capture-area.py"))
arg=argparse.ArgumentParser(description=__doc__); arg.add_argument("page",type=Path)
page=json.loads(arg.parse_args().page.read_text(encoding="utf-8-sig"))
assert page["tile"]=="15/21491/9902" and page["frame"]["id"]=="perm-kondratovo-enu-v1"
def lookup(id):return next(f for f in page["features"] if f["source"]["partId"]==id)
def g(id):return transform(lib["enu"],shape(lookup(id)["geometry"]))
def point(p):return [round(float(x),6) for x in p]
def sub(a,b):return tuple(q-r for q,r in zip(a,b))
def dot(a,b):return sum(l*r for l,r in zip(a,b))
def add(o,d,s):return tuple(a+b*s for a,b in zip(o,d))
p,t=g("6982851160"),g("4499840500")
body=unary_union([p,t]);pr=list(p.exterior.coords);tr=list(t.exterior.coords)
a,b=g("5923237").coords;u=tuple(x/math.dist(a,b) for x in sub(b,a));n=(u[1],-u[0])
body_edge=[tr[15],pr[2],pr[1],pr[0],pr[5],tr[9],tr[8]]
tie=[dot(sub(body_edge[i],a),u) for i in [0,-1]]
def apron_edge(x):return add(add(a,u,x),n,-.96)
apron=Polygon([apron_edge(tie[0]),*body_edge,apron_edge(tie[1])])
assert apron.is_valid and apron.intersection(body).area<1e-6
assert apron.intersection(g("7678982").buffer(3.25)).area==0
assert apron.intersection(g("2293576").buffer(2.1)).area==0
assert all(apron.intersection(g(i)).area==0 for i in ("1667465","2515229","2261428"))
def wall(a,b):
 length=math.dist(a,b); u=tuple(x/length for x in sub(b,a)); n=(u[1],-u[0])
 if body.contains(Point(add(add(a,u,length*.5),n,.08))):n=(-n[0],-n[1])
 assert not body.contains(Point(add(add(a,u,length*.5),n,.08)))
 return a,b,u,n,length
e1=wall(pr[2],pr[1]); e2=wall(pr[0],pr[5])
def proj(e,s,d):return add(add(e[0],e[2],s),e[3],d)
def quad(e,x,y,d0,d1):return Polygon([proj(e,x,d0),proj(e,y,d0),proj(e,y,d1),proj(e,x,d1)])
# Positions from visible elements relative to two exact public pod walls; do not extend behind the arch.
steps=(1.03,4.23,1.30,2.52)
ramp=(1.12,e2[-1]-.05,.13,1.43)
l1=quad(e1,.39,e1[-1],0,steps[2])
l2=quad(e2,0,ramp[0],0,ramp[3])
# The pod has a right-angled rebate; cap only the small outside join between its two plates.
bridge=Polygon([e1[1],proj(e1,e1[-1],steps[2]),proj(e2,0,ramp[3]),e2[0]])
landing=unary_union([l1,l2,bridge]).difference(body)
assert landing.is_valid and landing.geom_type=="Polygon"
assert landing.difference(apron).area<1e-6
stairs=quad(e1,*steps); slope=quad(e2,*ramp)
assert stairs.difference(apron).area<1e-6 and slope.difference(apron).area<1e-6
assert stairs.intersection(landing).area<1e-6 and slope.intersection(landing).area<1e-6
def slices(poly):
 pieces={}
 for i in range(math.floor(poly.bounds[0]/96),math.floor(poly.bounds[2]/96)+1):
  for j in range(math.floor(poly.bounds[1]/96),math.floor(poly.bounds[3]/96)+1):
   cells=poly.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
   pieces[f"x{i}-z{j}"]=[lib["encode_polygon"](q) for q in lib["geoms"](cells,"Polygon") if q.area>.00001]
 return {k:v for k,v in pieces.items() if v}
# Sight rays sampled in the renderFacade frame for the glazed upper entrance.
# A ground reference or notice is not baked into walls and no pixels enter the asset.
shots=[
 ("1408439086_648978668_23_1758789095",(56.108001,57.979098),327,(242,162)),
 ("1408441198_648976635_23_1758789091",(56.108355,57.979279),264,(355,164)),
]
def shot(v):
 sid,ll,yaw,(px,py)=v;c=lib["enu"](*ll);scale=math.tan(math.radians(27));s=(2*px/760-1)*scale;z=(1-2*py/456)*scale*480/784
 pitch=math.radians(-3);beta=math.radians(yaw)+math.atan2(s,math.cos(pitch)-z*math.sin(pitch))
 ray=LineString([c,add(c,(math.sin(beta),math.cos(beta)),90)])
 hit=ray.intersection(body.boundary)
 hits=sorted((Point(c).distance(q),q) for q in lib["geoms"](hit,"Point"))
 assert hits
 atWall=hits[0][1]
 wallSeg=LineString(e1[:2])
 return {"sample":sid,"eye":point(c),"yaw":round(math.degrees(beta)%360,5),"hit":point(atWall.coords[0]),"wallErrorM":round(wallSeg.distance(atWall),5),"stationM":round(wallSeg.project(atWall),5)}
witness=[shot(v) for v in shots]
print("rays",witness)
assert max(v["wallErrorM"] for v in witness)<.35
out={"schema":"scenurgy.vodoprovodnaya-storefront.v1","sourceTile":page["tile"],"frame":page["frame"]["id"],
 "vectorSha256":page["source"]["vectorSha256"],"owner":"4499845020","shellRefs":[["6982851160",963],["4499840500",967]],
 "walkRef":["5923237",201],"walkSideM":-.96,"walkStationsM":point(tie),"contacts":[point(apron_edge(x)) for x in tie],
 "roadRefs":[["7678982",111],["2293576",149]],"baseM":.525,"landingM":1.075,"apronAreaM2":round(apron.area,6),
 "apron":slices(apron),"landing":slices(landing),"landingOutline":[point(q) for q in landing.exterior.coords],
 "wallFrames":[{"a":point(e[0]),"b":point(e[1]),"normal":point(e[3]),"lengthM":round(e[-1],6)} for e in [e1,e2]],
 "steps":steps,"ramp":ramp,"refs":[v[0] for v in shots]+["1408436944_648980431_23_1758789100","1408442230_648976992_23_1789968140"],
 "doorWitness":witness}
(here/"source.json").write_text(json.dumps(out,separators=(",",":"),allow_nan=False)+"\n",encoding="utf-8",newline="\n")