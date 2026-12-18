"""Rebuild the the southern continuation into Zelyonaya from the local MapToGame HTTP pages."""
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
old_houses = set(read("northwest-source-housing/housing.generated.json")["groups"]) | set(loop["groups"]) | set(link["groups"]) | set(east["groups"]) | set(west["groups"]) | set(lower["groups"]) | set(southwest["groups"]) | set(south["groups"]) | set(closure["groups"]) | set(sirenevaya["groups"]) | set(zemlyanichnaya["groups"])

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

source49=list(road(21490,9901,49,"11853544").geoms)
source116=list(road(21491,9901,116,"11853544").geoms)
start=Point(road(21490,9901,36,"3642939").coords[0])
assert mm(start.coords[0])==zemlyanichnaya["connections"]["zemlyanichnayaT"]
south_axis=min(source49,key=lambda p: p.distance(start))
a=substring(south_axis,south_axis.project(start),south_axis.length)
stop=Point(source116[0].coords[3])
b=min(source116,key=lambda p: Point(p.coords[0]).distance(Point(a.coords[-1])))
assert stop.distance(Point(b.coords[-1]))<.001
gap=Point(a.coords[-1]).distance(Point(b.coords[0]))
assert .039 < gap < .041

# The label covers only the final segment of this multipart road ID.
label=next(f for f in pages[(21491,9901)]["features"] if f["source"]["index"]==106)
assert label["source"]["layer"]=="road_label" and str(label["source"]["id"])=="446442"
label_axis=transform(metric,shape(label["geometry"]))
assert b.buffer(.003).covers(label_axis)

route=[(21490,9901,49,"11853544",a),(21491,9901,116,"11853544",b)]
centerline=unary_union([line for *_,line in route])

# Here both halves have the very same source ID and a 4cm page gap.
# Join their paved caps only; no deck, side road, or link to #38 is inferred.
def section(line,dist,radius):
    p=line.interpolate(dist)
    x=line.interpolate(max(0,dist-.035))
    y=line.interpolate(min(line.length,dist+.035))
    dx,dz=y.x-x.x,y.y-x.y
    scale=radius/math.hypot(dx,dz)
    return [(p.x-dz*scale,p.y+dx*scale),(p.x+dz*scale,p.y-dx*scale)]

def cap_collar(line,first):
    cut=0 if first else line.length
    v=section(line,cut,2)
    inner=line.interpolate(.02 if first else line.length-.02)
    edge=line.interpolate(cut)
    dx,dz=edge.x-inner.x,edge.y-inner.y
    return Polygon([(v[0][0]+dx,v[0][1]+dz),(v[1][0]+dx,v[1][1]+dz),
                    *(section(line,.035 if first else line.length-.035,2)[::-1])])
seam=Polygon([*section(a,a.length-.02,2),*section(b,.02,2)[::-1]])
width=4
full=unary_union([seam,cap_collar(a,True),cap_collar(b,False)]+
                [line.buffer(width/2,cap_style="flat",join_style="mitre",mitre_limit=2) for *_,line in route])
assert full.geom_type=="Polygon"
old=unary_union([Polygon(t) for doc in (network,shoss,loop) for pack in doc["cells"].values()
                 for k,ts in pack.items() if k in {"road","walk","gravel","gravelShoulder"} for t in ts]+
                [Polygon(t) for doc in (link,east,west,lower,southwest,south,closure,sirenevaya,zemlyanichnaya) for ts in doc["cells"].values() for t in ts])
assert all(full.intersection(old).intersection(p.buffer(2.2)).area>.035 for p in (start,stop))

found = defaultdict(list)
for page in pages.values():
    for f in page["features"]:
        s, props = f["source"], f["properties"]
        if s["layer"] != "building" or not s.get("id") or f["geometry"]["type"] not in {"Polygon","MultiPolygon"}:
            continue
        q = transform(metric, shape(f["geometry"]))
        if not q.is_valid:
            q = unary_union(polys(make_valid(q)))
        if not q.is_empty and q.area > .0001:
            found[str(s["id"])].append(([s["tile"], s["index"], s["partId"], props.get("height") or 0], q, props.get("ft_type_name")))

