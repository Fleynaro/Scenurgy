"""Fit two observed, publicly visible no. 5 street reaches without recreating traffic or a new entrance."""
from pathlib import Path
import math,json,runpy,argparse
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point,box,MultiPoint
from shapely.ops import unary_union
H=Path(__file__).resolve().parent
T=H.parent
read=lambda p: json.loads(p.read_text(encoding="utf-8-sig"))
J=read(H/"source.json"); A=J["source"]
p=J["publicForecourt"]
building=unary_union([Polygon(r[0],r[1:]) for key in ("105875239","105869863") for b in A[key] for r in b["polygons"]])
landing=MultiPoint(p["landing"]).convex_hull
lib=runpy.run_path(str(T.parent/"south-pedestrian-crossings"/"compile-aprons.py"))
features=[r for t in (T,T.parent/"15-21490-9903") for r in read(t/"archive-inventory.json")["streets"] if r["kind"] in ("road","parking","walk","green")]
interest=box(239,-423,313,-382)
base=lib["archive_cover"](features,interest)
paving=lib["archive_cover"]([r for r in features if r["kind"]!="green"],interest)
# Do not cover the recessed building, porch landing or the future accessible grade.
a,b=p["wallEndA"],p["wallEndB"]
dx,dz=b[0]-a[0],b[1]-a[1]
mag=math.hypot(dx,dz); u=(dx/mag,dz/mag); n=(u[1],-u[0])
cx,cz=p["center"]
def at(t,dep):return (cx+t*u[0]+dep*n[0],cz+t*u[1]+dep*n[1])
ramp=Polygon([at(t,d) for t,d in [(0,.02),(p["towardEastLength"],.02),(p["towardEastLength"],p["outerOffset"]),(0,p["outerOffset"])]])
# The main width fill follows the photographed public roadway mouth. A second,
# narrower driveway fill is independent and never claims the enclosed court.
road=unary_union([Polygon(v) for v in J["publicRoadAprons"]]).difference(unary_union([base,building,landing,ramp]))
step_tie=Polygon([at(t,d) for t,d in [(-1.72,.86),(-.01,.86),(-.01,2.65),(-1.72,2.65)]])
walk=Polygon(p["walk"]).union(step_tie).difference(unary_union([base,building,road,landing,ramp]))
lawn=unary_union([Polygon(p["lawn"]),Polygon(J["northGreen"])]).difference(unary_union([base,building,road,walk,landing,ramp]))
for q in p["trees"]:
    pt=Point(q["at"])
    assert paving.union(road).union(walk).distance(pt)>.13 and building.distance(pt)>.12,(q,paving.union(road).union(walk).distance(pt),building.distance(pt))
cells={}
fmt=lambda f:round(f,6)
areas={}
for kind,geo in {"road":road,"walk":walk,"lawn":lawn}.items():
    areas[kind]=fmt(geo.area)
    if geo.is_empty:continue
    west,s,east,north=geo.bounds
    for i in range(math.floor(west/96),math.floor(east/96)+1):
        for j in range(math.floor(s/96),math.floor(north/96)+1):
            t=geo.intersection(box(i*96,j*96,(i+1)*96,(j+1)*96))
            if t.area<.001:continue
            tr=[[[fmt(x),fmt(y)] for x,y in list(xp.exterior.coords)[:3]] for xp in constrained_delaunay_triangles(t).geoms if xp.area>1e-8]
            assert abs(sum(Polygon(r).area for r in tr)-t.area)<.003
            cells.setdefault(f"x{i}-z{j}",{})[kind]=tr
allnew=road.union(walk).union(lawn)
out={"areasM2":areas,"existingSurfaceOverlapM2":fmt(allnew.intersection(base).area),"buildingOverlapM2":fmt(allnew.intersection(building).area),
"walkLandingOverlapM2":fmt(walk.intersection(landing).area),"northApronRoadSeamM":fmt(road.distance(base)),
"rampLandingContactM":fmt(ramp.distance(landing)),"rampFootprintOverlapM2":fmt(ramp.intersection(building).area),
"rampFootwalkContactM":fmt(ramp.distance(walk)),"rampLaneOverlapM2":fmt(ramp.intersection(paving).area),"roadOrRoutingChanged":False,"cells":cells}
assert out["existingSurfaceOverlapM2"]==out["buildingOverlapM2"]==out["walkLandingOverlapM2"]==out["northApronRoadSeamM"]==out["rampLandingContactM"]==out["rampLaneOverlapM2"]==0
assert out["rampFootwalkContactM"]<.03
q=argparse.ArgumentParser()
q.add_argument("--check",action="store_true")
f=H/"approach.generated.json"; raw=json.dumps(out,sort_keys=True,separators=(",",":"))+"\n"
if q.parse_args().check:assert f.read_text(encoding="utf-8")==raw
else:f.write_text(raw,encoding="utf-8")
print({k:v if k!="cells" else sorted(v) for k,v in out.items()})
