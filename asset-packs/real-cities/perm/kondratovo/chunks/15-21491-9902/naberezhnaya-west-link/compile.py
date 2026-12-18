"""Reproduce the surveyed west link from the authorized scene receipt and published road triangles."""
import argparse,json,math,runpy
from collections import defaultdict
from pathlib import Path
from shapely import constrained_delaunay_triangles,make_valid
from shapely.geometry import LineString,Point,Polygon,shape,box
from shapely.ops import substring,transform,unary_union
here=Path(__file__).resolve().parent
lib=runpy.run_path(str(here.parents[2]/"area/capture-area.py"))
arg=argparse.ArgumentParser(description=__doc__);arg.add_argument("page",type=Path)
arg.add_argument("--prior",type=Path,default=here.parent/"lower-slobodskaya-road"/"surface.generated.json")
args=arg.parse_args();page=json.loads(args.page.read_text(encoding="utf-8-sig"))
assert page["tile"]=="15/21491/9902" and page["frame"]["id"]=="perm-kondratovo-enu-v1"
def feature(id,layer="road"):return next(f for f in page["features"] if f["source"]["id"]==id and f["source"]["layer"]==layer)
def geom(f): return transform(lib["enu"],shape(f["geometry"]))
def point(p):return [round(float(x),6) for x in p]
def compact(x):return json.dumps(x,separators=(",",":"),ensure_ascii=False,allow_nan=False)
def cell(x,z): return f"x{math.floor(x/96)}-z{math.floor(z/96)}"
prior_root=here.parents[1]/"15-21491-9903"/"naberezhnaya"
prior=json.loads((prior_root/"source.json").read_text(encoding="utf-8-sig"))
north=json.loads((here.parent/"naberezhnaya-north"/"source.json").read_text(encoding="utf-8-sig"))
legacy={o["id"] for s in (prior,north) for o in s["owners"]}|{"1580384164"} # The official lower Slobodskaya fronts already publish this owner.
id="12000278";line=geom(feature(id))
west=line.intersection(geom(feature("16017385")));east=line.intersection(geom(feature("11976381")))
assert isinstance(west,Point) and isinstance(east,Point)
start,end=line.project(west),line.project(east);assert start<end
axis=substring(line,start,end)
assert east.distance(Point(prior["axes"][-1][-1]))<.001
published_west=json.loads(args.prior.read_text(encoding="utf-8-sig"))
assert west.distance(Point(published_west["southJunction"]))<.00003
old_west=unary_union([Polygon(t) for c in published_west["populatedCells"].values() for t in c.get("road",[])])
old_east=unary_union([Polygon([(x/1000,z/1000) for x,z in t]) for s in (prior,north) for ts in s["triangles"].values() for t in ts])
# Previously rendered road nominal Class-7 width is 6.5 m, but the western
# approach was visually narrowed to 4.8 m. Match that start, then gradually
# widen on the same measured centerline over 28 m.
w0,w1,ramp=4.8,6.5,28.
progress=sorted({axis.project(Point(p)) for p in axis.coords}|{ramp})
xy=[axis.interpolate(t).coords[0] for t in progress]
def normal(a,b):
 l=math.dist(a,b);return ((a[1]-b[1])/l,(b[0]-a[0])/l)
left=[];right=[]
for i,p in enumerate(xy):
 a=normal(xy[max(0,i-1)],p) if i else normal(p,xy[1])
 b=normal(p,xy[min(len(xy)-1,i+1)]) if i<len(xy)-1 else a
 h=math.hypot(a[0]+b[0],a[1]+b[1]);x,z=(a[0]+b[0])/h,(a[1]+b[1])/h
 t=min(1.,progress[i]/ramp);smooth=t*t*(3-2*t)
 w=(w0+(w1-w0)*smooth)/2/(x*b[0]+z*b[1])
 left.append((p[0]+x*w,p[1]+z*w));right.append((p[0]-x*w,p[1]-z*w))
baked=Polygon(left+right[::-1])
road=baked.difference(old_west.union(old_east))
assert road.distance(old_west)<.002 and road.distance(old_east)<.002
assert road.union(old_west).union(old_east).buffer(.002).covers(axis)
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
 if p.distance(axis)>36 or p.x<=480 or id in legacy:continue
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
 tile=features[0]["source"]["tile"];label=f"g{id}"
 (here/f'{label}.ts').write_text('import {roughOwner} from "../../../construction/rough-owner";\n'+f'export const {label}=roughOwner({compact(group)} as const,{{type:{compact(kind)},suppressBays:true}}, {compact(tile)});\n',encoding="utf-8",newline="\n")
 imports.append(f'import {{{label}}} from "./{label}";')
 exports[id]=label
 k=cell((outline.bounds[0]+outline.bounds[2])*.5,(outline.bounds[1]+outline.bounds[3])*.5)
 owners.append({"id":id,"cell":k,"kind":kind,"parts":len(parts),"sourceHeights":sum(p["h"] is not None for p in parts),
   "sourceRefs":[[f["source"]["tile"],f["source"]["index"]] for f in features]})
 add_bounds(k,outline.bounds)
assert len(owners)==6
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
(here/"houses.ts").write_text("\n".join(imports)+"\nexport const naberezhnayaWestLinkHouses={\n"+"\n".join(f' "{id}":{g},' for id,g in exports.items())+"\n} as const;\n",encoding="utf-8",newline="\n")
source={"schema":"scenurgy.naberezhnaya-west-link-source.v1","frame":page["frame"]["id"],"roadId":"12000278","sourceTile":[page["tile"],page["source"]["vectorSha256"]],
 "widthM":[w0,w1],"taperM":ramp,"lengthM":round(axis.length,3),"joinWest":point(west.coords[0]),"joinEast":point(east.coords[0]),"clippedPriorAreaM2":round(baked.intersection(old_west.union(old_east)).area,5),
 "axes":[point(q) for q in axis.coords],"bounds":bounds,"owners":owners,"triangles":road_cells}
(here/"source.json").write_text(compact(source)+"\n",encoding="utf-8",newline="\n")
