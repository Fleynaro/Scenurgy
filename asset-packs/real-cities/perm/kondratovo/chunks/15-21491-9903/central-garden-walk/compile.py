"""Reproduce the surveyed Centralnaya/Slo pedestrian strip from the local scene HTTP receipt."""
import argparse,json,math,runpy
from pathlib import Path
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,shape,box
from shapely.ops import substring,transform,unary_union
here=Path(__file__).resolve().parent
lib=runpy.run_path(str(here.parents[2]/"area/capture-area.py"))
p=argparse.ArgumentParser(description=__doc__);p.add_argument("source",type=Path);doc=json.loads(p.parse_args().source.read_text(encoding="utf-8-sig"))
assert doc["tile"]=="15/21491/9903" and doc["frame"]["id"]=="perm-kondratovo-enu-v1"
paths=("13784521","9630464","17941743","17941742","18381974","1701616","14224149")
west="16017387"
east="16017385"
ids=(west,east,*paths)
fs={f["source"]["id"]:f for f in doc["features"] if f["source"]["layer"]=="road" and f["source"]["id"] in ids}
assert set(fs)==set(ids)
lines={i:transform(lib["enu"],shape(fs[i]["geometry"])) for i in ids}
assert all(v.geom_type=="LineString" for v in lines.values())
assert all(i in (west,east) or fs[i]["properties"]["class"] in ("10_park","10_pedestrian") for i in ids)
prev=json.loads((here.parent/"central-slobodskaya/source.json").read_text(encoding="utf-8-sig"))
# The southern section of 16017385 is already rendered. Split at the actual
# source junction with Centralnaya, retaining the original vertices to the east entrance.
turn=lines[east].intersection(transform(lib["enu"],shape(next(f["geometry"] for f in doc["features"] if f["source"]["id"]=="3495707"))))
assert turn.geom_type=="Point"
lines[east]=substring(lines[east],lines[east].project(turn),lines[east].length)
def poly(q):return Polygon([(x/1000,z/1000) for x,z in q])
existing=unary_union([poly(t) for a in prev["triangles"].values() for t in a])
# The class-7 north approach is rendered only as its original geometry. The
# new polygon stops against the current Centralnaya mesh, with no lane widening.
side=unary_union([lines[i].buffer(float(prev["roadWidthM"])/2,cap_style="flat",join_style="round") for i in (west,east)])
extra=side.difference(existing)
# All walk axes are mapped. Width and surface appearance are visual approximations
# to the visible entrances. The map contains no crosswalk marking here.
walk=unary_union([lines[i].buffer(.7,cap_style="flat",join_style="bevel") for i in paths]).difference(existing.union(side))
# A 2 cm tangency to the old worship site is a vector edge, not a walk through its wall.
t=(here.parent/"central-slobodskaya/g3303583375.ts").read_text(encoding="utf-8-sig")
obj=json.loads(t.split("roughOwner(",1)[1].split(" as const",1)[0])
worship=unary_union([Polygon([(x/100,z/100) for x,z in p["rings"][0]]) for part in obj["parts"] for p in part["polys"]])
walk=walk.difference(worship)
groups={};bounds={}
def emit(geom,kind):
 west,south,east,north=geom.bounds
 for ix in range(math.floor(west/96),math.floor(east/96)+1):
  for iz in range(math.floor(south/96),math.floor(north/96)+1):
   q=geom.intersection(box(ix*96,iz*96,(ix+1)*96,(iz+1)*96))
   for part in lib["geoms"](q,"Polygon"):
    if part.area<.005:continue
    for tri in constrained_delaunay_triangles(part).geoms:
     row=[[round(v*1000) for v in pt] for pt in list(tri.exterior.coords)[:3]]
     if len({tuple(v) for v in row})!=3:continue
     key=f"x{ix}-z{iz}"
     groups.setdefault(key,{}).setdefault(kind,[]).append(row)
     b=bounds.setdefault(key,[math.inf,math.inf,-math.inf,-math.inf])
     for x,z in row:b[:]=[min(b[0],x/1000),min(b[1],z/1000),max(b[2],x/1000),max(b[3],z/1000)]
emit(extra,"road")
emit(walk,"walk")
def pt(q):return [round(float(x),5) for x in q]
out={"tile":doc["tile"],"frame":doc["frame"]["id"],"axisM":{i:[pt(v) for v in lines[i].coords] for i in ids},
 "lengthM":{i:round(lines[i].length,3) for i in ids},"cells":groups,"bounds":bounds,
 "roadWidthM":prev["roadWidthM"],"walkWidthM":1.4,"walkBasis":"Recorded pedestrian axes; width and neutral path surface inferred from public-side approaches. No access permission or marking claimed."}
(here/"layout.json").write_text(json.dumps(out,separators=(",",":"),allow_nan=False)+"\n",encoding="utf-8",newline="\n")
