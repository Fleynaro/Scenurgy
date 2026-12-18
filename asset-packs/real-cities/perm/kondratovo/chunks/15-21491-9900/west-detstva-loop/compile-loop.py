"""Compile the western Detstva loop from the two named MapToGame HTTP pages."""
import json, math, sys
from collections import defaultdict
from pathlib import Path
from shapely import constrained_delaunay_triangles, get_parts, make_valid
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.geometry.polygon import orient
from shapely.ops import substring, transform, unary_union

here=Path(__file__).parent
base=Path(sys.argv[1])
pages={x:json.loads((base/f"{x}-9900.json").read_text(encoding="utf-8-sig")) for x in (21490,21491)}
PREV=here.parent
network=json.loads((PREV/"northwest-public-branches"/"network.generated.json").read_text())
shoss=json.loads((PREV/"shosseynaya-public-network"/"network.generated.json").read_text())
old_houses=json.loads((PREV/"northwest-source-housing"/"housing.generated.json").read_text())["groups"]
def ecef(lon,lat):
 lo,la=map(math.radians,(lon,lat));s=math.sin(la);c=math.cos(la)
 n=6378137/math.sqrt(1-.0066943799901413165*s*s)
 return n*c*math.cos(lo),n*c*math.sin(lo),n*(1-.0066943799901413165)*s
origin=ecef(56.103061,57.977484)
lo,la=map(math.radians,(56.103061,57.977484))
def metric(x,y):
 dx,dy,dz=[v-o for v,o in zip(ecef(x,y),origin)]
 return -math.sin(lo)*dx+math.cos(lo)*dy,-math.sin(la)*(math.cos(lo)*dx+math.sin(lo)*dy)+math.cos(la)*dz
def rr(p):return [round(float(c),3) for c in p]
def polys(g):return [p for p in get_parts(g) if p.geom_type=="Polygon"]
def triangles(g):
 out=[]
 for p in polys(g):
  for t in get_parts(constrained_delaunay_triangles(p)):
   vs=[rr(v) for v in list(t.exterior.coords)[:3]]
   if len(set(map(tuple,vs)))==3:out.append(vs)
 return out

features=pages[21491]["features"]
def source_road(id,row):
 return next(f for f in features if f["source"]["index"]==row and str(f["source"]["id"])==id and f["source"]["layer"]=="road")
def road(id,row):
 return transform(metric,shape(source_road(id,row)["geometry"]))
def existing_end(points,p):
 return min([Point(points[0]),Point(points[-1])],key=lambda q:q.distance(p))
def make_axis(q):return [rr(p) for p in q.coords[:]]
width=6.7
south=road("20324949",71)
turn=road("3642938",67)
north=road("11853544",83)
joint=Point(turn.coords[0]); end=Point(turn.coords[-1])
current_s=existing_end(next(r["axes"][0] for r in network["paths"] if r["id"]=="20324949"),joint)
current_n=existing_end(next(r["axis"] for r in shoss["paths"] if r["id"]=="11853544"),end)
assert south.distance(current_s)<.004 and north.distance(current_n)<.004
assert south.distance(joint)<.002 and north.distance(end)<.12
southnew=LineString(make_axis(substring(south,south.project(current_s),south.project(joint))))
turnnew=LineString(make_axis(turn))
# Join the road buffered overlaps at the native T rather than moving its little end.
# A 2 m approach past the T uses the same archived 11853544 line, never a new axis.
northnew=LineString(make_axis(substring(north,north.project(end)-2,north.project(current_n))))
routes=[("20324949",71,southnew),("3642938",67,turnnew),("11853544",83,northnew)]
ribbons=[l.buffer(width/2,cap_style="flat",join_style="mitre",mitre_limit=2) for _,_,l in routes]
oldp=[]
for doc in (network,shoss):
 for packs in doc["cells"].values():
  for k,tris in packs.items():
   if k in {"road","walk","gravel","gravelShoulder"}:oldp.extend(Polygon(t) for t in tris)
