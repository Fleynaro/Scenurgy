
"""Catch the visible 16164373 throat without tracing a private or unseen lane."""
from pathlib import Path
import math,json,runpy,argparse
from collections import defaultdict
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point,box
from shapely.ops import substring,unary_union
H=Path(__file__).resolve().parent
load=lambda p: json.loads(p.read_text(encoding="utf-8-sig"))
J=load(H.parent/"suvorova-south-seam/surface.generated.json")
A=load(H.parent/"suvorova-south-seam/source.json")
S=load(H/"source.json")
lib=runpy.run_path(str(H.parent.parent/"south-pedestrian-crossings/compile-aprons.py"))
def ribbon(l,w):return unary_union(lib["ribbon"](list(l.coords),w))
def merge(t):return unary_union([Polygon(p) for p in t])
def old(k):return merge([p for v in J["cells"].values() for p in v.get(k,[])])
def bounded(k,prev):
    archive=LineString(A[k]["line"])
    end=archive.intersection(LineString([(740,S["southN"]),(890,S["southN"])]))
    assert end.geom_type=="Point"
    suffix=substring(archive,archive.project(Point(prev[-1])),archive.project(end))
    assert Point(suffix.coords[0]).distance(Point(prev[-1]))<.00001
    return LineString([prev[-1],*list(suffix.coords)[1:]])
road=bounded("road",J["roadAxis"]);walk=bounded("walk",J["walkAxis"])
oldRoad,oldWalk=old("asphalt"),old("walk")
plus=lambda prefix,l:LineString([prefix[-2],*l.coords])
paved=ribbon(plus(J["roadAxis"],road),7.56)
asphalt=paved.intersection(ribbon(road,8.0).union(Point(road.coords[0]).buffer(4))).difference(oldRoad)
oldCurb=J["curbs"]["x7-z-10"][-1][-1]
walkSkin=ribbon(plus(J["walkAxis"],walk),2.44).intersection(ribbon(walk,2.8).union(Point(walk.coords[0]).buffer(1.35))).difference(asphalt.union(oldWalk).union(oldRoad))
branch=LineString(S["mouth"]["line"])
assert branch.coords[0] in road.coords
mouth=substring(branch,0,S["witnessedMouthLimitM"])
branchSkin=ribbon(mouth,4.78)
crossWalk=walkSkin.intersection(branchSkin)
sideMouth=branchSkin.difference(asphalt.union(oldRoad).union(crossWalk))
paving=walkSkin.difference(crossWalk)
assert sideMouth.union(crossWalk).distance(asphalt)<1e-6 and 2.<crossWalk.area<23.
assert paving.intersection(sideMouth.union(asphalt).union(oldRoad)).area<1e-8
assert mouth.difference(asphalt.union(sideMouth).union(crossWalk).buffer(.00001)).length<.001
assert road.difference(asphalt.union(oldRoad).buffer(.00001)).length<.001
assert walk.difference(paving.union(crossWalk).union(oldWalk).buffer(.00001)).length<.001
assert asphalt.distance(oldRoad)<1e-6 and paving.distance(oldWalk)<1e-6

def prev_offset(d):return LineString(J["roadAxis"][-2:]).offset_curve(d).coords[-1]
def offset(d):return LineString([prev_offset(d),*road.offset_curve(d).coords])
kerb=LineString([oldCurb,*road.offset_curve(3.76).coords])
assert Point(oldCurb).distance(Point(road.offset_curve(3.76).coords[0]))<.15
neck=branchSkin.buffer(.17)
trimmed=kerb.difference(neck)
assert 2.7<kerb.length-trimmed.length<9.5
# Outside lines are narrow white. Dashes appear through the observed turning
# interval only; the low curb is trimmed at the actual crossing mask.
center=road.project(Point(branch.coords[0]))
C=substring(road,max(center-12.,0),min(center+12.,road.length))
# The full-length centreline remains solid outside the immediately observed approach.
def broken(l,half):
    return unary_union([substring(l,t,min(t+2.35,l.length)).buffer(half,cap_style="flat") for t in (0.,4.7,9.4,14.1,18.8,23.5) if t<l.length-.18])