# Leave original volumes fixed, rather than having a generic 6.7m street run
# through the native building shells. Only the provisional new road edge is
# clipped; even wherever it narrows both centerlines and old pavement survive.
clearance = .22
walls_guard = unary_union([q.buffer(clearance) for pp in found.values() for _,q,_ in pp if full.distance(q) < clearance])
obstructed = full.intersection(walls_guard)
assert obstructed.area > .3 and centerline.intersection(walls_guard).length < .001
pavement = full.difference(walls_guard)
assert pavement.geom_type == "Polygon" and pavement.intersection(walls_guard).area < .001
new = pavement.difference(old)
assert pavement.intersection(old).area > .04
assert old.union(pavement).buffer(.003).covers(centerline)
x, z, X, Z = new.bounds
cells, bounds = {}, {}
for i in range(math.floor(x/96), math.floor(X/96)+1):
    for j in range(math.floor(z/96), math.floor(Z/96)+1):
        part = new.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
        if part.area < .001: continue
        name = f"x{i}-z{j}"
        bounds[name], cells[name] = mm(part.bounds), triangles(part)

# Southwest already owns part of the eastern frontage; consult its live
# asset pack owner list before compiling an envelope in this package.
sw_registry = (prev.parent/"15-21491-9901"/"southwest-mid-archive"/"cells.ts").read_text(encoding="utf-8-sig")
sw_index = json.loads(sw_registry.split("export const southwestMidOwnerCells",1)[1].split("=",1)[1].split(";",1)[0])
sw_owned = {id for ids in sw_index.values() for id in ids}
shared_excluded = []
groups = {}
for id, parts in sorted(found.items(), key=lambda entry: int(entry[0])):
    if id in old_houses or not any(name in {"urban-residential","urban-structure"} for _,_,name in parts): continue
    footprint = unary_union([q for _,q,_ in parts])
    x,z,X,Z = footprint.bounds
    cx,cz = (x+X)/2, (z+Z)/2
    if not (167<cx<361 and 957<cz<1204 and centerline.distance(Point(cx,cz))<27 and footprint.area>20):
        continue
    if id in sw_owned:
        shared_excluded.append(id)
        continue
    known = defaultdict(list)
    for src,q,_ in parts: known[src[-1]].append(q)
    heights = sorted(v for v in known if v > 0)
    walls, tops, plans = [], [], []
    for i, h in enumerate(heights):
        low = heights[i-1] if i > 0 else 0
        solid = unary_union([p for v,ls in known.items() if v>=h for p in ls])
        upper = unary_union([p for v,ls in known.items() if v>h for p in ls])
        for p in polys(solid):
            o = orient(p, 1)
            for ring in [o.exterior, *o.interiors]:
                for a,b in zip(ring.coords, list(ring.coords)[1:]):
                    if mm(a) != mm(b): walls.append([low,h,*mm(a),*mm(b)])
        tops.extend([h, *sum(t, [])] for t in triangles(solid.difference(upper)))
    unknown = unary_union(known.get(0, [])).difference(unary_union([p for v,ls in known.items() if v>0 for p in ls]))
    plans.extend(sum(t, []) for t in triangles(unknown))
    groups[id] = {"bounds":mm(footprint.bounds), "owner":f"x{math.floor(cx/96)}-z{math.floor(cz/96)}",
                  "walls":walls,"tops":tops,"plans":plans,"source":list(dict.fromkeys(tuple(src) for src,_,_ in parts))}

output={"source":{p["tile"]:p["source"]["vectorSha256"] for p in pages.values()},
        "paths":[{"tile":f"15/{x}/{y}","row":row,"id":id,"lengthM":round(l.length,3),"axis":[mm(p) for p in l.coords]}
                  for x,y,row,id,l in route],
        "streetLabel":{"tile":"15/21491/9901","row":106,"id":"446442","name":label["properties"]["name_no_street"],
                       "from":mm(label_axis.coords[-1]),"to":mm(label_axis.coords[0]),"lengthM":round(label_axis.length,3)},
        "connections":{"zemlyanichnayaT":mm(start.coords[0]),
                       "sameIdPageSeam":[mm(route[0][-1].coords[-1]),mm(route[1][-1].coords[0])],
                       "sameIdPageGapM":round(gap,6),"previousEastT":mm(stop.coords[0])},
        "sharedOwnersExcluded":shared_excluded,"routeLengthM":round(centerline.length,3),"widthMNominal":width,"buildingClearanceM":clearance,
        "siteTrimAreaM2":round(obstructed.area,3),"reusedAreaM2":round(pavement.intersection(old).area,3),
        "roadAreaM2":round(new.area,3),"bounds":bounds,"cells":cells,"groups":groups}
(here/"link.generated.json").write_text(json.dumps(output,separators=(",",":"))+"\n",encoding="utf-8")
print("route", [p["lengthM"] for p in output["paths"]], "connections", output["connections"])
print("road", new.area, "trim", obstructed.area, "reuse", output["reusedAreaM2"],
      "groups", len(groups), "parts", sum(len(g["source"]) for g in groups.values()), "cells", list(cells))
