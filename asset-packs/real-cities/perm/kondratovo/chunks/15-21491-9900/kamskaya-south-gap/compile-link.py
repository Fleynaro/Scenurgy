"""Compile the exact omitted public Kamskaya axis up to the existing district from MapToGame HTTP pages."""
import json, math, sys
from collections import defaultdict
from pathlib import Path
from shapely import constrained_delaunay_triangles, get_parts, make_valid
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.geometry.polygon import orient
from shapely.ops import substring, transform, unary_union

here = Path(__file__).parent
base = Path(sys.argv[1])
pages = {(x,y):json.loads((base/f"{x}-{y}.json").read_text(encoding="utf-8-sig")) for x in (21490,21491) for y in (9900,9901,9902)}
prev = here.parent

def ecef(lon, lat):
    lo, la = map(math.radians, (lon, lat))
    s, c = math.sin(la), math.cos(la)
    n = 6378137 / math.sqrt(1 - .0066943799901413165*s*s)
    return n*c*math.cos(lo), n*c*math.sin(lo), n*(1-.0066943799901413165)*s

origin = ecef(56.103061, 57.977484)
lo, la = map(math.radians, (56.103061, 57.977484))

def metric(x, y):
    dx, dy, dz = [v-o for v, o in zip(ecef(x, y), origin)]
    return -math.sin(lo)*dx+math.cos(lo)*dy, -math.sin(la)*(math.cos(lo)*dx+math.sin(lo)*dy)+math.cos(la)*dz

def mm(point): return [round(float(c), 3) for c in point]
def polys(g): return [p for p in get_parts(g) if p.geom_type == "Polygon"]

def triangles(g):
    output = []
    for p in polys(g):
        for t in get_parts(constrained_delaunay_triangles(p)):
            vs = [mm(v) for v in list(t.exterior.coords)[:3]]
            if len(set(map(tuple, vs))) == 3:
                output.append(vs)
    return output

def road(x, y, row, id, classes=("7",)):
    f = next(f for f in pages[(x,y)]["features"] if f["source"]["index"] == row)
    assert f["source"]["layer"] == "road" and str(f["source"]["id"]) == id
    assert f["properties"]["class"] in classes and f["properties"]["z_level"] == 0
    return transform(metric, shape(f["geometry"]))

before=road(21490,9901,79,"13565979",("6",))
source=road(21490,9902,165,"13565979",("6",))
region=json.loads((prev.parent/"15-21490-9902"/"archive-inventory.json").read_text(encoding="utf-8"))
archived=next(q for q in region["streets"] if q["id"]=="13565979" and q["kind"]=="road")
start=Point(source.coords[0])
old_end=Point(before.coords[-1])
WGSgap=start.distance(old_end)
assert .039<WGSgap<.041
below=LineString(tuple(p/100 for p in v) for v in archived["lines"][0])
target=Point(below.coords[0])
rem=source.project(target)
actual=source.interpolate(rem)
assert actual.distance(target)<.02
axis=substring(source,0,rem)
width=8.5
old_width=7.4
def ribbon(q,w):
    return q.buffer(w/2,cap_style="flat",join_style="mitre",mitre_limit=2)
def side(q,point,w):
    a,b=q
    dx,dz=b[0]-a[0],b[1]-a[1]
    l=math.hypot(dx,dz)
    u,v=-dz*w/(2*l),dx*w/(2*l)
    return [(point[0]+u,point[1]+v),(point[0]-u,point[1]-v)]
core=substring(axis,0,axis.length-12)
tail=substring(axis,axis.length-12,axis.length)
A,B=side(list(tail.coords)[:2],tail.coords[0],width)
C,D=side(list(below.coords)[:2],below.coords[0],old_width)
link=Polygon([A,B,D,C])
cap=unary_union([ribbon(substring(before,before.length-.1,before.length),width),ribbon(substring(axis,0,.1),width)]).convex_hull
full=unary_union([ribbon(core,width),link,cap]).buffer(0)
assert full.geom_type=="Polygon" and full.buffer(.003).covers(axis)
# Read existing coverage dynamically within this northwest archive, excluding
# our own generated data. Unit-sized surface triples are the only pavement
# receipts; crosses, props and unlike data formats are not geometry masks.
road_keys={"road","walk","gravel","gravelShoulder"}
old=[];old_houses=set()
is_xy_triangle=lambda t:isinstance(t,list) and len(t)==3 and all(isinstance(v,list) and len(v)==2 and all(isinstance(k,(int,float)) for k in v) for v in t)
for file in sorted(prev.rglob("*.generated.json")):
    if file.parent==here:continue
    q=json.loads(file.read_text(encoding="utf-8"))
    if not isinstance(q,dict):continue
    if isinstance(q.get("groups"),dict):old_houses.update(q["groups"])
    if not isinstance(q.get("cells"),dict):continue
    for cell in q["cells"].values():
        sets=[cell] if isinstance(cell,list) else [ts for k,ts in cell.items() if k in road_keys]
        for ts in sets:
            for t in ts:
                if is_xy_triangle(t):
                    p=Polygon(t)
                    if p.intersects(full):old.append(p)
lower=json.loads((prev.parent/"15-21491-9902"/"lower-vodoprovodnaya-court"/"court.generated.json").read_text(encoding="utf-8"))
old.extend(Polygon(t) for cell in lower["cells"].values() for t in cell["road"])
# The existing signed base section wins at the join and stays in its legacy
# renderer. Its exact near edge is collinear with the new transition cap.
old.append(ribbon(below,old_width))
for f in region["buildings"]:
    old_houses.add(str(f["id"]))
old=unary_union(old)

