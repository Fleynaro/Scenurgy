"""Rebuild the lower western Polevaya loop from the local MapToGame HTTP pages."""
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
old_houses = set(read("northwest-source-housing/housing.generated.json")["groups"]) | set(loop["groups"]) | set(link["groups"]) | set(east["groups"]) | set(west["groups"])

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

def road(x, y, row, id):
    f = next(f for f in pages[(x,y)]["features"] if f["source"]["index"] == row)
    assert f["source"]["layer"] == "road" and str(f["source"]["id"]) == id
    assert f["properties"]["class"] == "7" and f["properties"]["z_level"] == 0
    return transform(metric, shape(f["geometry"]))

polev = road(21490,9900,29,"16164316")
prior_turn = road(21490,9900,27,"20324948")
turn = road(21490,9900,28,"3642936")
start = polev.intersection(prior_turn)
west_joint = polev.intersection(turn)
assert start.geom_type == "Point" and west_joint.geom_type == "Point"
assert mm(start.coords[0]) == west["connections"]["westT"]
a = substring(polev,polev.project(start),polev.project(west_joint))
b = substring(turn,turn.project(west_joint),0)
c = road(21490,9901,43,"3642936").reverse()
d_parts = list(road(21490,9901,49,"11853544").geoms)
e_parts = list(road(21491,9901,116,"11853544").geoms)
vod_old = Point(road(21491,9901,114,"20324948").coords[0])
assert mm(vod_old.coords[0]) == west["connections"]["vodoprovodnayaWestT"]
vod_branch = Point(c.coords[-1])
d_piece = min(d_parts,key=lambda piece: piece.distance(vod_branch))
e_piece = min(e_parts,key=lambda piece: piece.distance(vod_old))
snap = d_piece.interpolate(d_piece.project(vod_branch))
assert vod_branch.distance(snap) < .080
assert e_piece.distance(vod_old) < .001
d = substring(d_piece,d_piece.project(snap),0)
e = substring(e_piece,e_piece.length,e_piece.project(vod_old))
route = [(21490,9900,29,"16164316",a),(21490,9900,28,"3642936",b),
         (21490,9901,43,"3642936",c),(21490,9901,49,"11853544",d),
         (21491,9901,116,"11853544",e)]
centerline = unary_union([line for *_,line in route])

# Preserve the original axes even for the perpendicular 80mm T alignment
# difference. Only the road polygons join. Stitch the independent page caps
# by bridging their rounded 4cm gap as a tiny cross-section quadrilateral.
def section(line,dist,radius):
    p=line.interpolate(dist)
    x=line.interpolate(max(0,dist-.035))
    y=line.interpolate(min(line.length,dist+.035))
    dx,dz=y.x-x.x,y.y-x.y
    scale=radius/math.hypot(dx,dz)
    return [(p.x-dz*scale,p.y+dx*scale),(p.x+dz*scale,p.y-dx*scale)]

seam_pairs=((b,c),(d,e))
bridges=[]
for x,y in seam_pairs:
    gap=Point(x.coords[-1]).distance(Point(y.coords[0]))
    assert 0<gap<.041
    bridges.append(Polygon([*section(x,x.length-.02,2),*section(y,.02,2)[::-1]]))

def old_contact(line,to_end):
    cut=line.length if to_end else 0
    v=section(line,cut,2)
    inner=line.interpolate(line.length-.02 if to_end else .02)
    edge=line.interpolate(cut)
    dx,dz=edge.x-inner.x,edge.y-inner.y
    return Polygon([(v[0][0]+dx,v[0][1]+dz),(v[1][0]+dx,v[1][1]+dz),
                    *(section(line,line.length-.035 if to_end else .035,2)[::-1])])
bridges.extend([old_contact(a,False),old_contact(e,True)])
width=4
full=unary_union(bridges+[line.buffer(width/2,cap_style="flat",join_style="mitre",mitre_limit=2) for *_,line in route])
assert full.geom_type=="Polygon"
old=unary_union([Polygon(t) for doc in (network,shoss,loop) for pack in doc["cells"].values()
                 for k,ts in pack.items() if k in {"road","walk","gravel","gravelShoulder"} for t in ts]+
                [Polygon(t) for doc in (link,east,west) for ts in doc["cells"].values() for t in ts])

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
    if not (17<cx<291 and 1094<cz<1402 and centerline.distance(Point(cx,cz))<27 and footprint.area>20):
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
        "connections":{"polevayaPriorT":mm(start.coords[0]),"lowerWestT":mm(west_joint.coords[0]),
                       "lowerVodoprovodnaya":[mm(vod_branch.coords[0]),mm(snap.coords[0])],
                       "lowerVodoprovodnayaGapM":round(vod_branch.distance(snap),4),
                       "vodoprovodnayaPriorT":mm(vod_old.coords[0]),
                       "tileSeams":[[mm(x.coords[-1]),mm(y.coords[0])] for x,y in seam_pairs]},
        "routeLengthM":round(centerline.length,3),"widthMNominal":width,"buildingClearanceM":clearance,
        "siteTrimAreaM2":round(obstructed.area,3),"reusedAreaM2":round(pavement.intersection(old).area,3),
        "roadAreaM2":round(new.area,3),"bounds":bounds,"cells":cells,"groups":groups}
(here/"link.generated.json").write_text(json.dumps(output,separators=(",",":"))+"\n",encoding="utf-8")
print("route", [p["lengthM"] for p in output["paths"]], "connections", output["connections"])
print("road", new.area, "trim", obstructed.area, "reuse", output["reusedAreaM2"],
      "groups", len(groups), "parts", sum(len(g["source"]) for g in groups.values()), "cells", list(cells))
