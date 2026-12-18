"""The three photographed public banks of archive lane 14816743; no changes to vehicle or pedestrian routing."""
from pathlib import Path
import math,json,runpy,argparse
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point,box
from shapely.ops import unary_union
H=Path(__file__).resolve().parent
T=H.parent
read=lambda p: json.loads(p.read_text(encoding="utf-8-sig"))
J=read(H/"source.json"); A=J["source"]
building=unary_union([Polygon(r[0],r[1:]) for key in ("105890290","1580492374","105867642","105875239") for b in A[key] for r in b["polygons"]])
lib=runpy.run_path(str(T.parent/"south-pedestrian-crossings"/"compile-aprons.py"))
features=[r for r in read(T/"archive-inventory.json")["streets"] if r["kind"] in ("road","parking","walk","green")]
interest=box(305,-461,350,-403)
base=lib["archive_cover"](features,interest)
paving=lib["archive_cover"]([r for r in features if r["kind"]!="green"],interest)
laneRibbon=lib["archive_cover"]([r for r in features if r["kind"]=="road"],interest)
prevent=base.union(building)
walk=unary_union([Polygon(r) for r in J["walk"].values()]).difference(prevent)
soil=unary_union([Polygon(r) for r in J["soil"].values()]).difference(prevent.union(walk))
apron=unary_union([Polygon(r) for r in J["observedAsphaltEdges"]]).difference(prevent.union(walk).union(soil))
parts={"walk":walk,"soil":soil,"apron":apron}
cells={}
fmt=lambda f:round(f,6)
areas={}
for kind,geo in parts.items():
    areas[kind]=fmt(geo.area)
    assert geo.geom_type in ("Polygon","MultiPolygon") and geo.is_valid
    xx=[[[fmt(x),fmt(y)] for x,y in list(p.exterior.coords)[:3]] for p in constrained_delaunay_triangles(geo).geoms if p.area>1e-8]
    assert abs(sum(Polygon(r).area for r in xx)-geo.area)<.003
    assert all(288<x<384 and -480<y<-384 for r in xx for x,y in r)
    cells[kind]=xx
lengths={}
for k,l in J["curb"].items():
    # Ignore any trim that would extend over an existing major route or shell.
    # Preserve the hand-fitted convex corner segments rather than averaging a chord through the turf.
    line=LineString(l).difference(building.union(laneRibbon.buffer(.05)))
    paths=[line] if line.geom_type=="LineString" else [p for p in line.geoms if p.geom_type=="LineString"]
    out=[]
    for path in paths:
        for a,b in zip(path.coords,path.coords[1:]):
            t=LineString([a,b])
            if t.length<.05:continue
            n=math.ceil(t.length/1.26)
            for i in range(n):
                u=t.interpolate(i/n,normalized=True); v=t.interpolate((i+1)/n,normalized=True)
                out.append([[fmt(u.x),fmt(u.y)],[fmt(v.x),fmt(v.y)]])
    cells["curb"+k.title()]=out
    lengths[k]=fmt(sum(LineString(x).length for x in out))
for key in ("fittedShrub","fittedClump"):
    pt=Point(J[key])
    assert paving.union(walk).distance(pt)>.20 and building.distance(pt)>.22,(key,paving.union(walk).distance(pt),building.distance(pt))
data={"areaM2":areas,"curbLengthM":lengths,"newPavingOverlapM2":fmt(walk.union(soil).union(apron).intersection(base).area),
"buildingOverlapM2":fmt(walk.union(soil).union(apron).intersection(building).area),"asphaltSeamM":fmt(apron.distance(laneRibbon)),"existingRoadOrRouteChanged":False,"parkingSpots":0,"cell":"x3-z-5","parts":cells}
assert data["newPavingOverlapM2"]==data["buildingOverlapM2"]==data["asphaltSeamM"]==0 and sum(lengths.values())>25
pa=argparse.ArgumentParser()
pa.add_argument("--check",action="store_true")
f=H/"banks.generated.json"; raw=json.dumps(data,sort_keys=True,separators=(",",":"))+"\n"
if pa.parse_args().check:assert f.read_text(encoding="utf-8")==raw
else:f.write_text(raw,encoding="utf-8")
print({k:v if k!="parts" else sorted(v) for k,v in data.items()})
