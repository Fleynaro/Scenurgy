"""The observed retail pedestrian apron kept on the source frame, no raw photographs."""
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
window=box(435,-378,480,-361)
keep=lib["archive_cover"]([f for f in area if f["kind"] in ("road","walk","parking","green")],window)
suv=unary_union(poly_groups(read(T/"suvorova-frontage/layout.json"),{"asphalt","footway","verge"})+poly_groups(read(T/"suvorova-field-junction/layout.json"),{"asphalt","gravel","trail","shoulder","verge"}))
e=read(T/"sadovoe-east-outer-mouth/surface.generated.json")["cells"]
outer=unary_union([Polygon(t) for v in e.values() for rows in v.values() for t in rows])
outline=unary_union(polygons(["4164955899","3095703761"]))
known_green=unary_union(polygons(["1099661","2261427","4708393"]))
previous=unary_union([keep,suv,outer,outline])
chains={}
raw={}
for id,kind,w in S["paths"]:
    line=LineString(A[id][0]["lines"][0])
    chains[id]=line
    raw[id]=unary_union(lib["ribbon"](list(line.coords),w))
assert chains["10046050"].coords[0]==chains["1386818"].coords[-1]
assert chains["1386818"].coords[0]==chains["1676806"].coords[-1]
paved=unary_union([raw[id] for id,k,_ in S["paths"] if k=="walk"]).difference(previous)
loose=unary_union([raw[id] for id,k,_ in S["paths"] if k=="dirt"]).difference(previous.union(paved))
p=unary_union([paved,loose])
apron=Polygon(S["hardstand"]).difference(previous.union(p).union(known_green))
grass=known_green.union(Polygon(S["groundBand"])).difference(previous.union(p).union(apron)).intersection(window)
assert apron.area>32 and paved.area>52 and loose.area>4 and grass.area>30
for row in S["trees"]:
    a=Point(row[:2]); assert a.distance(grass)<.07 and a.distance(p.union(apron).union(outline))>.19,(row,a.distance(grass),a.distance(p.union(apron).union(outline)))
sets={"walk":paved,"dirt":loose,"apron":apron,"grass":grass}
for i,(k,v) in enumerate(sets.items()):
    assert v.intersection(previous).area<1e-6,(k,"previous collision")
    for j,u in enumerate(sets.values()):
        if i<j:assert v.intersection(u).area<1e-6,k
def tri(g):
    ps=[[[round(x,6),round(y,6)] for x,y in list(p.exterior.coords)[:3]] for p in constrained_delaunay_triangles(g).geoms if p.area>1e-8]
    assert abs(sum(Polygon(p).area for p in ps)-g.area)<.001
    return ps
assert all(box(384,-384,480,-288).covers(g) for g in sets.values())
stats={"cell":"x4-z-4","areasM2":{k:round(p.area,6) for k,p in sets.items()},"lengthM":{k:round(p.length,6) for k,p in chains.items()},"southRibbonGapM":round(paved.distance(loose),6),"existingFrontageGapM":round(paved.distance(suv),6),"triangles":{k:tri(p) for k,p in sets.items()}}
assert stats["southRibbonGapM"]==0 and stats["existingFrontageGapM"]==0,{k:v for k,v in stats.items() if k!="triangles"}
p=argparse.ArgumentParser()
p.add_argument("--check",action="store_true")
f=H/"surface.generated.json"; raw=json.dumps(stats,sort_keys=True,separators=(",",":"))+"\n"
if p.parse_args().check:assert f.read_text(encoding="utf-8")==raw
else:f.write_text(raw,encoding="utf-8")
print({k:v for k,v in stats.items() if k!="triangles"})
