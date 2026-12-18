"""Photographed east curb of side lane 18976053 and the three west landings of No. 4."""
from pathlib import Path
import math,json,runpy,argparse
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point,MultiPoint,box
from shapely.ops import unary_union,nearest_points
H=Path(__file__).resolve().parent
T=H.parent
read=lambda p: json.loads(p.read_text(encoding="utf-8-sig"))
J=read(H/"source.json"); A=J["source"]
axis=LineString(A["18976053"][0]["l"][0])
bend=axis.coords[1][1]
front=unary_union([Polygon(r[0],r[1:]) for b in A["105869640"] for r in b["polygons"]])
lib=runpy.run_path(str(T.parent/"south-pedestrian-crossings"/"compile-aprons.py"))
features=[r for r in read(T/"archive-inventory.json")["streets"] if r["kind"] in ("road","parking","walk","green") and r["id"] not in J["walkFlareWidths"]]
base=lib["archive_cover"](features,box(304,-327,325,-266))
a,b=J["reachN"]; side=J["curb"]["eastOfAxis"]; outer=J["curb"]["sidewalkOuter"]
def normal(z):
    coords=list(axis.coords)
    if abs(z-bend)<1e-8:
        x0,n0=coords[0]; x1,n1=coords[-1]
    elif z<bend:
        x0,n0=coords[0]; x1,n1=coords[1]
    else:
        x0,n0=coords[1]; x1,n1=coords[2]
    dx,dz=x1-x0,n1-n0; L=math.hypot(dx,dz)
    return (dz/L,-dx/L)
def pos(z,w):
    coords=list(axis.coords)
    (x0,n0),(x1,n1)=coords[:2] if z<=bend else coords[1:]
    x=x0+(x1-x0)*(z-n0)/(n1-n0)
    ex,nx=normal(z)
    return (x+ex*w,z+nx*w)
def knots(lo,hi):
    return [lo,bend,hi] if lo<bend<hi else [lo,hi]
def stripe(lo,hi,l,r):
    q=knots(lo,hi)
    return Polygon([pos(z,l) for z in q]+[pos(z,r) for z in reversed(q)])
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
turf=stripe(a+1.6,b-1.6,outer,10.15).difference(front.union(base).union(walk).union(landing_footprints))
edge=LineString([pos(z,side-.01) for z in knots(a+1.6,b-1.6)]).difference(front)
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
pavedBase=lib["archive_cover"]([r for r in features if r["kind"]!="green"],box(304,-327,325,-266))
allPaving=unary_union([apron,walk,pavedBase])
for obs in J["landscape"]:
    at=Point(obs["tree"])
    assert allPaving.distance(at)>.21 and front.distance(at)>.25,(obs,allPaving.distance(at),front.distance(at))
for obs in J["bins"]+J["flowers"]:
    at=Point(obs)
    assert allPaving.distance(at)>.09 and front.distance(at)>.2,(obs,allPaving.distance(at),front.distance(at))
signed_offset=lambda p:axis.distance(Point(p)) if p[0]>axis.interpolate(axis.project(Point(p))).x else -axis.distance(Point(p))
walk_pts=[p for v in corners.values() for tri in v.get("walk",[]) for p in tri]
min_walk_offset=min(map(signed_offset,walk_pts))
assert min_walk_offset>=side-.004,(min_walk_offset,side)
result={"areasM2":stats,"curbLengthM":fmt(edge.length),"pathsM":{k:fmt(l.length) for k,l in refs.items()},
 "existingSurfaceOverlapM2":fmt(walk.union(apron).intersection(base).area),"footprintOverlapM2":fmt(walk.union(apron).intersection(front).area),
 "maxConnectionGapM":fmt(max(walk.distance(line.buffer(.8,cap_style="flat")) for line in refs.values())), "nearestWalkToRoadAxisM":fmt(min_walk_offset),"maxLandingGapM":fmt(max(walk.distance(t) for t in landings.values())),"landingOverlapM2":fmt(walk.intersection(landing_footprints).area), "turfOverlapM2":fmt(turf.intersection(front.union(walk).union(base)).area),
 "cells":corners}
assert result["footprintOverlapM2"]==result["existingSurfaceOverlapM2"]==result["maxConnectionGapM"]==result["turfOverlapM2"]==result["maxLandingGapM"]==result["landingOverlapM2"]==0,{k:v for k,v in result.items() if k!="cells"}
p=argparse.ArgumentParser()
p.add_argument("--check",action="store_true")
f=H/"walk.generated.json"; raw=json.dumps(result,sort_keys=True,separators=(",",":"))+"\n"
if p.parse_args().check:assert f.read_text(encoding="utf-8")==raw
else:f.write_text(raw,encoding="utf-8")
print({k:v if k!="cells" else sorted(v) for k,v in result.items()})
