
"""Stitch the two different archive tiles without shifting their ENU points."""
from pathlib import Path
import math,json,runpy,argparse
from collections import defaultdict
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point,box
from shapely.ops import substring,unary_union
H=Path(__file__).resolve().parent
load=lambda p: json.loads(p.read_text(encoding="utf-8-sig"))
J=load(H.parent.parent/"15-21491-9903/suvorova-field-tail/surface.generated.json")
S=load(H/"source.json")
lib=runpy.run_path(str(H.parent.parent/"south-pedestrian-crossings/compile-aprons.py"))
assert S["tile"]=="15/21491/9904" and S["frame"]=="perm-kondratovo-enu-v1"
def ribbon(l,w):
    return unary_union(lib["ribbon"](list(l.coords),w))
def merge(t):
    return unary_union([Polygon(p) for p in t])
def old(k):
    return merge([p for v in J["cells"].values() for p in v.get(k,[])])
def bounded(k,prev):
    archive=LineString(S[k]["line"])
    clip=archive.intersection(LineString([(620,S["southN"]),(825,S["southN"])]))
    assert clip.geom_type=="Point"
    suffix=substring(archive,0,archive.project(clip))
    start=Point(prev[-1]); gap=start.distance(Point(archive.coords[0]))
    assert .03<gap<.05 # metre rounding in adjacent archive pages, never a new junction.
    return LineString([prev[-1],*suffix.coords]),suffix,gap
road,road_native,road_gap=bounded("road",J["roadAxis"])
walk,walk_native,walk_gap=bounded("walk",J["walkAxis"])
oldRoad,oldWalk=old("asphalt"),old("walk")
# Include just the final prior tangent so the lip of the four-centimetre archive
# join seals. Subtract the prior packed surfaces instead of drawing two layers.
road_all=LineString([J["roadAxis"][-2],*road.coords])
walk_all=LineString([J["walkAxis"][-2],*walk.coords])
road_skin=ribbon(road_all,7.56)
walk_skin=ribbon(walk_all,2.44)
asphalt=road_skin.intersection(ribbon(road,8.05).union(Point(road.coords[0]).buffer(4))).difference(oldRoad)
paving=walk_skin.intersection(ribbon(walk,2.8).union(Point(walk.coords[0]).buffer(1.35))).difference(asphalt.union(oldWalk).union(oldRoad))
assert asphalt.intersection(oldRoad).area<1e-8 and paving.intersection(asphalt.union(oldRoad).union(oldWalk)).area<1e-8
assert asphalt.distance(oldRoad)<1e-6 and paving.distance(oldWalk)<1e-6
assert road.difference(asphalt.union(oldRoad).buffer(.00001)).length<.001
assert walk.difference(paving.union(oldWalk).buffer(.00001)).length<.001

# Offset the archivable line itself, then tie the low curb into the final
# actual endpoint of 9903; the short ENU seams are not averaged or moved.
kerb0=J["curbs"]["x6-z-8"][-1][-1]
kerb_next=road_native.offset_curve(3.76)
kerb=LineString([kerb0,*kerb_next.coords])
assert Point(kerb0).distance(Point(kerb_next.coords[0]))<.15
def previous_paint_start(d):
    return LineString(J["roadAxis"][-2:]).offset_curve(d).coords[-1]
def paint_line(d,half):
    next=road_native.offset_curve(d)
    return LineString([previous_paint_start(d),*next.coords]).buffer(half,cap_style="flat",join_style="bevel")
