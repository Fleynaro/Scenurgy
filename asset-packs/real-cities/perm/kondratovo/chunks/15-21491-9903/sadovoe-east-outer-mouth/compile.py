"""Exact source drive and photographed exterior bands at the east exit."""
from pathlib import Path
import math,json,runpy,argparse
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point,box
from shapely.ops import unary_union
H=Path(__file__).resolve().parent
T=H.parent
read=lambda p: json.loads(p.read_text(encoding="utf-8-sig"))
S=read(H/"source.json"); A=S["archive"]
area=read(T/"archive-inventory.json")["streets"]
lib=runpy.run_path(str(T.parent/"south-pedestrian-crossings"/"compile-aprons.py"))
def poly_groups(data,choice):
    return [Polygon([[v/1000 for v in q] for q in t]) for _,g in data["groups"].items() for name,rows in g.items() if name in choice for t in rows]
def former_court():
    p=read(T/"sadovoe-three-east-court/walk.generated.json")
    return [Polygon(t) for t in p["road"]["tris"]+p["grass"]["tris"]]+[Polygon(t) for L in p["aprons"].values() for t in L]
published=poly_groups(read(T/"suvorova-frontage/layout.json"),{"asphalt","footway","verge"})+poly_groups(read(T/"suvorova-field-junction/layout.json"),{"asphalt","gravel","trail","shoulder","verge"})
window=box(435,-408,495,-368)
keep=lib["archive_cover"]([f for f in area if f["kind"] in ("road","walk","parking","green")],window)
previous=unary_union([keep,*published,*former_court()])
street=LineString(A["11852634"][0]["lines"][0])
line=LineString(A["14816743"][0]["lines"][0][20:24])
assert line.coords[0]==(442.72867,-403.03417) and street.distance(Point(line.coords[-1]))<1e-5
ribbon=unary_union(lib["ribbon"](list(line.coords),4.2))
curved_exit=Polygon([[446.98,-390.16],[449.29,-389.93],[451.03,-390.12],[452.75,-390.40],[453.92,-388.85],[447.87,-386.19],[446.70,-387.04]])
rim=Polygon(S["northCurb"]+S["southCurb"][::-1]).intersection(street.buffer(7.7))
road=ribbon.union(curved_exit).union(rim).difference(previous)
assert road.area>65 and road.distance(keep.union(unary_union(published)))<1e-5,road.area
walk=LineString(A["14616858"][0]["lines"][0])
dirt=Polygon(S["dirt"]).union(walk.buffer(.53,cap_style="flat")).difference(previous.union(road))
grassArchive=unary_union([Polygon(r[0],r[1:]) for g in A["3689457"] for r in g["polys"]])
grass=grassArchive.union(Polygon(S["lawnLow"])).difference(previous.union(road).union(dirt))
assert grass.area>30 and dirt.area>18
base=previous.union(road)
for key in ["northBankEyes","southBankEyes"]:
 for row in S[key]:
    p=Point(row[:2])
    assert base.distance(p)>.35 and dirt.distance(p)>.29,(key,row,base.distance(p),dirt.distance(p))
    assert grass.distance(p)<.12,(key,row,grass.distance(p))
def t(q):
    return [[[round(x,6),round(y,6)] for x,y in list(p.exterior.coords)[:3]] for p in constrained_delaunay_triangles(q).geoms if p.area>1e-8]
def tri(q):
    ps=t(q); assert abs(sum(Polygon(p).area for p in ps)-q.area)<.001
    return ps
parts={"road":road,"dirt":dirt,"grass":grass}
assert all(p.intersection(previous).area<1e-6 for p in parts.values())
assert all(p.intersection(q).area<1e-6 for i,p in enumerate(parts.values()) for j,q in enumerate(parts.values()) if i<j)
cells={}
tiles=[(4,-5),(4,-4),(5,-5),(5,-4)]
for k,g in parts.items():
    for i,j in tiles:
        p=g.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
        if p.area>.0002:cells.setdefault(f"x{i}-z{j}",{})[k]=tri(p)
curbs={}
for keys in ["northCurb","southCurb"]:
    L=LineString(S[keys]).difference(dirt.buffer(.05))
    for segment in (list(L.geoms) if L.geom_type=="MultiLineString" else [L]):
        for a,b in zip(segment.coords,list(segment.coords)[1:]):
            r=LineString([a,b])
            for i,j in tiles:
                p=r.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
                if p.length<.05:continue
                N=math.ceil(p.length/1.53)
                for k in range(N):
                    pp=[p.interpolate(n/N,normalized=True) for n in (k,k+1)]
                    curbs.setdefault(f"x{i}-z{j}",[]).append([[round(q.x,6),round(q.y,6)] for q in pp])
out={"areasM2":{k:round(p.area,6) for k,p in parts.items()},"cells":cells,"curbs":curbs,"curbLengthM":round(sum(LineString(p).length for L in curbs.values() for p in L),6),"returnedLaneM":round(line.length,6),"walkSourceM":round(walk.length,6),"junctionGapM":round(road.distance(keep.union(unary_union(published))),6),"oldCourtGapM":round(ribbon.distance(unary_union(former_court())),6)}
p=argparse.ArgumentParser()
p.add_argument("--check",action="store_true")
f=H/"surface.generated.json"; raw=json.dumps(out,sort_keys=True,separators=(",",":"))+"\n"
if p.parse_args().check:assert f.read_text(encoding="utf-8")==raw
else:f.write_text(raw,encoding="utf-8")
print({k:v if k not in ("curbs","cells") else sorted(v) for k,v in out.items()})
