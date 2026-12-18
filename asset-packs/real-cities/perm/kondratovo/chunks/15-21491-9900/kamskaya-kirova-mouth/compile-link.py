"""Compile the signed public Kirova approach seen from west Kamskaya from MapToGame HTTP pages."""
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

north=road(21490,9901,72,"11853992")
below=road(21490,9902,148,"11853992")
kama=road(21490,9901,79,"13565979",("6",))
# The wide street view reaches past the native sheet boundary, not the next
# T. The short signed continuation stops at the last unambiguous vertex.
south=LineString(list(below.coords)[-2:])
seamA=Point(north.coords[0])
seamB=Point(south.coords[-1])
entry=Point(north.coords[-1])
actual_t=north.intersection(kama)
assert .039<seamA.distance(seamB)<.041
assert .031<entry.distance(kama)<.04 and actual_t.geom_type=="Point"
assert Point(south.coords[0]).distance(Point(1.877,581.374))<.001
for tile,row,q in [(9901,26,north),(9902,98,south)]:
    f=next(f for f in pages[(21490,tile)]["features"] if f["source"]["index"]==row)
    assert f["source"]["layer"]=="road_label" and f["source"]["id"]=="7170"
    assert transform(metric,shape(f["geometry"])).buffer(.001).covers(q)
axis=unary_union([north,south])
surface_width=6.0  # representative drawing width; the native centerline is exact
ribbon=lambda p:p.buffer(surface_width/2,cap_style="flat",join_style="mitre",mitre_limit=2)
cap=unary_union([ribbon(substring(north,0,.1)),ribbon(substring(south,south.length-.1,south.length))]).convex_hull
full=unary_union([ribbon(north),ribbon(south),cap])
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
assert prior_contact.area>5 and prior_contact.distance(actual_t)<.002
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
    if not (-19<cx<105 and 555<cz<654 and axis.distance(Point(cx,cz))<27 and footprint.area>18):continue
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

out={"source":{f"15/21490/{y}":pages[(21490,y)]["source"]["vectorSha256"] for y in (9901,9902)},
 "paths":[{"tile":f"15/21490/{y}","row":i,"id":"11853992","axis":[mm(p) for p in line.coords],"lengthM":round(line.length,3),"widthMNominal":surface_width} for y,i,line in [(9901,72,north),(9902,148,south)]],
 "observations":{"mouthRefs":[1759222534,1759222537,1759222530],"nextJunction":"not-confirmed-not-built","streetLabel":"7170"},
 "connections":{"archiveMouth":mm(entry.coords[0]),"kamskayaAxisCrossing":mm(actual_t.coords[0]),"seamA":mm(seamA.coords[0]),"seamB":mm(seamB.coords[0]),"seamGapM":round(seamA.distance(seamB),6),"lastVisibleSourcePoint":mm(south.coords[0]),"existingPavementOverlapM2":round(prior_contact.area,3),"buildingsTrimM2":round(obstructed.area,3)},
 "roadAreaM2":round(new.area,3),"sharedOwnersExcluded":shared_excluded,"bounds":bounds,"cells":cells,"groups":groups}
(here/"link.generated.json").write_text(json.dumps(out,separators=(",",":"))+"\n",encoding="utf-8")
print("audit",out["connections"],out["roadAreaM2"],"groups",len(groups),"parts",sum(len(b["source"]) for b in groups.values()),"plans",sum(len(b["plans"])+len(b["tops"]) for b in groups.values()),"paths",[(q["id"],q["lengthM"]) for q in out["paths"]],"cells",list(cells),sum(map(len,cells.values())))
print("ids","|".join(groups),"excluded",shared_excluded)