whole=road.buffer(.052,cap_style="flat")
solids=whole.difference(C.buffer(.21,cap_style="flat"))
edge=offset(3.53).buffer(.056,cap_style="flat").difference(neck.buffer(.97))
paint=unary_union([solids,broken(C,.052),edge,offset(-3.53).buffer(.052,cap_style="flat")]).difference(old("paint")).intersection(asphalt.union(oldRoad).buffer(-.035))
shoulder=road.offset_curve(-4.33).buffer(.56,cap_style="flat").difference(asphalt.union(oldRoad).union(old("shoulder")))
east=walk.offset_curve(2.40);west=road.offset_curve(-6.07)
turf=east.buffer(1.12,cap_style="flat",join_style="bevel").union(west.buffer(1.38,cap_style="flat",join_style="bevel")).difference(
   unary_union([asphalt,oldRoad,paving,crossWalk,sideMouth,oldWalk,old("border"),shoulder])
)
parts={"asphalt":asphalt,"walk":paving,"border":turf,"shoulder":shoulder,"paint":paint}
access={"mouth":sideMouth,"crossing":crossWalk}
def tri(g):
    ps=[[[round(x,6),round(y,6)] for x,y in list(p.exterior.coords)[:3]] for p in constrained_delaunay_triangles(g).geoms if p.area>1e-8]
    assert abs(sum(Polygon(p).area for p in ps)-g.area)<.001
    return ps
def id(i,j):return f"x{i}-z{j}"
def pack(src):
    C={}
    for k,g in src.items():
        xmin,zmin,xmax,zmax=g.bounds
        for i in range(math.floor(xmin/96),math.floor(xmax/96)+1):
            for j in range(math.floor(zmin/96),math.floor(zmax/96)+1):
                p=g.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
                if p.area>.0002:C.setdefault(id(i,j),{})[k]=tri(p)
    return C
cells=pack(parts);curbs=defaultdict(list);crowns=defaultdict(list)
for key in cells:
    i,j=map(int,key[1:].split("-z"))
    q=trimmed.intersection(box(i*96,j*96,(i+1)*96,(j+1)*96))
    for segment in getattr(q,"geoms",[q]):
        if segment.length<.05:continue
        for a,b in zip(segment.coords,list(segment.coords)[1:]):
            r=LineString([a,b])
            if r.length<.018:continue
            k=math.ceil(r.length/1.53)
            for x in range(k):
                curbs[key].append([[round(p.x,6),round(p.y,6)] for p in (r.interpolate(x/k,normalized=True),r.interpolate((x+1)/k,normalized=True))])
for axis,spacing,tall in [(east,4.85,True),(west,8.1,False)]:
    for i in range(math.floor(axis.length/spacing)):
        at=axis.interpolate(3.1+i*spacing+.62*math.sin(1.93*i))
        if turf.distance(at)>.06 or at.distance(paving)<.98 or at.distance(asphalt)<1.50 or sideMouth.distance(at)<1.8:continue
        greens=(1.03+.23*math.sin(1.71*i)+.11*(i%3),2.62+.58*math.sin(2.39*i)+(.38 if i%7==2 else 0)) if tall else (.74+.16*math.sin(2.31*i),.71+.20*math.sin(1.71*i))
        k=id(math.floor(at.x/96),math.floor(at.y/96))
        if k in cells:crowns[k].append([round(at.x,6),round(at.y,6),round(greens[0],2),round(greens[1],2),300+i+(0 if tall else 70)])
assert sum(map(len,crowns.values()))>=57
coords=lambda l:[[round(x,6),round(z,6)] for x,z in l.coords]
R={"areasM2":{k:round(p.area,6) for k,p in {**parts,**access}.items()},
   "cells":cells,"curbs":dict(curbs),"crowns":dict(crowns),"access":pack(access),
   "roadAxis":coords(road),"walkAxis":coords(walk),"mouthAxis":coords(mouth),
   "roadM":round(road.length,6),"walkM":round(walk.length,6),"mouthM":round(mouth.length,6),"curbCutM":round(kerb.length-trimmed.length,6),
   "kerbStart":oldCurb,"oldRoadGapM":round(asphalt.distance(oldRoad),6),"oldWalkGapM":round(paving.distance(oldWalk),6)}
p=argparse.ArgumentParser();p.add_argument("--check",action="store_true")
f=H/"surface.generated.json"; raw=json.dumps(R,sort_keys=True,separators=(",",":"))+"\n"
if p.parse_args().check:assert f.read_text(encoding="utf-8")==raw
else:f.write_text(raw,encoding="utf-8")
print({k:v if k not in ("curbs","cells","crowns","access") else sorted(v) for k,v in R.items()})