old=unary_union(oldp)
total=unary_union(ribbons)
new=total.difference(old)
assert new.area>1200 and total.intersection(old).area>1
# Only the photographed last approach near the northern T reads as loose dirt.
# Do not paint the unsurveyed 110 m continuation as the same surface.
gravel=total.intersection(substring(turnnew,max(turnnew.length-21,0),turnnew.length).buffer(width/2,cap_style="flat",join_style="mitre")).difference(old)
neutral=new.difference(gravel)
cells={};bounds={}
x,z,X,Z=new.bounds
for i in range(math.floor(x/96),math.floor(X/96)+1):
 for j in range(math.floor(z/96),math.floor(Z/96)+1):
  window=box(96*i,96*j,96*(i+1),96*(j+1))
  part=new.intersection(window)
  if part.area<.001:continue
  name=f"x{i}-z{j}";bounds[name]=rr(part.bounds)
  cells[name]={"road":triangles(neutral.intersection(window)),"gravel":triangles(gravel.intersection(window))}

# Full original groups, selected only by their whole outer-bounds center. Rough
# geometry comes from original heights and parts. We do not infer missing roofs.
found=defaultdict(list)
for page in pages.values():
 for f in page["features"]:
  s=f["source"];props=f["properties"]
  if s["layer"]!="building" or not s.get("id"):continue
  h=props.get("height") or 0
  if f["geometry"]["type"] not in {"Polygon","MultiPolygon"}:continue
  q=transform(metric,shape(f["geometry"]))
  if not q.is_valid:q=unary_union(polys(make_valid(q)))
  if q.is_empty or q.area<.0001:continue
  found[str(s["id"])].append(([s["tile"],s["index"],s["partId"],h],q,props.get("ft_type_name")))
selection=unary_union([southnew,turnnew])
groups={}
for id,parts in sorted(found.items(),key=lambda entry:int(entry[0])):
 if id in old_houses or not any(name=="urban-residential" for _,_,name in parts):continue
 footprint=unary_union([q for _,q,_ in parts]);x,z,X,Z=footprint.bounds
 cx,cz=(x+X)/2,(z+Z)/2
 if not (244<cx<321.65 and 1393<cz<1545 and selection.distance(Point(cx,cz))<33 and footprint.area>26):continue
 # Road-facing owner selection only; no clipping or splitting of the building itself.
 known=defaultdict(list)
 for src,q,_ in parts:known[src[-1]].append(q)
 heights=sorted(i for i in known if i>0);walls=[];tops=[];plans=[]
 for i,h in enumerate(heights):
  low=heights[i-1] if i>0 else 0
  solid=unary_union([p for v,ls in known.items() if v>=h for p in ls])
  upper=unary_union([p for v,ls in known.items() if v>h for p in ls])
  for p in polys(solid):
   q=orient(p,1)
   for ring in [q.exterior,*q.interiors]:
    nodes=list(ring.coords)
    for a,b in zip(nodes,nodes[1:]):
     if rr(a)!=rr(b):walls.append([low,h,*rr(a),*rr(b)])
  tops.extend([h,*sum(v,[])] for v in triangles(solid.difference(upper)))
 unknown=unary_union(known.get(0,[])).difference(unary_union([p for v,ls in known.items() if v>0 for p in ls]))
 plans.extend(sum(v,[]) for v in triangles(unknown))
 groups[id]={"bounds":rr(footprint.bounds),"owner":f"x{math.floor(cx/96)}-z{math.floor(cz/96)}","walls":walls,"tops":tops,"plans":plans,"source":list(dict.fromkeys(tuple(src) for src,_,_ in parts))}

out={"pov":[1759223135,1759223102],"source":{str(x):p["source"]["vectorSha256"] for x,p in pages.items()},
 "paths":[{"id":id,"row":row,"axis":make_axis(l),"lengthM":round(l.length,3),"widthMApprox":width} for id,row,l in routes],
 "connections":{"south":rr(current_s.coords[0]),"turn":rr(joint.coords[0]),"north":rr(current_n.coords[0]),"sourceGapNorthM":round(north.distance(end),4)},
 "roadAreaM2":round(new.area,3),"reusedAreaM2":round(total.intersection(old).area,3),"gravelAreaM2":round(gravel.area,3),
 "bounds":bounds,"cells":cells,"groups":groups}
(here/"loop.generated.json").write_text(json.dumps(out,separators=(",",":"))+"\n",encoding="utf-8")
print([(p["id"],p["lengthM"]) for p in out["paths"]],out["connections"],"road area",out["roadAreaM2"],"groups",list(groups),"cells",list(cells))
