"""Observed public crossing and eastern walk: exact archived axis, local dated surface fit."""
from pathlib import Path
import math,json,runpy,argparse
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point,box
from shapely.ops import unary_union,nearest_points,substring
H=Path(__file__).resolve().parent
T=H.parent
read=lambda p: json.loads(p.read_text(encoding="utf-8-sig"))
S=read(H/"source.json"); A=S["archive"]
area=read(T/"archive-inventory.json")["streets"]
lib=runpy.run_path(str(T.parent/"south-pedestrian-crossings"/"compile-aprons.py"))
def poly_groups(data,choice):
    return [Polygon([[v/1000 for v in q] for q in t]) for _,g in data["groups"].items() for name,rows in g.items() if name in choice for t in rows]
def full_detail(name,k):
    obj=read(T/name/"surface.generated.json")
    return [Polygon(t) for v in obj[k].values() for rows in (v.values() if k=="cells" else [v]) for t in rows]
window=box(474,-400,502,-345)
base_arc=lib["archive_cover"]([f for f in area if f["kind"] in ("road","walk","parking")],window)
suv1=read(T/"suvorova-frontage/layout.json")
suv2=read(T/"suvorova-field-junction/layout.json")
road_old=unary_union(poly_groups(suv1,{"asphalt"})+poly_groups(suv2,{"asphalt"}))
axis_road=LineString(A[S["road"]][0]["lines"][0])
limits=[[-337.5,11.482],[-346.9,7.56],[-392.0,7.56],[-401.1,7.56],[-415.2,11.482]]
def atN(n):
    p=axis_road.intersection(LineString([(438,n),(570,n)]))
    assert p.geom_type=="Point"
    return p.coords[0]
q=[atN(n) for n,_ in limits]
L=[math.dist(a,b) for a,b in zip(q,q[1:])]
def corridor(widths):
    e=[]; w=[]
    for i,((x,z),W) in enumerate(zip(q,widths)):
        a,b=q[max(0,i-1)],q[min(len(q)-1,i+1)]
        h=math.hypot(b[0]-a[0],b[1]-a[1])
        u=((b[0]-a[0])/h,(b[1]-a[1])/h)
        e.append((x-u[1]*W/2,z+u[0]*W/2))
        w.append((x+u[1]*W/2,z-u[0]*W/2))
    return Polygon(e+w[::-1])
target=corridor([w for _,w in limits])
scope=corridor([19.0 for _ in q])
# Keep the old 11852634 western connector within the observed junction.
corner=LineString(A["11852634"][0]["lines"][0][-3:]).buffer(3.60,cap_style="flat",join_style="mitre")
def reprofile(old):
    return old.difference(scope).union(old.intersection(target.union(corner)))
road=reprofile(road_old)
prior=unary_union([base_arc,road,*poly_groups(suv1,{"footway"}),*poly_groups(suv2,{"trail","gravel"}),*full_detail("sadovoe-retail-approach","triangles"),*full_detail("sadovoe-east-outer-mouth","cells"),*full_detail("sadovoe-retail-forecourt","cells")])
field=unary_union(poly_groups(suv2,{"trail"}))
walk_orig=LineString(A[S["walk"]][0]["lines"][0])
wn=walk_orig.project(Point(S["walkNorth"]))
ws=walk_orig.project(Point(S["walkSouth"]))
walk=substring(walk_orig,wn,ws)
assert Point(walk.coords[-1]).distance(Point(S["walkSouth"]))<.00002
axis=LineString(A[S["crossing"]][0]["lines"][0])
road_axis=LineString(A[S["road"]][0]["lines"][0])
junction=axis.intersection(road_axis)
assert junction.geom_type=="Point"
m=(junction.x,junction.y)
p0,p1=axis.coords
u=((p1[0]-p0[0])/axis.length,(p1[1]-p0[1])/axis.length)
n=(-u[1],u[0])
def wp(x,z):
    return (m[0]+u[0]*x+n[0]*z,m[1]+u[1]*x+n[1]*z)
def quad(a,b,c,d):
    return Polygon([wp(a,c),wp(b,c),wp(b,d),wp(a,d)])
cross_clear=road.buffer(-.040)
paint={}
for k in range(S["bandCount"]):
    t=(k-.5*(S["bandCount"]-1))*S["bandPitchM"]
    pad=quad(t-S["bandWidthM"]/2,t+S["bandWidthM"]/2,-S["paintLengthM"]/2,.5*S["paintLengthM"]-(.032*k%0.22))
    clipped=pad.intersection(cross_clear)
    if clipped.area>.024:paint[f"{'white' if k%2==0 else 'yellow'}.{k}"]=clipped
for side in [-1,1]:
    for k in range(9):
        e=(k-4)*.789+.053*side
        z=(S["paintLengthM"]/2+.193)*side
        p=quad(e-.22,e+.22,z-.081,z+.081).intersection(cross_clear)
        if p.area>.016:paint[f"approach.{side}.{k}"]=p
