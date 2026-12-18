"""Build the first-pass Naberezhnaya corridor from two authorized loopback HTTP receipts."""
import argparse,json,math,runpy
from collections import defaultdict
from pathlib import Path
from shapely import constrained_delaunay_triangles,make_valid
from shapely.geometry import LineString,Point,Polygon,shape,box
from shapely.ops import transform,unary_union
here=Path(__file__).resolve().parent
lib=runpy.run_path(str(here.parents[2]/"area/capture-area.py"))
arg=argparse.ArgumentParser(description=__doc__);arg.add_argument("south",type=Path);arg.add_argument("north",type=Path)
opts=arg.parse_args();pages=[json.loads(p.read_text(encoding="utf-8-sig")) for p in (opts.south,opts.north)]
assert [d["tile"] for d in pages]==["15/21491/9903","15/21491/9902"] and all(d["frame"]["id"]=="perm-kondratovo-enu-v1" for d in pages)
def feature(page,id,layer="road"):return next(f for f in page["features"] if f["source"]["id"]==id and f["source"]["layer"]==layer)
def geom(f): return transform(lib["enu"],shape(f["geometry"]))
def point(p):return [round(float(x),5) for x in p]
def compact(x):return json.dumps(x,separators=(",",":"),ensure_ascii=False,allow_nan=False)
def cell(x,z): return f"x{math.floor(x/96)}-z{math.floor(z/96)}"
sid="11976381";sroad,nroad=[feature(p,sid) for p in pages]
a,b=geom(sroad),geom(nroad)
south=list(a.coords);north=list(b.coords)[:3]
old=geom(feature(pages[0],"3495707"))
join=a.intersection(old); join_residual=Point(south[0]).distance(old)
assert join.geom_type=="Point" and join_residual<.065
end=geom(feature(pages[1],"12000278")).intersection(b)
assert end.geom_type=="Point" and end.distance(Point(north[-1]))<.001
gap=math.dist(south[-1],north[0]);assert gap<.050
axis=LineString([*south,*north]); width=6.5
src=json.loads((here.parent/"central-slobodskaya/source.json").read_text(encoding="utf-8-sig"))
prior=unary_union([Polygon([(x/1000,z/1000) for x,z in t]) for ts in src["triangles"].values() for t in ts])
road=axis.buffer(width/2,cap_style="flat",join_style="round").difference(prior)
assert road.distance(prior)<.002 and road.union(prior).buffer(.002).covers(axis)
legacy={o["id"] for o in src["owners"]}
all_parts=defaultdict(list)
for d in pages:
 for f in d["features"]:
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
 # Scope the adjacent first-pass frontage. Features themselves are uncut
 # and separately owned; selecting by centroid is not moving a vertex.
 if p.distance(axis)>36 or p.y<-171 or p.y>200 or id in legacy:continue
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
 file=f'{label}.ts'
 (here/file).write_text('import {roughOwner} from "../../../construction/rough-owner";\n'+f'export const {label}=roughOwner({compact(group)} as const,{{type:{compact(kind)},suppressBays:true}}, {compact(tile)});\n',encoding="utf-8",newline="\n")
 imports.append(f'import {{{label}}} from "./{label}";')
 exports[id]=label
 k=cell((outline.bounds[0]+outline.bounds[2])*.5,(outline.bounds[1]+outline.bounds[3])*.5)
 owners.append({"id":id,"cell":k,"kind":kind,"parts":len(parts),"sourceHeights":sum(p["h"] is not None for p in parts),
   "sourceRefs":[[f["source"]["tile"],f["source"]["index"]] for f in features]})
 add_bounds(k,outline.bounds)
assert len(owners)==30
x,z,X,Z=road.bounds
for i in range(math.floor(x/96),math.floor(X/96)+1):
 for j in range(math.floor(z/96),math.floor(Z/96)+1):
  k=f"x{i}-z{j}";p=road.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
  for piece in lib["geoms"](p,"Polygon"):
   if piece.area<.002:continue
   for t in constrained_delaunay_triangles(piece).geoms:
    row=[[round(v*1000) for v in p] for p in list(t.exterior.coords)[:3]]
    if len({tuple(v) for v in row})!=3:continue
    road_cells.setdefault(k,[]).append(row)
    x,z=zip(*row);add_bounds(k,(min(x)/1000,min(z)/1000,max(x)/1000,max(z)/1000))
(here/"houses.ts").write_text("\n".join(imports)+"\nexport const naberezhnayaHouses={\n"+"\n".join(f' "{id}":{g},' for id,g in exports.items())+"\n} as const;\n",encoding="utf-8",newline="\n")
source={"schema":"scenurgy.naberezhnaya-source.v1","frame":pages[0]["frame"]["id"],"roadId":sid,"sourceTiles":[[p["tile"],p["source"]["vectorSha256"]] for p in pages],
 "roadWidthM":width,"roadLengthM":round(axis.length,3),"joinGapM":round(gap,5),"centralResidualM":round(join_residual,5),"joinRoad":"3495707","endRoad":"12000278",
 "axes":[[point(v) for v in south],[point(v) for v in north]],"bounds":bounds,"owners":owners,"triangles":road_cells}
(here/"source.json").write_text(compact(source)+"\n",encoding="utf-8",newline="\n")
