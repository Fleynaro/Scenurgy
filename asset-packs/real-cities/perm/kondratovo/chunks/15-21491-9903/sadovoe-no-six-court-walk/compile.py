"""Complement only the photographed south curb and entrance mouths of lane 18975890."""
from pathlib import Path
import math,json,runpy,argparse
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point,MultiPoint,box
from shapely.ops import unary_union,nearest_points
H=Path(__file__).resolve().parent
T=H.parent
read=lambda p: json.loads(p.read_text(encoding="utf-8-sig"))
J=read(H/"source.json"); A=J["source"]
p0,p1=A["18975890"][1]["l"][0][-1:-3:-1]
axis=LineString([p0,p1])
front=unary_union([Polygon(r[0],r[1:]) for b in A["105904287"] for r in b["polygons"]])
lib=runpy.run_path(str(T.parent/"south-pedestrian-crossings"/"compile-aprons.py"))
features=[r for r in read(T/"archive-inventory.json")["streets"] if r["kind"] in ("road","parking","walk","green") and r["id"] not in J["walkFlareWidths"]]
base=lib["archive_cover"](features,box(242,-345,307,-326))
a,b=J["reachE"]; side=J["curb"]["southOfAxis"]; outer=J["curb"]["sidewalkOuter"]
east0,north0=p0;dx,dz=p1[0]-east0,p1[1]-north0; L=axis.length
south=(dz/L,-dx/L)
def pos(x,w):
    return [x+south[0]*w,north0+(x-east0)*dz/dx+south[1]*w]
def stripe(a,b,l,r):
    return Polygon([pos(a,l),pos(b,l),pos(b,r),pos(a,r)])
# Asphalt wedges taper to the original ribbon on both ends; there is no
# fictional extension of the lane or replacement of an existing surface.
wings=unary_union([stripe(a+1.6,b-1.6,2.08,side),Polygon([pos(a,2.08),pos(a+1.6,side),pos(a+1.6,2.08)]),Polygon([pos(b,2.08),pos(b-1.6,side),pos(b-1.6,2.08)])])
bareWalk=stripe(a+1.6,b-1.6,side,outer)
refs={k:LineString(A[k][0]["l"][0]) for k in J["walkFlareWidths"]}
landings={k:MultiPoint(f["points"]).convex_hull for k,f in J["thresholds"].items()}
landing_footprints=unary_union(list(landings.values()))
supports=[LineString([line.interpolate(.24),nearest_points(Point(line.coords[0]),landings[k])[1]]).buffer(.785,cap_style="square") for k,line in refs.items()]
entries=unary_union(supports+[line.buffer(J["walkFlareWidths"][k]/2,cap_style="flat",join_style="mitre").intersection(stripe(a,b,side,13.0)).difference(wings) for k,line in refs.items()])
apron=wings.difference(front.union(base))
walk=bareWalk.union(entries).difference(wings.union(front).union(base).union(landing_footprints))
turf=stripe(a+1.6,b-1.6,outer,10.45).difference(front.union(base).union(walk).union(landing_footprints))
edge=LineString([pos(a+1.6,side-.01),pos(b-1.6,side-.01)]).difference(front)
corners={}
def fmt(x):return round(x,6)
def center_cell(x,z):return f"x{math.floor(x/96)}-z{math.floor(z/96)}"
stats={}
for kind,g in {"road":apron,"walk":walk,"turf":turf}.items():
    west,s,east,n=g.bounds
    stats[kind]=fmt(g.area)
    for i in range(math.floor(west/96),math.floor(east/96)+1):
        for j in range(math.floor(s/96),math.floor(n/96)+1):
            t=g.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
            if t.area<.001:continue
            tr=[[[fmt(x),fmt(y)] for x,y in list(p.exterior.coords)[:3]] for p in constrained_delaunay_triangles(t).geoms if p.area>1e-8]
            assert abs(sum(Polygon(q).area for q in tr)-t.area)<.002
            corners.setdefault(f"x{i}-z{j}",{})[kind]=tr
N=math.ceil(edge.length/1.26)
for i in range(N):
    l=edge.interpolate(i/N,normalized=True); r=edge.interpolate((i+1)/N,normalized=True); mid=edge.interpolate((i+.5)/N,normalized=True)
    corners.setdefault(center_cell(mid.x,mid.y),{}).setdefault("curb",[]).append([[fmt(l.x),fmt(l.y)],[fmt(r.x),fmt(r.y)]])
allPaving=unary_union([apron,walk,base])
for obs in J["landscape"]:
    at=Point(obs["tree"])
    assert allPaving.distance(at)>.21 and front.distance(at)>.25,(obs,allPaving.distance(at),front.distance(at))
for obs in J["bins"]:
    at=Point(obs)
    assert allPaving.distance(at)>.09 and front.distance(at)>.2,(obs,allPaving.distance(at),front.distance(at))
signed_offset=lambda p:(p[0]-east0)*south[0]+(p[1]-north0)*south[1]
walk_pts=[p for v in corners.values() for tri in v.get("walk",[]) for p in tri]
min_walk_offset=min(map(signed_offset,walk_pts))
assert min_walk_offset>=side-.000004,(min_walk_offset,side)
result={"areasM2":stats,"curbLengthM":fmt(edge.length),"pathsM":{k:fmt(l.length) for k,l in refs.items()},
 "existingSurfaceOverlapM2":fmt(walk.union(apron).intersection(base).area),"footprintOverlapM2":fmt(walk.union(apron).intersection(front).area),
 "maxConnectionGapM":fmt(max(walk.distance(line.buffer(.8,cap_style="flat")) for line in refs.values())), "nearestWalkToRoadAxisM":fmt(min_walk_offset),"maxLandingGapM":fmt(max(walk.distance(t) for t in landings.values())),"landingOverlapM2":fmt(walk.intersection(landing_footprints).area), "turfOverlapM2":fmt(turf.intersection(front.union(walk).union(base)).area),
 "cells":corners}
assert result["footprintOverlapM2"]==result["existingSurfaceOverlapM2"]==result["maxConnectionGapM"]==result["turfOverlapM2"]==result["maxLandingGapM"]==result["landingOverlapM2"]==0,result
p=argparse.ArgumentParser()
p.add_argument("--check",action="store_true")
f=H/"walk.generated.json"; raw=json.dumps(result,sort_keys=True,separators=(",",":"))+"\n"
if p.parse_args().check:assert f.read_text(encoding="utf-8")==raw
else:f.write_text(raw,encoding="utf-8")
print({k:v if k!="cells" else sorted(v) for k,v in result.items()})