found=defaultdict(list)
for page in pages.values():
    for q in page["features"]:
        s,attrs=q["source"],q["properties"]
        if q["geometry"]["type"] not in {"Polygon","MultiPolygon"}:continue
        if s["layer"] not in {"building","hydro_a","water"}:continue
        poly=transform(metric,shape(q["geometry"]))
        if not poly.is_valid:poly=unary_union(polys(make_valid(poly)))
        if poly.is_empty or poly.area<=.0001:continue
        if s["layer"] in {"hydro_a","water"}:
            assert poly.intersection(full).area<.001 # Never invent a bridge.
            continue
        if s.get("id"):
            found[str(s["id"])].append(([s["tile"],s["index"],s["partId"],attrs.get("height") or 0],poly,attrs.get("ft_type_name")))

clearance=.22
walls_guard=unary_union([q.buffer(clearance) for pp in found.values() for _,q,_ in pp if full.distance(q)<clearance])
obstructed=full.intersection(walls_guard)
assert axis.intersection(walls_guard).length<.001
road_shape=full.difference(walls_guard)
prior_contact=road_shape.intersection(old)
assert prior_contact.area>1 and prior_contact.distance(old_end)<.002
new=unary_union([p for p in polys(road_shape.difference(old)) if p.area>.001])
assert new.intersection(old).area<.001 and new.union(old).buffer(.003).covers(axis)
x,z,X,Z=new.bounds
cells,bounds={},{}
for i in range(math.floor(x/96),math.floor(X/96)+1):
    for j in range(math.floor(z/96),math.floor(Z/96)+1):
        q=new.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
        if q.area<=.001:continue
        owner=f"x{i}-z{j}"
        bounds[owner],cells[owner]=mm(q.bounds),triangles(q)

sw_registry=(prev.parent/"15-21491-9901"/"southwest-mid-archive"/"cells.ts").read_text(encoding="utf-8-sig")
sw_index=json.loads(sw_registry.split("export const southwestMidOwnerCells",1)[1].split("=",1)[1].split(";",1)[0])
sw_owned={id for ids in sw_index.values() for id in ids}
shared_excluded=[]
groups={}
for id,parts in sorted(found.items(),key=lambda entry:int(entry[0])):
    if not any(name in {"urban-residential","urban-structure","urban-public","urban-shopping"} for _,_,name in parts):continue
    footprint=unary_union([q for _,q,_ in parts])
    x,z,X,Z=footprint.bounds
    cx,cz=(x+X)/2,(z+Z)/2
    if not (68<cx<265 and 228<cz<593 and axis.distance(Point(cx,cz))<25 and footprint.area>18):continue
    if id in old_houses or id in sw_owned:
        shared_excluded.append(id)
        continue
    assert all(src[0] in {"15/21490/9901","15/21490/9902"} for src,_,_ in parts)
    known=defaultdict(list)
    for src,q,_ in parts:known[src[-1]].append(q)
    hs=sorted(v for v in known if v>0)
    walls,tops,plans=[],[],[]
    for i,h in enumerate(hs):
        low=hs[i-1] if i>0 else 0
        solid=unary_union([p for v,ls in known.items() for p in ls if v>=h])
        upper=unary_union([p for v,ls in known.items() for p in ls if v>h])
        for p in polys(solid):
            o=orient(p,1)
            for ring in [o.exterior,*o.interiors]:
                for a,b in zip(ring.coords,list(ring.coords)[1:]):
                    if mm(a)!=mm(b):walls.append([low,h,*mm(a),*mm(b)])
        tops.extend([h,*sum(t,[])] for t in triangles(solid.difference(upper)))
    unknown=unary_union(known.get(0,[])).difference(unary_union([p for v,ls in known.items() if v>0 for p in ls]))
    plans.extend(sum(t,[]) for t in triangles(unknown))
    groups[id]={"bounds":mm(footprint.bounds),"owner":f"x{math.floor(cx/96)}-z{math.floor(cz/96)}",
                "walls":walls,"tops":tops,"plans":plans,"source":list(dict.fromkeys(tuple(src) for src,_,_ in parts))}

out={"source":{"15/21490/9901":pages[(21490,9901)]["source"]["vectorSha256"],"15/21490/9902":pages[(21490,9902)]["source"]["vectorSha256"]},
 "paths":[{"tile":"15/21490/9902","row":165,"id":"13565979","axis":[mm(p) for p in axis.coords],"lengthM":round(axis.length,3),"widthMNominal":width}],
 "observations":{"stations":[1759222526,1759222514,1759222499,1759222475],"eastBranchReconstruction":"existing-not-duplicated"},
 "connections":{"seamNorth":mm(old_end.coords[0]),"seamSouth":mm(start.coords[0]),"seamGapM":round(WGSgap,6),"oldDistrictStart":mm(target.coords[0]),"newAxisEnd":mm(axis.coords[-1]),"districtProjectionM":round(actual.distance(target),6),"existingPavementOverlapM2":round(prior_contact.area,3),"buildingsTrimM2":round(obstructed.area,3),"endWidthM":old_width},
 "roadAreaM2":round(new.area,3),"sharedOwnersExcluded":shared_excluded,"bounds":bounds,"cells":cells,"groups":groups}
(here/"link.generated.json").write_text(json.dumps(out,separators=(",",":"))+"\n",encoding="utf-8")
print("audit",out["connections"],out["roadAreaM2"],"groups",len(groups),"parts",sum(len(b["source"]) for b in groups.values()),"plans",sum(len(b["plans"])+len(b["tops"]) for b in groups.values()),"paths",[(q["id"],q["lengthM"]) for q in out["paths"]],"cells",list(cells),sum(map(len,cells.values())))
print("ids","|".join(groups),"excluded",shared_excluded)
