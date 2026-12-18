"""Compile the northern Naberezhnaya continuation from one sanitized MapToGame HTTP receipt."""
import argparse,json,math,runpy
from collections import defaultdict
from pathlib import Path
from shapely import constrained_delaunay_triangles,make_valid
from shapely.geometry import LineString,Point,Polygon,shape,box
from shapely.ops import transform,unary_union
here=Path(__file__).resolve().parent
lib=runpy.run_path(str(here.parents[2]/"area/capture-area.py"))
arg=argparse.ArgumentParser(description=__doc__);arg.add_argument("page",type=Path)
page=json.loads(arg.parse_args().page.read_text(encoding="utf-8-sig"))
assert page["tile"]=="15/21491/9902" and page["frame"]["id"]=="perm-kondratovo-enu-v1"
def feature(id,layer="road"):return next(f for f in page["features"] if f["source"]["id"]==id and f["source"]["layer"]==layer)
def geom(f): return transform(lib["enu"],shape(f["geometry"]))
def point(p):return [round(float(x),5) for x in p]
def compact(x):return json.dumps(x,separators=(",",":"),ensure_ascii=False,allow_nan=False)
def cell(x,z): return f"x{math.floor(x/96)}-z{math.floor(z/96)}"
prior_root=here.parents[1]/"15-21491-9903"/"naberezhnaya"
prior=json.loads((prior_root/"source.json").read_text(encoding="utf-8-sig"))
legacy={o["id"] for o in prior["owners"]}
ids=("11976381","11207563","15358605")
new={id:geom(feature(id)) for id in ids}
assert tuple(feature(id)["properties"]["class"] for id in ids)==("7","8","8")
main=new[ids[0]]
new[ids[0]]=LineString(list(main.coords)[2:])
entry=Point(new[ids[0]].coords[0]); end=Point(new[ids[0]].coords[-1])
lateral=Point(new[ids[2]].coords[0])
assert entry.distance(Point(prior["axes"][-1][-1]))<.001
assert entry.distance(new[ids[1]])<.001 and lateral.distance(new[ids[0]])<.001
# 19168465 is nearby in the source but does not join. Preserve that boundary.
unlinked=end.distance(geom(feature("19168465")))
assert 5.7<unlinked<5.9
axis=unary_union(list(new.values()))
old_mesh=unary_union([Polygon([(x/1000,z/1000) for x,z in t]) for ts in prior["triangles"].values() for t in ts])
widths={"11976381":6.5,"11207563":4.2,"15358605":4.2}
road=unary_union([g.buffer(widths[i]/2,cap_style="flat",join_style="round") for i,g in new.items()]).difference(old_mesh)
assert road.distance(old_mesh)<.001 and road.union(old_mesh).buffer(.002).covers(axis)
all_parts=defaultdict(list)
for f in page["features"]:
 if f["source"]["layer"]=="building" and f["source"]["id"]:all_parts[f["source"]["id"]].append(f)
owners=[];bounds={};road_cells={};imports=[];exports={}
def add_bounds(k,b):
 x,z,X,Z=b
 if k in bounds:
  a=bounds[k];x,z,X,Z=min(a[0],x),min(a[1],z),max(a[2],X),max(a[3],Z)
 bounds[k]=[round(v,5) for v in [x,z,X,Z]]
for id,features in sorted(all_parts.items()):
 shapes=[make_valid(geom(f)) for f in features]
 outline=unary_union(shapes);p=outline.centroid
 # New frontage only, never cut a parcel at a game or archive cell edge.
 if p.distance(axis)>36 or p.y<167 or id in legacy:continue
 grouped=defaultdict(list)
 for f,g in zip(features,shapes):grouped[(f["source"]["partId"],f["properties"].get("height"))].append(g)
 parts=[]
 for (part,h),polys in sorted(grouped.items(),key=lambda x:(x[0][0],x[0][1] or -1)):
  assert h is None or h>0
  rings=[lib["encode_polygon"](g) for g in lib["geoms"](unary_union(polys),"Polygon")]
  rings=[p for p in rings if p and p["roof"]]
  if rings:parts.append({"id":part,"h":h,"polys":rings})
 if not parts:continue
 assert road.intersection(outline).area<.001, id
 kind=features[0]["properties"]["ft_type_name"]
 group={"id":id,"parts":parts}
 tile=features[0]["source"]["tile"]
 label=f"g{id}"
 (here/f'{label}.ts').write_text('import {roughOwner} from "../../../construction/rough-owner";\n'+f'export const {label}=roughOwner({compact(group)} as const,{{type:{compact(kind)},suppressBays:true}}, {compact(tile)});\n',encoding="utf-8",newline="\n")
 imports.append(f'import {{{label}}} from "./{label}";')
 exports[id]=label
 k=cell((outline.bounds[0]+outline.bounds[2])*.5,(outline.bounds[1]+outline.bounds[3])*.5)
 owners.append({"id":id,"cell":k,"kind":kind,"parts":len(parts),"sourceHeights":sum(p["h"] is not None for p in parts),
   "sourceRefs":[[f["source"]["tile"],f["source"]["index"]] for f in features]})
 add_bounds(k,outline.bounds)
assert len(owners)==20
west,south,east,north=road.bounds
for i in range(math.floor(west/96),math.floor(east/96)+1):
 for j in range(math.floor(south/96),math.floor(north/96)+1):
  k=f"x{i}-z{j}";p=road.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
  for piece in lib["geoms"](p,"Polygon"):
   if piece.area<.002:continue
   for t in constrained_delaunay_triangles(piece).geoms:
    row=[[round(v*1000) for v in p] for p in list(t.exterior.coords)[:3]]
    if len({tuple(v) for v in row})!=3:continue
    road_cells.setdefault(k,[]).append(row)
    xx,zz=zip(*row);add_bounds(k,(min(xx)/1000,min(zz)/1000,max(xx)/1000,max(zz)/1000))
(here/"houses.ts").write_text("\n".join(imports)+"\nexport const northNaberezhnayaHouses={\n"+"\n".join(f' "{id}":{g},' for id,g in exports.items())+"\n} as const;\n",encoding="utf-8",newline="\n")
source={"schema":"scenurgy.north-naberezhnaya-source.v1","frame":page["frame"]["id"],"roadIds":list(ids),"sourceTile":[page["tile"],page["source"]["vectorSha256"]],
 "roadWidthM":widths,"roadLengthsM":{i:round(v.length,3) for i,v in new.items()},"join":point(entry.coords[0]),"lateralJoin":point(lateral.coords[0]),
 "unconnectedRoute":"19168465","unconnectedRouteGapM":round(unlinked,5),"axes":{i:[point(q) for q in v.coords] for i,v in new.items()},
 "bounds":bounds,"owners":owners,"triangles":road_cells}
(here/"source.json").write_text(compact(source)+"\n",encoding="utf-8",newline="\n")
