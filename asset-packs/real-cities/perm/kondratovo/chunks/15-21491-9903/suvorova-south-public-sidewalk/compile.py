"""The observed Suvorova east sidewalk past the northern crossing, source ENU metres."""
from pathlib import Path
import math,json,runpy,argparse
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point,box
from shapely.ops import unary_union,substring
H=Path(__file__).resolve().parent
T=H.parent
read=lambda p: json.loads(p.read_text(encoding="utf-8-sig"))
S=read(H/"source.json"); A=S["archive"]
lib=runpy.run_path(str(T.parent/"south-pedestrian-crossings"/"compile-aprons.py"))
front=read(T/"suvorova-retail-crossing/surface.generated.json")
field=read(T/"suvorova-field-junction/layout.json")
def from_layout(xs):
    return [Polygon([[v/1000 for v in q] for q in t]) for t in xs]
def polyfront(kind):
    return unary_union([Polygon(t) for v in front["cells"].values() for t in v.get(kind,[])])
def old_field(id):
    p=front["asphaltProfiles"]["field"].get(id)
    return unary_union([Polygon(t) for t in p] if p is not None else from_layout(field["groups"][id].get("asphalt",[])))
old={c:old_field(c) for c in field["groups"]}
old_asphalt=unary_union(list(old.values()))
gravel=unary_union([p for v in field["groups"].values() for p in from_layout(v.get("gravel",[]))])
not_asphalt=unary_union([p for v in field["groups"].values() for p in from_layout(v.get("shoulder",[])+v.get("trail",[]))])
prior_walk=polyfront("walk").union(polyfront("lip"))
main=LineString(A[S["road"]][0]["lines"][0])
branch=LineString(A[S["branch"]][0]["lines"][0])
path=LineString(A[S["path"]][0]["lines"][0])
p0=path.project(Point(S["from"]));p1=path.project(Point(S["to"]))
axis=substring(path,p0,p1)
assert Point(axis.coords[0]).distance(Point(S["from"]))<.00002
assert Point(axis.coords[-1]).distance(Point(S["to"]))<.00002
assert Point(axis.coords[0]).distance(prior_walk)<.00001
def atN(n):
    q=main.intersection(LineString([(480,n),(566,n)]))
    assert q.geom_type=="Point"
    return q
cut=substring(main,main.project(atN(S["roadCutStartsAtN"])),main.project(atN(S["hardLimitSouth"]-2.0)))
scope=unary_union(lib["ribbon"](list(cut.coords),19.0))
target=unary_union(lib["ribbon"](list(cut.coords),S["roadWidthM"]))
# Do not recreate or sever the genuine west gravel fork at the original east
# head even when the main road had been painted several metres too far east.
assert old_asphalt.distance(gravel)<.001
fork=branch.buffer(3.13,cap_style="square",join_style="mitre").intersection(box(532,-513,550,-502))
fork_protected=old_asphalt.intersection(fork)
def corrected(g):
    return g.difference(scope).union(g.intersection(target.union(fork_protected)))
after={c:corrected(g) for c,g in old.items()}
road=unary_union(list(after.values()))
assert all(after[c].difference(old[c]).area<1e-6 for c in old)
assert gravel.distance(road)<.001
paving=unary_union(lib["ribbon"](list(axis.coords),S["widthM"])).difference(road.union(prior_walk).union(gravel))
assert paving.area>220 and paving.distance(prior_walk)<1e-5
assert paving.intersection(road.union(gravel).union(prior_walk)).area<1e-6
# A low dirt strip is present between the curb and native wild shrubs. Put
# new crowns on the outer side of the footway, not in the asphalt.
verge_offset=axis.offset_curve(2.28)
border=verge_offset.buffer(1.075,cap_style="flat",join_style="bevel").difference(unary_union([road,paving,not_asphalt,prior_walk,gravel]))
shoulder=old_asphalt.difference(road).difference(unary_union([prior_walk,paving,border,gravel,not_asphalt]))
trim=substring(main,main.project(atN(S["from"][1]+.005)),main.project(atN(S["to"][1])))
curb=trim.offset_curve(3.76)
paint_axis=trim.offset_curve(3.53)
paint=paint_axis.buffer(.057,cap_style="flat",join_style="bevel").intersection(road.buffer(-.040))
assert paint.area>8.0 and curb.length>125
positions=[]
for i in range(math.floor(verge_offset.length/S["canopySpacingM"])):
    l=3.0+i*S["canopySpacingM"]+.41*math.sin(1.7*i)
    if l>=verge_offset.length-2.:break
    at=verge_offset.interpolate(l)
    if at.distance(paving)<.53 or at.distance(road)<1.45 or at.distance(gravel)<1.3:continue
    positions.append([round(at.x,6),round(at.y,6),round(1.10+.43*math.sin(i*1.71)+.14*(i%3),2),round(3.25+.71*math.sin(i*2.39)+(.52 if i%6==2 else .0),2)])
assert len(positions)>=20
def tri(g):
    ps=[[[round(x,6),round(y,6)] for x,y in list(p.exterior.coords)[:3]] for p in constrained_delaunay_triangles(g).geoms if p.area>1e-8]
    assert abs(sum(Polygon(p).area for p in ps)-g.area)<.001
    return ps
parts={"walk":paving,"border":border,"shoulder":shoulder,"paint":paint}
candidates=[(5,-5),(5,-6)]
cells={}
for k,g in parts.items():
    for i,j in candidates:
        p=g.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
        if p.area>.0002:cells.setdefault(f"x{i}-z{j}",{})[k]=tri(p)
curbs={}
for a,b in zip(curb.coords,list(curb.coords)[1:]):
    r=LineString([a,b])
    for i,j in candidates:
        p=r.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
        if p.length<.05:continue
        N=math.ceil(p.length/1.53)
        for k in range(N):
            pp=[p.interpolate(n/N,normalized=True) for n in (k,k+1)]
            curbs.setdefault(f"x{i}-z{j}",[]).append([[round(q.x,6),round(q.y,6)] for q in pp])
replacement={c:tri(p) for c,p in after.items() if old[c].area-p.area>.001}
R={"areasM2":{k:round(p.area,6) for k,p in parts.items()},"cells":cells,"curbs":curbs,"newFieldAsphalt":replacement,"crownCentres":positions,"walkAxisM":round(axis.length,6),"curbLengthM":round(sum(LineString(p).length for L in curbs.values() for p in L),6),"oldNorthWalkGapM":round(paving.distance(prior_walk),6),"gravelForkGapM":round(gravel.distance(road),6)}
R["axisUncoveredM"]=round(axis.difference(paving.union(prior_walk).buffer(.00001)).length,6)
assert R["oldNorthWalkGapM"]==0 and R["gravelForkGapM"]==0 and R["axisUncoveredM"]==0
p=argparse.ArgumentParser()
p.add_argument("--check",action="store_true")
f=H/"surface.generated.json"; raw=json.dumps(R,sort_keys=True,separators=(",",":"))+"\n"
if p.parse_args().check:assert f.read_text(encoding="utf-8")==raw
else:f.write_text(raw,encoding="utf-8")
print({k:v if k not in ("curbs","cells","newFieldAsphalt","crownCentres") else (len(v) if k=="crownCentres" else sorted(v)) for k,v in R.items()})
