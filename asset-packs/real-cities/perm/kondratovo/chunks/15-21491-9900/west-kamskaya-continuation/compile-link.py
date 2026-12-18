"""Rebuild the southbound west Kamskaya continuation from MapToGame HTTP pages."""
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
read = lambda name: json.loads((prev/name).read_text(encoding="utf-8"))
network = read("northwest-public-branches/network.generated.json")
shoss = read("shosseynaya-public-network/network.generated.json")
loop = read("west-detstva-loop/loop.generated.json")
link = read("detstva-berezovaya-link/link.generated.json")
east = read("polevaya-detstva-vodoprovodnaya/link.generated.json")
west = read("polevaya-west-survey-loop/link.generated.json")
lower = read("polevaya-lower-west-loop/link.generated.json")
southwest = read("polevaya-southwest-loop/link.generated.json")
south = read("vodoprovodnaya-south-branch/link.generated.json")
closure = read("vodoprovodnaya-southwest-loop/link.generated.json")
sirenevaya = read("sirenevaya-narodnaya-link/link.generated.json")
zemlyanichnaya = read("zemlyanichnaya-source-link/link.generated.json")
zelyonaya = read("zelyonaya-source-continuation/link.generated.json")
vesenniy = read("vesenniy-source-lane/link.generated.json")
old_houses = set(read("northwest-source-housing/housing.generated.json")["groups"]) | set(loop["groups"]) | set(link["groups"]) | set(east["groups"]) | set(west["groups"]) | set(lower["groups"]) | set(southwest["groups"]) | set(south["groups"]) | set(closure["groups"]) | set(sirenevaya["groups"]) | set(zemlyanichnaya["groups"]) | set(zelyonaya["groups"]) | set(vesenniy["groups"])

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

kama=road(21490,9901,79,"13565979",("6",))
old_kama=road(21490,9900,33,"13565979",("6",))
start=Point(kama.coords[0])
old_end=Point(old_kama.coords[-1])
gap=start.distance(old_end)
assert .039<gap<.041
end=Point(kama.coords[-1])
assert end.distance(Point(101.213,588.397))<.001
kama_label=next(f for f in pages[(21490,9901)]["features"] if f["source"]["index"]==30)
assert kama_label["source"]["layer"]=="road_label" and str(kama_label["source"]["id"])=="899467"
assert transform(metric,shape(kama_label["geometry"])).buffer(.009).covers(kama)

joins=[]
for row,id in [(45,"12000262"),(46,"3642975"),(48,"3642942"),(67,"3619079"),(70,"3497149"),(72,"11853992"),(76,"12000256")]:
    branch=road(21490,9901,row,id)
    if row==76:
        assert .001<branch.distance(kama)<.003
        near=min([Point(branch.coords[i]) for i in [0,-1]],key=kama.distance)
        axis_q=kama.interpolate(kama.project(near))
        joins.append({"row":row,"id":id,"anchor":mm(axis_q.coords[0]),"branchCap":mm(near.coords[0]),"gapM":round(near.distance(axis_q),6)})
        continue
    crossing=kama.intersection(branch)
    assert crossing.geom_type=="Point"
    joins.append({"row":row,"id":id,"anchor":mm(crossing.coords[0]),"gapM":0})

northern=read("vodoprovodnaya-north-continuation/link.generated.json")
izum=read("izumrudnaya-source-lane/link.generated.json")
garage=read("garazhnaya-kamskaya-link/link.generated.json")
old_houses|=set(izum["groups"])|set(garage["groups"])
width=8.5
ribbon=lambda axis:axis.buffer(width/2,cap_style="flat",join_style="mitre",mitre_limit=2)
new_ribbon=ribbon(kama)
# Bridge only the real 40mm clipping gap between the full matching road cross
# sections. For the cap geometry sample 10 cm of either side's native axis,
# never interpolate or relocate any portion of the archived centerline.
old_cap=ribbon(substring(old_kama,old_kama.length-.10,old_kama.length))
new_cap=ribbon(substring(kama,0,.10))
seam_cap=old_cap.union(new_cap).convex_hull
full=new_ribbon.union(seam_cap)
assert full.geom_type=="Polygon" and full.buffer(.003).covers(kama)
old=unary_union([Polygon(t) for doc in (network,shoss,loop) for pack in doc["cells"].values()
                 for k,ts in pack.items() if k in {"road","walk","gravel","gravelShoulder"} for t in ts]+
                [Polygon(t) for doc in (link,east,west,lower,southwest,south,closure,sirenevaya,zemlyanichnaya,zelyonaya,vesenniy,izum,northern,garage) for ts in doc["cells"].values() for t in ts])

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
assert kama.intersection(walls_guard).length<.001
road_shape=full.difference(walls_guard)
prior_contact=road_shape.intersection(old)
assert prior_contact.area>.2 and prior_contact.distance(old_end)<.002
new=unary_union([p for p in polys(road_shape.difference(old)) if p.area>.001])
assert new.intersection(old).area<.001 and new.union(old).buffer(.003).covers(kama)
assert new.union(old).buffer(.003).covers(LineString([old_end,start]))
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
    if not (-420<cx<134 and 557<cz<1260 and kama.distance(Point(cx,cz))<30 and footprint.area>18):continue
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

out={"source":{q["tile"]:q["source"]["vectorSha256"] for q in pages.values()},
     "paths":[{"tile":"15/21490/9901","row":79,"id":"13565979","axis":[mm(p) for p in kama.coords],"lengthM":round(kama.length,3),"widthMNominal":width}],
     "labels":[{"tile":"15/21490/9901","row":30,"id":"899467","name":kama_label["properties"]["name_no_street"]}],
     "connections":{"priorNorthCap":mm(old_end.coords[0]),"southTileStart":mm(start.coords[0]),"capGapM":round(gap,6),
                    "southTileEnd":mm(end.coords[0]),"existingPavementOverlapM2":round(prior_contact.area,3),
                    "overlapWithBuildingsTrimM2":round(obstructed.area,3),"junctionCandidatesNotDrawn":joins},
     "roadAreaM2":round(new.area,3),"sharedOwnersExcluded":shared_excluded,"bounds":bounds,"cells":cells,"groups":groups}
(here/"link.generated.json").write_text(json.dumps(out,separators=(",",":"))+"\n",encoding="utf-8")
print("audit",out["connections"],out["roadAreaM2"],"groups",len(groups),"parts",sum(len(b["source"]) for b in groups.values()),"plans",sum(len(b["plans"])+len(b["tops"]) for b in groups.values()),"paths",[(q["id"],q["lengthM"]) for q in out["paths"]],"cells",list(cells),sum(map(len,cells.values())))
print("ids","|".join(groups),"excluded",shared_excluded)
