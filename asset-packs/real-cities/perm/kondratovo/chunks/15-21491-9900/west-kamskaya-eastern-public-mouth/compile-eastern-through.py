"""Compile the cartographic continuation of the Kamskaya approach to Garazhnaya."""
import json, math, sys
from collections import defaultdict
from pathlib import Path
from shapely import constrained_delaunay_triangles, get_parts, make_valid
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.geometry.polygon import orient
from shapely.ops import substring, transform, unary_union

here = Path(__file__).parent
base = Path(sys.argv[1])
pages = {(x,y):json.loads((base/f"{x}-{y}.json").read_text(encoding="utf-8-sig")) for x in (21490,21491) for y in (9900,9901)}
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

east=road(21490,9901,48,"3642942")
north=road(21490,9900,30,"3642942")
garazhnaya=road(21490,9900,23,"16102506",("7",))
entry=Point(east.coords[3])
dist_end=Point(north.coords[-1])
approach=LineString(list(east.coords)[3:])
archive_join=(Point(approach.coords[-1]),Point(north.coords[0]))
assert .0393<archive_join[0].distance(archive_join[1])<.04
join=garazhnaya.interpolate(garazhnaya.project(dist_end))
assert .18<join.distance(dist_end)<.19
width=3.65
ribbon=lambda l:l.buffer(width/2,cap_style="flat",join_style="mitre",mitre_limit=2)
oldmouth=json.loads((here/"link.generated.json").read_text(encoding="utf-8"))
assert entry.distance(Point(oldmouth["paths"][0]["axis"][-1]))<.001
bridge=ribbon(substring(approach,approach.length-.12,approach.length)).union(ribbon(substring(north,0,.12))).convex_hull
full=ribbon(approach).union(ribbon(north)).union(bridge)

# Keep the world pipeline's previous pavement coherent, including the
# already-authored mouth and Garazhnaya. Do not mask unrelated terrain.
road_keys={"road","walk","gravel","gravelShoulder"}
old=[];old_houses=set()
is_xy_triangle=lambda t:isinstance(t,list) and len(t)==3 and all(isinstance(v,list) and len(v)==2 and all(isinstance(k,(int,float)) for k in v) for v in t)
scene_box=box(*full.bounds)
for file in sorted(prev.rglob("*.generated.json")):
    if file.name=="eastern-through.generated.json":continue
    q=json.loads(file.read_text(encoding="utf-8"))
    if not isinstance(q,dict):continue
    if isinstance(q.get("groups"),dict):old_houses.update(q["groups"])
    own_cells=q.get("cells")
    if not isinstance(own_cells,dict):continue
    for cell in own_cells.values():
        sets=[cell] if isinstance(cell,list) else [ts for k,ts in cell.items() if k in road_keys]
        for ts in sets:
            for t in ts:
                if not is_xy_triangle(t):continue
                p=Polygon(t)
                if scene_box.intersects(p) and full.intersects(p):old.append(p)
old=unary_union(old)
found=defaultdict(list)
mask=[]
for page in pages.values():
    for q in page["features"]:
        s,attrs=q["source"],q["properties"]
        if q["geometry"]["type"] not in {"Polygon","MultiPolygon"} or s["layer"] not in {"building","hydro_a","water"}:continue
        poly=transform(metric,shape(q["geometry"]))
        if not poly.is_valid:poly=unary_union(polys(make_valid(poly)))
        if poly.is_empty or poly.area<=.0001:continue
        if poly.distance(full)<.22:
            mask.append(poly.buffer(.22))
        if s["layer"]=="building" and s.get("id"):
            found[str(s["id"])].append(([s["tile"],s["index"],s["partId"],attrs.get("height") or 0],poly,attrs.get("ft_type_name")))
walls_guard=unary_union(mask)
assert approach.intersection(walls_guard).length<.001 and north.intersection(walls_guard).length<.001
new=full.difference(unary_union([old,walls_guard]).buffer(.002))
assert new.area>1990
x,z,X,Z=new.bounds
cells,bounds={},{}
for i in range(math.floor(x/96),math.floor(X/96)+1):
    for j in range(math.floor(z/96),math.floor(Z/96)+1):
        q=new.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
        if q.area<=.001:continue
        owner=f"x{i}-z{j}"
        ts=triangles(q)
        if ts:
            bounds[owner],cells[owner]=mm(q.bounds),ts
packed=unary_union([Polygon(t) for ts in cells.values() for t in ts])
assert packed.intersection(old).area<1e-5
assert packed.intersection(walls_guard).area<1e-5
assert packed.union(old).buffer(.008).covers(approach) and packed.union(old).buffer(.008).covers(north)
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
    if not (min(approach.distance(Point(cx,cz)),north.distance(Point(cx,cz)))<24 and footprint.area>18):continue
    if id in old_houses or id in sw_owned:
        shared_excluded.append(id)
        continue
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

out={
 "source":{q["tile"]:q["source"]["vectorSha256"] for q in pages.values()},
 "paths":[{"tile":"15/21490/9901","row":48,"id":"3642942","axis":[mm(p) for p in approach.coords],"lengthM":round(approach.length,3),"previewWidthM":width},
          {"tile":"15/21490/9900","row":30,"id":"3642942","axis":[mm(p) for p in north.coords],"lengthM":round(north.length,3),"previewWidthM":width}],
 "connections":{"existingMouth":mm(entry.coords[0]),"sourceSeamEnds":[mm(p.coords[0]) for p in archive_join],
                "sourceSeamGapM":round(archive_join[0].distance(archive_join[1]),6),
                "garazhnayaId":"16102506","garazhnayaSourceEnd":mm(dist_end.coords[0]),"garazhnayaAxisContact":mm(join.coords[0]),
                "garazhnayaOffsetM":round(dist_end.distance(join),6)},
 "roadAreaM2":round(packed.area,3),"sharedOwnersExcluded":shared_excluded,"bounds":bounds,"cells":cells,"groups":groups
}
(here/"eastern-through.generated.json").write_text(json.dumps(out,separators=(",",":"))+"\n",encoding="utf-8")
print("Road",sum(v["lengthM"] for v in out["paths"]),"m",out["roadAreaM2"],"m2",len(groups),"groups",len(cells),"cells")
