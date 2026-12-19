
"""Continue native Suvorova axes and place two observed open boarding bays."""
from pathlib import Path
import math,json,runpy,argparse
from collections import defaultdict
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point,box
from shapely.ops import substring,unary_union
H=Path(__file__).resolve().parent
load=lambda p: json.loads(p.read_text(encoding="utf-8-sig"))
J=load(H.parent/"suvorova-south-access/surface.generated.json")
A=load(H.parent/"suvorova-south-seam/source.json")
S=load(H/"source.json")
lib=runpy.run_path(str(H.parent.parent/"south-pedestrian-crossings/compile-aprons.py"))
def ribbon(l,w):return unary_union(lib["ribbon"](list(l.coords),w))
def merge(t):return unary_union([Polygon(p) for p in t])
def old(k):return merge([p for v in J["cells"].values() for p in v.get(k,[])])
def bounded(k,prev):
    archive=LineString(A[k]["line"])
    suffix=substring(archive,archive.project(Point(prev[-1])),archive.length)
    assert Point(suffix.coords[0]).distance(Point(prev[-1]))<.00001
    return LineString([prev[-1],*list(suffix.coords)[1:]])
road=bounded("road",J["roadAxis"]);walk=bounded("walk",J["walkAxis"])
oldRoad,oldWalk=old("asphalt"),old("walk")
plus=lambda prefix,l:LineString([prefix[-2],*l.coords])
paved=ribbon(plus(J["roadAxis"],road),7.56)
asphalt=paved.intersection(ribbon(road,8.0).union(Point(road.coords[0]).buffer(4))).difference(oldRoad)
oldCurb=J["curbs"]["x8-z-12"][-1][-1]
walkSkin=ribbon(plus(J["walkAxis"],walk),2.44).intersection(ribbon(walk,2.8).union(Point(walk.coords[0]).buffer(1.35))).difference(asphalt.union(oldWalk).union(oldRoad))
def clamped(v):return max(.005,min(road.length-.005,v))
def at(s,off):
    s=clamped(s)
    a=road.interpolate(clamped(s-.25));b=road.interpolate(clamped(s+.25));m=road.interpolate(s)
    dx,dn=b.x-a.x,b.y-a.y
    if math.hypot(dx,dn)<.001:
        a=road.interpolate(clamped(s-.8));b=road.interpolate(clamped(s+.8));dx,dn=b.x-a.x,b.y-a.y
    h=math.hypot(dx,dn);return (m.x-off*dn/h,m.y+off*dx/h)
def profile(s0,side,levels,offsets):return [at(s0+t,side*w) for t,w in zip(levels,offsets)]
stops={}
bays=[];plats=[];fronts=[];mark_intervals={}
for pin in S["stops"]:
    q=Point(pin["flag"]);side=pin["side"];s=road.project(q)
    assert q.distance(road)>7.
    # Soft tapered roadside boarding pocket; both photographed stop signs lie
    # behind the waiting area. Width and ends are photo-fit, not map primitives.
    levels=[-20,-13,-5,9,16,24] if side<0 else [-21,-13,-5,7,13,16]
    width=[3.78,5.6,6.51,6.52,5.74,3.83] if side<0 else [3.78,5.55,6.84,6.72,5.85,4.4]
    back=[5.0,7.53,9.37,9.75,7.75,5.63] if side<0 else [5.69,9.78,9.94,9.60,7.8,6.4]
    mark_intervals[side]=(s+levels[0]+1.0,s+levels[-1]-1.0)
    rim=profile(s,side,levels,width)
    edge=profile(s,side,levels,[3.75]*len(levels))
    far=profile(s,side,levels,back)
    bay=Polygon(edge+list(reversed(rim))).buffer(0).difference(unary_union([asphalt,oldRoad,walkSkin,oldWalk]))
    platform=Polygon(rim+list(reversed(far))).buffer(0).difference(unary_union([asphalt,bay,oldRoad,walkSkin,oldWalk]))
    assert bay.area>45 and platform.area>30
    assert platform.union(walkSkin).buffer(.17).covers(q)
    benches=pin.get("bench")
    if benches is None:benches=at(s+pin["benchStation"],side*8.74)
    else:
        # The bench stands beyond the clear route, not in the pedestrian axis.
        benches=at(road.project(Point(benches)),side*9.47)
    assert platform.union(walkSkin).buffer(.19).covers(Point(benches))
    benches=[round(x,6) for x in benches]
    stops[pin["id"]]={"flag":pin["flag"],"yaw":pin["flagYaw"],"bench":benches,"bin":pin.get("bin"),"stationM":round(s,6)}
    bays.append(bay);plats.append(platform)
    fronts.append((pin["id"],side,LineString(rim)))
