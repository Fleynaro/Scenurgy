"""Fit the dated gravel court margins and guard rails without importing photographs or changing the road axes."""
from pathlib import Path
import math,json,runpy,argparse
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point,box
from shapely.ops import unary_union
from shapely.affinity import scale
H=Path(__file__).resolve().parent
T=H.parent
read=lambda p: json.loads(p.read_text(encoding="utf-8-sig"))
J=read(H/"source.json"); A=J["source"]
occupancy=unary_union([Polygon(r[0],r[1:]) for key in ("105869640","105904287") for b in A[key] for r in b["polygons"]])
lib=runpy.run_path(str(T.parent/"south-pedestrian-crossings"/"compile-aprons.py"))
features=[r for t in (T,T.parent/"15-21490-9903") for r in read(t/"archive-inventory.json")["streets"] if r["kind"] in ("road","parking","walk","green")]
interest=box(233,-333,314,-266)
base=lib["archive_cover"](features,interest)
paving=lib["archive_cover"]([r for r in features if r["kind"]!="green"],interest)
islands=[scale(Point(t["at"]).buffer(1,quad_segs=8),t["rx"],t["rz"]) for t in J["treeIslands"]]
for t in J["treeIslands"]:
    at=Point(t["at"])
    assert paving.distance(at)>.22 and occupancy.distance(at)>.22,(t,paving.distance(at),occupancy.distance(at))
lo,hi=J["rails"]["fromN"],J["rails"]["toN"]
axis=LineString(next(x for x in A["10020420"] if x["tile"]=="15/21491/9903")["l"][0][-2:])
bottom=axis.intersection(box(263,lo,273,hi))
assert bottom.geom_type=="LineString"
fullWalk=bottom.buffer(1.02,cap_style="flat",join_style="mitre")
west,inner=[Polygon(J["gravel"][k]).difference(unary_union([base,occupancy,fullWalk,*islands])) for k in ("west","inner")]
assert west.area>120 and inner.area>420 and west.intersection(inner).area<1e-6
walk=fullWalk.difference(base)
islandSoil=unary_union(islands).difference(unary_union([base,occupancy,inner,west,walk]))
cells={}
fmt=lambda f:round(f,6)
areas={}
for kind,geo in {"west":west,"inner":inner,"walk":walk,"soil":islandSoil}.items():
    areas[kind]=fmt(geo.area)
    if geo.is_empty:continue
    w,s,e,n=geo.bounds
    for i in range(math.floor(w/96),math.floor(e/96)+1):
        for j in range(math.floor(s/96),math.floor(n/96)+1):
            t=geo.intersection(box(i*96,j*96,(i+1)*96,(j+1)*96))
            if t.area<.001:continue
            tr=[[[fmt(x),fmt(y)] for x,y in list(p.exterior.coords)[:3]] for p in constrained_delaunay_triangles(t).geoms if p.area>1e-8]
            assert abs(sum(Polygon(r).area for r in tr)-t.area)<.003
            cells.setdefault(f"x{i}-z{j}",{})[kind]=tr
railings={}
for i in [-1,1]:
    line=bottom.offset_curve(i*J["rails"]["offset"])
    assert line.geom_type=="LineString"
    assert line.distance(axis)>.929 and line.distance(occupancy)>1,(line.distance(axis),line.distance(occupancy),list(line.coords),list(bottom.coords),list(axis.coords))
    count=math.ceil(line.length/1.76)
    for j in range(count):
        a,b=[line.interpolate(f/count,normalized=True) for f in (j,j+1)]
        m=line.interpolate((j+.5)/count,normalized=True)
        cell=f"x{math.floor(m.x/96)}-z{math.floor(m.y/96)}"
        cells.setdefault(cell,{}).setdefault("rail",[]).append(([fmt(a.x),fmt(a.y)],[fmt(b.x),fmt(b.y)]))
    railings[str(i)]=fmt(line.length)
out={"areasM2":areas,"railLengthM":railings,"minPedestrianClearWidthM":fmt(2*J["rails"]["offset"]-.070),
"existingSurfaceOverlapM2":fmt(west.union(inner).union(islandSoil).union(walk).intersection(base).area),
"buildingOverlapM2":fmt(west.union(inner).union(islandSoil).union(walk).intersection(occupancy).area),"roadOrRoutingChanged":False,"cells":cells}
assert out["existingSurfaceOverlapM2"]==out["buildingOverlapM2"]==0 and out["minPedestrianClearWidthM"]>1.75
p=argparse.ArgumentParser()
p.add_argument("--check",action="store_true")
f=H/"court.generated.json"; raw=json.dumps(out,sort_keys=True,separators=(",",":"))+"\n"
if p.parse_args().check:assert f.read_text(encoding="utf-8")==raw
else:f.write_text(raw,encoding="utf-8")
print({k:v if k!="cells" else sorted(v) for k,v in out.items()})
