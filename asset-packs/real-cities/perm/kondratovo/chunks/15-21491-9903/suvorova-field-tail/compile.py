
"""Stitch the surveyed Suvorova axes to the south edge of archive tile 9903."""
from pathlib import Path
import argparse,json,math,runpy
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point,box
from shapely.ops import substring,unary_union
H=Path(__file__).resolve().parent
read=lambda p: json.loads(p.read_text(encoding="utf-8-sig"))
old=read(H.parent/"suvorova-south-public-sidewalk/surface.generated.json")
S=read(H.parent/"suvorova-south-public-sidewalk/source.json")
J=read(H.parent/"suvorova-field-junction/layout.json")
lib=runpy.run_path(str(H.parent.parent/"south-pedestrian-crossings"/"compile-aprons.py"))
def line(id):
    return LineString(S["archive"][id][0]["lines"][0])
road,path=line("13565979"),line("18357094")
axis=substring(road,road.project(Point(J["main"][-1])),road.length)
walk=substring(path,path.project(Point(S["to"])),path.length)
assert Point(axis.coords[0]).distance(Point(J["main"][-1]))<.00002
assert Point(walk.coords[0]).distance(Point(S["to"]))<.00002
assert axis.coords[-1]==road.coords[-1] and walk.coords[-1]==path.coords[-1]
def ribbon(l,w):
    return unary_union(lib["ribbon"](list(l.coords),w))
def merge(t):
    return unary_union([Polygon(p) for p in t])
def prior_layer(k):
    return merge([p for v in old["cells"].values() for p in v.get(k,[])])
oldRoad=merge([t for ts in old["newFieldAsphalt"].values() for t in ts])
oldWalk=prior_layer("walk")
# Rebuild only the outside wedge of the join, never overlap the released road.
before=substring(road,road.project(Point(J["main"][0])),road.length)
asphalt=ribbon(before,S["roadWidthM"]).intersection(
    ribbon(axis,S["roadWidthM"]+1).union(Point(axis.coords[0]).buffer(4))
).difference(oldRoad)
paving=ribbon(walk,S["widthM"]).difference(asphalt.union(oldWalk).union(oldRoad))
assert asphalt.intersection(oldRoad).area<1e-8 and paving.intersection(asphalt.union(oldRoad).union(oldWalk)).area<1e-8
assert asphalt.distance(oldRoad)<1e-6 and paving.distance(oldWalk)<1e-5
assert axis.difference(asphalt.union(oldRoad).buffer(.00001)).length<.001
assert walk.difference(paving.union(oldWalk).buffer(.00001)).length<.001
assert 189<axis.length<202 and 195<walk.length<205

# The old curb ended slightly before the old road cap. Carry its exact old
# parallel axis south. Both line weights are photo fit, not a lane survey.
previous=LineString(old["curbs"]["x5-z-6"][-1])
tail=Point(previous.coords[-1])
edge=road.offset_curve(3.76)
start=edge.project(tail)
kerb=substring(edge,start,edge.length)
assert tail.distance(Point(kerb.coords[0]))<.0001
sidePaint=substring(road.offset_curve(3.53),road.offset_curve(3.53).project(tail),road.offset_curve(3.53).length)
centerPaint=axis.buffer(.052,cap_style="flat")
edgePaint=sidePaint.buffer(.057,cap_style="flat").difference(prior_layer("paint"))
paint=centerPaint.union(edgePaint).intersection(asphalt.union(oldRoad).buffer(-.035))
# A strip of worn ground is visible on the opposite side, but remains outside
# the road and is not a second or extended walking/cycling route.
west=axis.offset_curve(-4.33).buffer(.55,cap_style="flat").difference(asphalt.union(oldRoad).union(prior_layer("shoulder")))
outside=walk.offset_curve(2.37)
turf=outside.buffer(1.11,cap_style="flat",join_style="bevel").difference(asphalt.union(oldRoad).union(paving).union(oldWalk).union(prior_layer("border")))
def tri(g):
    ps=[[[round(x,6),round(y,6)] for x,y in list(p.exterior.coords)[:3]] for p in constrained_delaunay_triangles(g).geoms if p.area>1e-8]
    assert abs(sum(Polygon(p).area for p in ps)-g.area)<.001
    return ps
parts={"asphalt":asphalt,"walk":paving,"border":turf,"shoulder":west,"paint":paint}
cells={}
for k,g in parts.items():
    xmin,zmin,xmax,zmax=g.bounds
    for i in range(math.floor(xmin/96),math.floor(xmax/96)+1):
        for j in range(math.floor(zmin/96),math.floor(zmax/96)+1):
            p=g.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
            if p.area>.0002:cells.setdefault(f"x{i}-z{j}",{})[k]=tri(p)
curbs={}
for id in cells:
    i,j=map(int,id[1:].split("-z"))
    q=kerb.intersection(box(i*96,j*96,(i+1)*96,(j+1)*96))
    for segment in getattr(q,"geoms",[q]):
        if segment.length<.05:continue
        for a,b in zip(segment.coords,list(segment.coords)[1:]):
            r=LineString([a,b])
            if r.length<.02:continue
            k=math.ceil(r.length/1.53)
            for x in range(k):
                curbs.setdefault(id,[]).append([[round(p.x,6),round(p.y,6)] for p in (r.interpolate(x/k,normalized=True),r.interpolate((x+1)/k,normalized=True))])
crowns={}
for i in range(math.floor(outside.length/5.05)):
    dist=4.2+i*5.05+.6*math.sin(1.83*i)
    if dist>outside.length-1.6:break
    at=outside.interpolate(dist)
    if at.distance(paving)<.97 or at.distance(oldWalk)<.97:continue
    ix,iz=math.floor(at.x/96),math.floor(at.y/96)
    crowns.setdefault(f"x{ix}-z{iz}",[]).append([round(at.x,6),round(at.y,6),round(1.10+.23*math.sin(i*1.71)+.11*(i%3),2),round(2.62+.54*math.sin(i*2.39)+(.34 if i%6==2 else 0),2),i])
assert sum(map(len,crowns.values()))>=35
coords=lambda l:[[round(x,6),round(z,6)] for x,z in l.coords]
R={"areasM2":{k:round(p.area,6) for k,p in parts.items()},"cells":cells,"curbs":curbs,"crowns":crowns,
   "roadAxis":coords(axis),"walkAxis":coords(walk),"roadM":round(axis.length,6),"walkM":round(walk.length,6),
   "kerbStart":coords(kerb)[0],"oldRoadGapM":round(asphalt.distance(oldRoad),6),"oldWalkGapM":round(paving.distance(oldWalk),6),
   "oldKerbGapM":round(tail.distance(Point(kerb.coords[0])),6)}
p=argparse.ArgumentParser()
p.add_argument("--check",action="store_true")
f=H/"surface.generated.json"; raw=json.dumps(R,sort_keys=True,separators=(",",":"))+"\n"
if p.parse_args().check:assert f.read_text(encoding="utf-8")==raw
else:f.write_text(raw,encoding="utf-8")
print({k:v if k not in ("curbs","cells","crowns") else sorted(v) for k,v in R.items()})