bay=unary_union(bays);platform=unary_union(plats)
assert road.difference(asphalt.union(oldRoad).buffer(.00001)).length<.001
assert walk.difference(walkSkin.union(oldWalk).buffer(.00001)).length<.001
assert asphalt.distance(oldRoad)<1e-6 and walkSkin.distance(oldWalk)<1e-6
assert bay.intersection(asphalt.union(walkSkin).union(oldRoad).union(oldWalk)).area<1e-7
assert platform.intersection(asphalt.union(walkSkin).union(oldRoad).union(oldWalk).union(bay)).area<1e-7
def line_offset(d):return LineString([LineString(J["roadAxis"][-2:]).offset_curve(d).coords[-1],*road.offset_curve(d).coords])
eastCurb=LineString([oldCurb,*road.offset_curve(3.76).coords])
# Draw the platform edge itself through the bay, not two barriers in the arrival lane.
platform_clear=bay.union(platform).buffer(.16)
eastCurb=eastCurb.difference(platform_clear)
center=line_offset(0).buffer(.051,cap_style="flat")
edge=[]
for sign in [-1,1]:
    line=line_offset(sign*3.53)
    a,b=(line.project(Point(at(v,sign*3.53))) for v in mark_intervals[sign])
    # The edge separates the arrival pocket with dashed paint, not a solid
    # barrier running through the place where a bus enters.
    for q,r in [(0,a),(b,line.length)]:
        if r-q>.15:edge.append(substring(line,q,r).buffer(.055,cap_style="flat"))
    for j in range(math.ceil((b-a)/4.85)):
        p=a+j*4.85+.9
        if p+.15<b:edge.append(substring(line,p,min(p+2.60,b)).buffer(.053,cap_style="flat"))
paint=unary_union([center,*edge]).difference(old("paint")).intersection(asphalt.union(oldRoad).buffer(-.035))
shoulder=road.offset_curve(-4.33).buffer(.53,cap_style="flat").difference(unary_union([asphalt,bay,platform,oldRoad,old("shoulder")]))
east=walk.offset_curve(2.40);west=road.offset_curve(-6.07)
turf=east.buffer(1.09,cap_style="flat",join_style="bevel").union(west.buffer(1.35,cap_style="flat",join_style="bevel")).difference(
   unary_union([asphalt,bay,platform,oldRoad,walkSkin,oldWalk,old("border"),shoulder])
)
parts={"asphalt":asphalt,"walk":walkSkin,"border":turf,"shoulder":shoulder,"paint":paint}
access={"bay":bay,"platform":platform}
def tri(g):
    ps=[[[round(x,6),round(y,6)] for x,y in list(p.exterior.coords)[:3]] for p in constrained_delaunay_triangles(g).geoms if p.area>1e-8]
    assert abs(sum(Polygon(p).area for p in ps)-g.area)<.001
    return ps
def id(i,j):return f"x{i}-z{j}"
def key(p):return id(math.floor(p[0]/96),math.floor(p[1]/96))
def pack(src):
    C={}
    for k,g in src.items():
        xmin,zmin,xmax,zmax=g.bounds
        for i in range(math.floor(xmin/96),math.floor(xmax/96)+1):
            for j in range(math.floor(zmin/96),math.floor(zmax/96)+1):
                p=g.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
                if p.area>.0002:C.setdefault(id(i,j),{})[k]=tri(p)
    return C
cells=pack(parts);extras=pack(access);curbs=defaultdict(list);lips=defaultdict(list);crowns=defaultdict(list)
coords=lambda l:[[round(x,6),round(z,6)] for x,z in l.coords]
for token in set(cells)|set(extras):
    i,j=map(int,token[1:].split("-z"));mask=box(96*i,96*j,96*(i+1),96*(j+1))
    for label,sign,line,target in [("eastFootway",1,eastCurb,curbs),*[(*f,lips) for f in fronts]]:
        q=line.intersection(mask)
        for seg in getattr(q,"geoms",[q]):
            if seg.length<.05:continue
            for a,b in zip(seg.coords,list(seg.coords)[1:]):
                r=LineString([a,b])
                if r.length<.018:continue
                k=math.ceil(r.length/1.53)
                for x in range(k):
                    zz=[[round(p.x,6),round(p.y,6)] for p in (r.interpolate(x/k,normalized=True),r.interpolate((x+1)/k,normalized=True))]
                    target[token].append(zz if target is curbs else [label,sign,*zz])
for axis,spacing,tall in [(east,5.15,True),(west,8.4,False)]:
    for i in range(math.floor(axis.length/spacing)):
        at=axis.interpolate(3.1+i*spacing+.62*math.sin(1.93*i))
        if turf.distance(at)>.056 or at.distance(walkSkin)<.98 or at.distance(platform.union(bay))<1.6:continue
        greens=(1.03+.23*math.sin(1.71*i),2.65+.54*math.sin(2.39*i)) if tall else (.74+.16*math.sin(2.31*i),.71+.20*math.sin(1.71*i))
        k=key([at.x,at.y])
        if k in cells:crowns[k].append([round(at.x,6),round(at.y,6),round(greens[0],2),round(greens[1],2),500+i+(0 if tall else 70)])
R={"areasM2":{k:round(p.area,6) for k,p in {**parts,**access}.items()},
   "cells":cells,"curbs":dict(curbs),"crowns":dict(crowns),"platforms":extras,"lips":dict(lips),"stops":stops,
   "roadAxis":coords(road),"walkAxis":coords(walk),"roadM":round(road.length,6),"walkM":round(walk.length,6),
   "kerbStart":oldCurb,"oldRoadGapM":round(asphalt.distance(oldRoad),6),"oldWalkGapM":round(walkSkin.distance(oldWalk),6)}
p=argparse.ArgumentParser();p.add_argument("--check",action="store_true")
f=H/"surface.generated.json"; raw=json.dumps(R,sort_keys=True,separators=(",",":"))+"\n"
if p.parse_args().check:assert f.read_text(encoding="utf-8")==raw
else:f.write_text(raw,encoding="utf-8")
print({k:v if k not in ("curbs","cells","crowns","lips","platforms") else sorted(v) for k,v in R.items()})