paint=unary_union([paint_line(3.53,.056),road.buffer(.051,cap_style="flat"),paint_line(-3.53,.052)])
paint=paint.difference(old("paint")).intersection(asphalt.union(oldRoad).buffer(-.035))
west=road_native.offset_curve(-4.37)
east=walk_native.offset_curve(2.40)
shoulder=west.buffer(.60,cap_style="flat",join_style="bevel").difference(asphalt.union(oldRoad).union(old("shoulder")))
west_turf=road_native.offset_curve(-6.07).buffer(1.38,cap_style="flat",join_style="bevel")
turf=east.buffer(1.12,cap_style="flat",join_style="bevel").union(west_turf).difference(
    asphalt.union(oldRoad).union(paving).union(oldWalk).union(old("border")).union(shoulder)
)
assert turf.intersection(asphalt.union(oldRoad).union(paving).union(oldWalk)).area<1e-8
parts={"asphalt":asphalt,"walk":paving,"border":turf,"shoulder":shoulder,"paint":paint}
cells={}
def cellid(i,j):return f"x{i}-z{j}"
def tri(g):
    ps=[[[round(x,6),round(y,6)] for x,y in list(p.exterior.coords)[:3]] for p in constrained_delaunay_triangles(g).geoms if p.area>1e-8]
    assert abs(sum(Polygon(p).area for p in ps)-g.area)<.001
    return ps
for k,g in parts.items():
    xmin,zmin,xmax,zmax=g.bounds
    for i in range(math.floor(xmin/96),math.floor(xmax/96)+1):
        for j in range(math.floor(zmin/96),math.floor(zmax/96)+1):
            p=g.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
            if p.area>.0002:cells.setdefault(cellid(i,j),{})[k]=tri(p)
curbs={}
for id in cells:
    i,j=map(int,id[1:].split("-z"))
    q=kerb.intersection(box(i*96,j*96,(i+1)*96,(j+1)*96))
    for segment in getattr(q,"geoms",[q]):
        if segment.length<.05:continue
        for a,b in zip(segment.coords,list(segment.coords)[1:]):
            r=LineString([a,b])
            if r.length<.018:continue
            k=math.ceil(r.length/1.53)
            for x in range(k):
                curbs.setdefault(id,[]).append([[round(p.x,6),round(p.y,6)] for p in (r.interpolate(x/k,normalized=True),r.interpolate((x+1)/k,normalized=True))])
crowns=defaultdict(list)
low=road_native.offset_curve(-6.10)
for axis,spacing,tall in [(east,4.35,True),(low,7.80,False)]:
    for i in range(math.floor(axis.length/spacing)):
        at=axis.interpolate(3.2+i*spacing+.78*math.sin(1.83*i))
        if turf.distance(at)>.07 or at.distance(paving)<.98 or at.distance(asphalt)<1.40:continue
        greens=(1.03+.23*math.sin(1.71*i)+.11*(i%3),2.69+.67*math.sin(2.39*i)+(.38 if i%7==2 else 0)) if tall else (
            .76+.16*math.sin(2.31*i),.71+.20*math.sin(1.71*i))
        ix,iz=math.floor(at.x/96),math.floor(at.y/96)
        if cellid(ix,iz) in cells:
            crowns[cellid(ix,iz)].append([round(at.x,6),round(at.y,6),round(greens[0],2),round(greens[1],2),100+i+(0 if tall else 70)])
assert sum(map(len,crowns.values()))>=72
coords=lambda l:[[round(x,6),round(z,6)] for x,z in l.coords]
R={"areasM2":{k:round(p.area,6) for k,p in parts.items()},"cells":cells,"curbs":curbs,"crowns":dict(crowns),
 "roadAxis":coords(road),"walkAxis":coords(walk),"roadM":round(road.length,6),"walkM":round(walk.length,6),
 "sourceRoadGapM":round(road_gap,6),"sourceWalkGapM":round(walk_gap,6),
 "kerbStart":kerb0,"oldRoadGapM":round(asphalt.distance(oldRoad),6),"oldWalkGapM":round(paving.distance(oldWalk),6)}
p=argparse.ArgumentParser()
p.add_argument("--check",action="store_true")
f=H/"surface.generated.json"; raw=json.dumps(R,sort_keys=True,separators=(",",":"))+"\n"
if p.parse_args().check:assert f.read_text(encoding="utf-8")==raw
else:f.write_text(raw,encoding="utf-8")
print({k:v if k not in ("curbs","cells","crowns") else sorted(v) for k,v in R.items()})
