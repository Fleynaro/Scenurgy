"""Compile the selected eastern Naberezhnaya residential block from its authorized HTTP scene receipt."""
import argparse,json,math,runpy
from collections import defaultdict
from pathlib import Path
from shapely import constrained_delaunay_triangles,make_valid
from shapely.geometry import Point,Polygon,shape,box
from shapely.ops import transform,unary_union

here=Path(__file__).resolve().parent
lib=runpy.run_path(str(here.parents[2]/"area/capture-area.py"))
arg=argparse.ArgumentParser(description=__doc__);arg.add_argument("page",type=Path)
page=json.loads(arg.parse_args().page.read_text(encoding="utf-8-sig"))
assert page["tile"]=="15/21491/9902" and page["frame"]["id"]=="perm-kondratovo-enu-v1"
def feature(id,layer="road"):return next(f for f in page["features"] if f["source"]["id"]==id and f["source"]["layer"]==layer)
def geom(f): return transform(lib["enu"],shape(f["geometry"]))
def point(p):return [round(float(x),6) for x in p]
def compact(x):return json.dumps(x,separators=(",",":"),ensure_ascii=False,allow_nan=False)
def cell(x,z): return f"x{math.floor(x/96)}-z{math.floor(z/96)}"

siblings=(
 here.parents[1]/"15-21491-9903"/"naberezhnaya",
 here.parent/"naberezhnaya-north",
 here.parent/"naberezhnaya-west-link",
)
previous=[json.loads((d/"source.json").read_text(encoding="utf-8-sig")) for d in siblings]
legacy={o["id"] for s in previous for o in s["owners"]}
# First-pass omissions selected within one source block, not a bulk radius
# that could duplicate buildings from other, already reviewed owners.
chosen={"2241472058","2241471598","4155242276","3904195600"}
assert not legacy.intersection(chosen)
road_id="2563726"; f=feature(road_id); axis=geom(f)
assert f["properties"]["class"]=="8" and f["properties"]["z_level"]==0
entry=Point(axis.coords[0]); end=Point(axis.coords[-1])
front=geom(feature("11976381"))
north=geom(feature("11207563"))
assert entry.distance(front)<1e-6 and end.distance(north)>75
old=unary_union([Polygon([(x/1000,z/1000) for x,z in t]) for s in previous for ts in s["triangles"].values() for t in ts])
# Width is the same schematic treatment as the neighbouring Class-8 roads.
# There is no forced turn, cul-de-sac cone, or road through the parcels.
width=4.2
profile=axis.buffer(width/2,cap_style="flat",join_style="round")
road=profile.difference(old)
assert road.distance(old)<.001 and old.union(road).buffer(.002).covers(axis)
assert road.intersection(old).area<1e-6

all_parts=defaultdict(list)
for f in page["features"]:
 if f["source"]["layer"]=="building" and f["source"]["id"] in chosen:all_parts[f["source"]["id"]].append(f)
assert set(all_parts)==chosen
owners=[];bounds={};road_cells={};imports=[];exports={}
def add_bounds(k,b):
 x,z,X,Z=b
 if k in bounds:
  a=bounds[k];x,z,X,Z=min(a[0],x),min(a[1],z),max(a[2],X),max(a[3],Z)
 bounds[k]=[round(v,5) for v in [x,z,X,Z]]
# Validate against every original building in the vicinity, not only new owners.
for f in page["features"]:
 if f["source"]["layer"]!="building":continue
 g=make_valid(geom(f))
 if g.intersects(road):assert road.intersection(g).area<.001,f["source"]
for id,features in sorted(all_parts.items()):
 shapes=[make_valid(geom(f)) for f in features]
 outline=unary_union(shapes)
 grouped=defaultdict(list)
 for f,g in zip(features,shapes):grouped[(f["source"]["partId"],f["properties"].get("height"))].append(g)
 parts=[]
 for (part,h),polys in sorted(grouped.items(),key=lambda x:(x[0][0],x[0][1] or -1)):
  assert h is not None and h>0
  rings=[lib["encode_polygon"](g) for g in lib["geoms"](unary_union(polys),"Polygon")]
  rings=[p for p in rings if p and p["roof"]]
  if rings:parts.append({"id":part,"h":h,"polys":rings})
 assert parts
 types={f["properties"]["ft_type_name"] for f in features}
 kind="urban-residential" if "urban-residential" in types else "urban-structure"
 group={"id":id,"parts":parts}
 tile=features[0]["source"]["tile"];label=f"g{id}"
 (here/f'{label}.ts').write_text('import {roughOwner} from "../../../construction/rough-owner";\n'+f'export const {label}=roughOwner({compact(group)} as const,{{type:{compact(kind)},suppressBays:true}}, {compact(tile)});\n',encoding="utf-8",newline="\n")
 imports.append(f'import {{{label}}} from "./{label}";')
 exports[id]=label
 k=cell((outline.bounds[0]+outline.bounds[2])*.5,(outline.bounds[1]+outline.bounds[3])*.5)
 owners.append({"id":id,"cell":k,"kind":kind,"parts":len(parts),"sourceHeights":len(parts),
   "sourceRefs":[[f["source"]["tile"],f["source"]["index"]] for f in features]})
 add_bounds(k,outline.bounds)

westX,southZ,eastX,northZ=road.bounds
for i in range(math.floor(westX/96),math.floor(eastX/96)+1):
 for j in range(math.floor(southZ/96),math.floor(northZ/96)+1):
  k=f"x{i}-z{j}";p=road.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
  for piece in lib["geoms"](p,"Polygon"):
   if piece.area<.002:continue
   for t in constrained_delaunay_triangles(piece).geoms:
    row=[[round(v*1000) for v in p] for p in list(t.exterior.coords)[:3]]
    if len({tuple(v) for v in row})!=3:continue
    road_cells.setdefault(k,[]).append(row)
    xx,zz=zip(*row);add_bounds(k,(min(xx)/1000,min(zz)/1000,max(xx)/1000,max(zz)/1000))
(here/"houses.ts").write_text("\n".join(imports)+"\nexport const naberezhnayaEastBlockHouses={\n"+"\n".join(f' "{id}":{g},' for id,g in exports.items())+"\n} as const;\n",encoding="utf-8",newline="\n")
source={"schema":"scenurgy.naberezhnaya-east-block-source.v1","frame":page["frame"]["id"],"roadId":road_id,
 "sourceTile":[page["tile"],page["source"]["vectorSha256"]],"roadSourceRef":[page["tile"],feature(road_id)["source"]["index"]],
 "widthM":width,"lengthM":round(axis.length,3),"join":point(entry.coords[0]),"sourceEnd":point(end.coords[0]),
 "noNorthThroughRoadGapM":round(end.distance(north),5),"clippedPriorAreaM2":round(profile.intersection(old).area,5),
 "axes":[point(q) for q in axis.coords],"bounds":bounds,"owners":owners,"triangles":road_cells}
(here/"source.json").write_text(compact(source)+"\n",encoding="utf-8",newline="\n")
