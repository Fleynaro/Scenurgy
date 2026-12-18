"""Exact source public driveway and photo-fitted apron. Use only complementary faces."""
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
def polygons(ids):
    return [Polygon(r[0],r[1:]) for key in ids for feature in A[key] for r in feature["polys"]]
def full_detail(name,k):
    obj=read(T/name/"surface.generated.json")
    return [Polygon(t) for v in obj[k].values() for rows in (v.values() if k=="cells" else [v]) for t in rows]
window=box(435,-387,466,-370)
keep=lib["archive_cover"]([f for f in area if f["kind"] in ("road","walk","parking","green")],window)
suv=unary_union(poly_groups(read(T/"suvorova-frontage/layout.json"),{"asphalt","footway","verge"})+poly_groups(read(T/"suvorova-field-junction/layout.json"),{"asphalt","gravel","trail","shoulder","verge"}))
retail=unary_union(full_detail("sadovoe-retail-approach","triangles"))
outer=unary_union(full_detail("sadovoe-east-outer-mouth","cells"))
outline=unary_union(polygons(["4164955899","3095703761"]))
previous=unary_union([keep,suv,outer,retail,outline])
main=LineString(A["14907315"][0]["lines"][0])
line=LineString(A["6603839"][0]["lines"][0])
existing=next(f for f in area if f["id"]=="6603839")
old=lib["archive_cover"]([existing,*[f for f in area if f["id"]=="14907315"]],window)
ribbon=unary_union(lib["ribbon"](list(line.coords),4.2))
body=ribbon.difference(previous)
assert body.area>32 and body.distance(old)<1e-5,(body.area,body.distance(old))
assert line.length>23.75 and main.distance(Point(line.coords[0]))<.13
apron=Polygon(S["outer"]).difference(previous.union(body))
patches=unary_union([Polygon(r) for r in S["patches"]]).intersection(apron)
apron=apron.difference(patches)
assert apron.area>50 and patches.area>5
assert apron.distance(body)<.001 and apron.distance(retail)<.001
near=apron.union(body).union(patches)
assert near.intersection(previous).area<1e-6 and near.intersection(outline).area<1e-6
assert all(p.intersection(q).area<1e-6 for i,p in enumerate([apron,body,patches]) for j,q in enumerate([apron,body,patches]) if i<j)
def tri(g):
    ps=[[[round(x,6),round(y,6)] for x,y in list(p.exterior.coords)[:3]] for p in constrained_delaunay_triangles(g).geoms if p.area>1e-8]
    assert abs(sum(Polygon(p).area for p in ps)-g.area)<.001
    return ps
parts={"drive":body,"apron":apron,"patches":patches}
tiles=[(4,-5),(4,-4)]
cells={}
for k,g in parts.items():
    for i,j in tiles:
        p=g.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
        if p.area>.0002:cells.setdefault(f"x{i}-z{j}",{})[k]=tri(p)
curbs={}
for a,b in zip(S["curb"],S["curb"][1:]):
    r=LineString([a,b])
    for i,j in tiles:
        p=r.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
        if p.length<.05:continue
        N=math.ceil(p.length/1.49)
        for k in range(N):
            pp=[p.interpolate(n/N,normalized=True) for n in (k,k+1)]
            curbs.setdefault(f"x{i}-z{j}",[]).append([[round(q.x,6),round(q.y,6)] for q in pp])
out={"areasM2":{k:round(p.area,6) for k,p in parts.items()},"cells":cells,"curbs":curbs,"curbLengthM":round(sum(LineString(p).length for L in curbs.values() for p in L),6),"driveSourceLengthM":round(line.length,6),"oldDrawnDriveM":round(LineString([(p[0]/100,p[1]/100) for p in existing["lines"][0]]).length,6),"approachGapM":round(body.distance(old),6),"retailGapM":round(apron.distance(retail),6),"curbSourceGapM":round(math.dist(read(T/"sadovoe-east-outer-mouth/source.json")["northCurb"][0],S["curb"][-1]),6)}
out["uncoveredSourceAxisM"]=round(line.difference(previous.union(body)).length,6)
assert out["curbSourceGapM"]==0 and out["uncoveredSourceAxisM"]==0
p=argparse.ArgumentParser()
p.add_argument("--check",action="store_true")
f=H/"surface.generated.json"; raw=json.dumps(out,sort_keys=True,separators=(",",":"))+"\n"
if p.parse_args().check:assert f.read_text(encoding="utf-8")==raw
else:f.write_text(raw,encoding="utf-8")
print({k:v if k not in ("curbs","cells") else sorted(v) for k,v in out.items()})