assert len([k for k in paint if not k.startswith("approach")])>=13
# The sidewalk joins the independently surveyed dirt extension to the south
# and stays outside the actual asphalt. Visible landing is not a continuous
# paved strip across the west verge or an asserted grade survey.
landing=quad(3.15,5.12,-1.81,1.80)
basewalk=unary_union(lib["ribbon"](list(walk.coords),2.44)).difference(prior.union(landing))
lip=landing.difference(prior)
western=quad(-5.95,-3.11,-1.72,1.37).difference(unary_union([prior,basewalk,lip]))
westaxis=LineString(A[S["westApproach"]][0]["lines"][0])
assert westaxis.distance(western)<.10
assert lip.distance(road)<1e-5 and lip.distance(basewalk)<1e-5
if not field.is_empty:assert basewalk.distance(field)<1e-5
north_south=substring(road_axis,road_axis.project(Point([481.1,-350.4])),road_axis.project(Point([494.5,-394.1])))
curb= north_south.offset_curve(3.73).difference(quad(3.05,4.35,-1.79,1.82))
assert curb.length>36
def tri(g):
    ps=[[[round(x,6),round(y,6)] for x,y in list(p.exterior.coords)[:3]] for p in constrained_delaunay_triangles(g).geoms if p.area>1e-8]
    assert abs(sum(Polygon(p).area for p in ps)-g.area)<.001
    return ps
shoulder=road_old.difference(road).difference(unary_union([prior,basewalk,lip,western]))
parts={"walk":basewalk,"lip":lip,"west":western,"shoulder":shoulder}
assert all(p.intersection(prior).area<1e-6 for p in parts.values())
assert all(p.intersection(q).area<1e-6 for i,p in enumerate(parts.values()) for j,q in enumerate(parts.values()) if i<j)
cells={}
owner_tiles=[(4,-4),(5,-4),(5,-5)]
for k,g in parts.items():
    for i,j in owner_tiles:
        p=g.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
        if p.area>.0002:cells.setdefault(f"x{i}-z{j}",{})[k]=tri(p)
paint_cells={}
for k,g in paint.items():
    assert g.difference(cross_clear).area<1e-6
    for i,j in owner_tiles:
        p=g.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
        if p.area>.0002:paint_cells.setdefault(f"x{i}-z{j}",{})[k]=tri(p)
curbs={}
lines=list(curb.geoms) if curb.geom_type=="MultiLineString" else [curb]
for L in lines:
 for a,b in zip(L.coords,list(L.coords)[1:]):
    r=LineString([a,b])
    for i,j in owner_tiles:
        p=r.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
        if p.length<.05:continue
        N=math.ceil(p.length/1.49)
        for k in range(N):
            pp=[p.interpolate(n/N,normalized=True) for n in (k,k+1)]
            curbs.setdefault(f"x{i}-z{j}",[]).append([[round(q.x,6),round(q.y,6)] for q in pp])
replacement={}
for layer,data in [("front",suv1),("field",suv2)]:
    cellsR={}
    for id,packs in data["groups"].items():
        old=unary_union([Polygon([[v/1000 for v in q] for q in t]) for t in packs.get("asphalt",[])])
        new=reprofile(old)
        if old.area-new.area<.00003:continue
        assert new.difference(old).area<1e-7
        cellsR[id]=tri(new)
    replacement[layer]=cellsR
assert replacement["front"] and replacement["field"]
for pos in S["posts"]:
    pt=Point(pos["e"],pos["n"])
    assert road.distance(pt)>.30 and basewalk.distance(pt)>.19,(pos,road.distance(pt),basewalk.distance(pt))
R={"areasM2":{k:round(p.area,6) for k,p in parts.items()},"cells":cells,"curbs":curbs,"paint":paint_cells,"bands":len([k for k in paint if not k.startswith("approach")]),"paintAreaM2":round(sum(p.area for p in paint.values()),6),"walkAxisM":round(walk.length,6),"curbLengthM":round(sum(LineString(p).length for L in curbs.values() for p in L),6),"eastRoadGapM":round(lip.distance(road),6),"eastWalkGapM":round(lip.distance(basewalk),6),"oldSouthWalkGapM":round(basewalk.distance(field),6) if not field.is_empty else None,"westApproachGapM":round(westaxis.distance(western),6),"asphaltProfiles":replacement,"oldAsphaltWidthM":suv1["widthsM"][0],"crossingAsphaltWidthM":7.56}
p=argparse.ArgumentParser()
p.add_argument("--check",action="store_true")
f=H/"surface.generated.json"; raw=json.dumps(R,sort_keys=True,separators=(",",":"))+"\n"
if p.parse_args().check:assert f.read_text(encoding="utf-8")==raw
else:f.write_text(raw,encoding="utf-8")
print({k:v if k not in ("curbs","cells","paint","asphaltProfiles") else sorted(v) for k,v in R.items()})
