"""Rebuild the the southwestern Vodoprovodnaya closure from the local MapToGame HTTP pages."""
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
old_houses = set(read("northwest-source-housing/housing.generated.json")["groups"]) | set(loop["groups"]) | set(link["groups"]) | set(east["groups"]) | set(west["groups"]) | set(lower["groups"]) | set(southwest["groups"]) | set(south["groups"])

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

source49 = list(road(21490,9901,49,"11853544").geoms)
source31 = list(road(21490,9900,31,"11853544").geoms)
source44 = road(21490,9901,44,"12000224")
turn42 = road(21490,9901,42,"20324953")
cap = Point(south["connections"]["northPageCap"])
a = min(source31,key=lambda p: Point(p.coords[0]).distance(cap))
assert Point(a.coords[0]).distance(cap) < .041
b0 = min(source49,key=lambda p: Point(p.coords[0]).distance(Point(a.coords[-1])))
c = road(21490,9901,40,"6539767",classes=("8",)).reverse()
connect_c = Point(c.coords[0])
assert b0.distance(connect_c) < .001
b = substring(b0,0,b0.project(connect_c))
connect_d = Point(c.coords[-1])
boundary = source44.intersection(turn42)
assert boundary.geom_type == "Point" and source44.distance(connect_d) < .001
d = substring(source44,source44.project(connect_d),source44.project(boundary))
assert mm(d.coords[-1]) == south["connections"]["southPriorT"]
route = [(21490,9900,31,"11853544",a),(21490,9901,49,"11853544",b),
         (21490,9901,40,"6539767",c),(21490,9901,44,"12000224",d)]
centerline = unary_union([line for *_,line in route])

# There is one pedestrian candidate, not two paths: both records publish
# the identical geometry. A fresh local read at both ends and midpoint
# (36m) had no downloaded or discovered stations. Retain the candidate
# reference without building an assumed paved, gravel, or dirt surface.
walk = road(21490,9900,18,"245340",classes=("7_pedestrian",))
walk_dupe = road(21490,9900,21,"12881662",classes=("10_pedestrian",))
assert walk.equals_exact(walk_dupe, .0001)
polev = road(21490,9900,29,"16164316")
assert a.distance(Point(walk.coords[0])) < .001 and polev.distance(Point(walk.coords[-1])) < .001

def section(line,dist,radius):
    p=line.interpolate(dist)
    x=line.interpolate(max(0,dist-.035))
    y=line.interpolate(min(line.length,dist+.035))
    dx,dz=y.x-x.x,y.y-x.y
    scale=radius/math.hypot(dx,dz)
    return [(p.x-dz*scale,p.y+dx*scale),(p.x+dz*scale,p.y-dx*scale)]

assert .039 < Point(a.coords[-1]).distance(Point(b.coords[0])) < .041
bridges=[Polygon([*section(a,a.length-.02,2),*section(b,.02,2)[::-1]])]

def cap_collar(line,first):
    cut=0 if first else line.length
    v=section(line,cut,2)
    inner=line.interpolate(.02 if first else line.length-.02)
    edge=line.interpolate(cut)
    dx,dz=edge.x-inner.x,edge.y-inner.y
    # Roll across both original 4cm page caps without editing their axes.
    stretch = 3.2 if first else 1
    return Polygon([(v[0][0]+stretch*dx,v[0][1]+stretch*dz),(v[1][0]+stretch*dx,v[1][1]+stretch*dz),
                    *(section(line,.035 if first else line.length-.035,2)[::-1])])
bridges.extend([cap_collar(a,True),cap_collar(d,False)])
width=4
full=unary_union(bridges+[line.buffer(width/2,cap_style="flat",join_style="mitre",mitre_limit=2) for *_,line in route])
assert full.geom_type=="Polygon"
old=unary_union([Polygon(t) for doc in (network,shoss,loop) for pack in doc["cells"].values()
                 for k,ts in pack.items() if k in {"road","walk","gravel","gravelShoulder"} for t in ts]+
                [Polygon(t) for doc in (link,east,west,lower,southwest,south) for ts in doc["cells"].values() for t in ts])
# The first collar must actually contact the preceding pavement footprint,
# and the final one must meet the previous branch at its native endpoint.
assert bridges[1].intersection(old).area > .035 and bridges[2].intersection(old).area > .035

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

groups = {}
for id, parts in sorted(found.items(), key=lambda entry: int(entry[0])):
    if id in old_houses or not any(name in {"urban-residential","urban-structure"} for _,_,name in parts): continue
    footprint = unary_union([q for _,q,_ in parts])
    x,z,X,Z = footprint.bounds
    cx,cz = (x+X)/2, (z+Z)/2
    if not (-182<cx<40 and 931<cz<1283 and centerline.distance(Point(cx,cz))<27 and footprint.area>20):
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
        "connections":{"fromOldCap":[mm(cap.coords[0]),mm(route[0][-1].coords[0])],
                       "midwayPageSeam":[mm(route[0][-1].coords[-1]),mm(route[1][-1].coords[0])],
                       "westernTurn":mm(connect_c.coords[0]),
                       "lowerBend":mm(connect_d.coords[0]),
                       "southPriorT":mm(boundary.coords[0])},
        "unbuiltWalkCandidate":{"tile":"15/21490/9900","rows":[18,21],"ids":["245340","12881662"],
                                "axis":[mm(p) for p in walk.coords],"lengthM":round(walk.length,3),
                                "surface":"unverified","geometryEmitted":False},
        "routeLengthM":round(centerline.length,3),"widthMNominal":width,"buildingClearanceM":clearance,
        "siteTrimAreaM2":round(obstructed.area,3),"reusedAreaM2":round(pavement.intersection(old).area,3),
        "roadAreaM2":round(new.area,3),"bounds":bounds,"cells":cells,"groups":groups}
(here/"link.generated.json").write_text(json.dumps(output,separators=(",",":"))+"\n",encoding="utf-8")
print("route", [p["lengthM"] for p in output["paths"]], "connections", output["connections"])
print("road", new.area, "trim", obstructed.area, "reuse", output["reusedAreaM2"],
      "groups", len(groups), "parts", sum(len(g["source"]) for g in groups.values()), "cells", list(cells))
