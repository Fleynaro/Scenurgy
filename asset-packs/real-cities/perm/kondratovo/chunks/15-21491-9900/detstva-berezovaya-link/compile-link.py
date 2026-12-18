"""Rebuild the western Detstva--Berezovaya link from the local MapToGame HTTP pages."""
import json, math, sys
from collections import defaultdict
from pathlib import Path
from shapely import constrained_delaunay_triangles, get_parts, make_valid
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.geometry.polygon import orient
from shapely.ops import substring, transform, unary_union

here = Path(__file__).parent
base = Path(sys.argv[1])
pages = {x: json.loads((base/f"{x}-9900.json").read_text(encoding="utf-8-sig")) for x in (21490, 21491)}
prev = here.parent
read = lambda name: json.loads((prev/name).read_text(encoding="utf-8"))
network = read("northwest-public-branches/network.generated.json")
shoss = read("shosseynaya-public-network/network.generated.json")
loop = read("west-detstva-loop/loop.generated.json")
old_houses = set(read("northwest-source-housing/housing.generated.json")["groups"]) | set(loop["groups"])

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

def road(x, row, id):
    f = next(f for f in pages[x]["features"] if f["source"]["index"] == row)
    assert f["source"]["layer"] == "road" and str(f["source"]["id"]) == id
    assert f["properties"]["class"] == "7" and f["properties"]["z_level"] == 0
    return transform(metric, shape(f["geometry"]))

detstva, detstva_w = road(21491, 71, "20324949"), road(21490, 17, "20324949")
berez, berez_w = road(21491, 70, "16164318"), road(21490, 16, "16164318")
polev = road(21490, 29, "16164316")
start_detstva = Point(loop["connections"]["turn"])
start_berez = Point(next(p["axes"][0][0] for p in network["paths"] if p["id"] == "16164318"))
assert max(detstva.distance(start_detstva), berez.distance(start_berez)) < .002
detstva = substring(detstva, detstva.project(start_detstva), detstva.length)
berez = substring(berez, berez.project(start_berez), berez.length)
route = [(21491, 71, "20324949", detstva), (21490, 17, "20324949", detstva_w),
         (21491, 70, "16164318", berez), (21490, 16, "16164318", berez_w)]
centerline = unary_union([line for _, _, _, line in route])

# Keep the metric source vertices. Bridge only the sub-4 cm discrepancy between
# adjacent archive pages in the surface, and keep the original coordinates in
# the published route descriptors. At the western T the archived Berezovaya cap
# sits 29 cm short of the Detstva axis but their nominal paved areas meet.
def cross_section(line, distance, radius):
    p = line.interpolate(distance)
    a = line.interpolate(max(0, distance-.05))
    b = line.interpolate(min(line.length, distance+.05))
    dx, dz = b.x-a.x, b.y-a.y
    scale = radius / math.hypot(dx, dz)
    return [(p.x-dz*scale, p.y+dx*scale), (p.x+dz*scale, p.y-dx*scale)]

seams = []
for a, b in ((detstva, detstva_w), (berez, berez_w)):
    gap = Point(a.coords[-1]).distance(Point(b.coords[0]))
    assert 0 < gap < .041
    seams.append(Polygon([*cross_section(a, a.length-.02, 2), *cross_section(b, .02, 2)[::-1]]))

# Both already-built ends are 6.7 m wide. Preserve their caps and taper the
# 4 m working envelope over the first 10 m of the new paths; no edge was measured.
def tapered_join(line, registered):
    a = cross_section(line, 0, 3.35)
    dx, dz = registered.x-line.coords[0][0], registered.y-line.coords[0][1]
    a = [(x+dx, z+dz) for x,z in a]
    # Extend a few millimetres into old pavement so roundoff never tears a cap.
    next_point = line.interpolate(.02)
    a = [(x+line.coords[0][0]-next_point.x, z+line.coords[0][1]-next_point.y) for x,z in a]
    return Polygon([*a, *cross_section(line, min(line.length, 10), 2)[::-1]])

width = 4
ribbons = [l.buffer(width/2, cap_style="flat", join_style="mitre", mitre_limit=2) for *_, l in route]
full = unary_union(ribbons+seams+[tapered_join(detstva, start_detstva), tapered_join(berez, start_berez)])
assert full.geom_type == "Polygon"
old = unary_union([Polygon(t) for doc in (network, shoss, loop) for pack in doc["cells"].values()
                   for k, ts in pack.items() if k in {"road","walk","gravel","gravelShoulder"} for t in ts])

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
assert obstructed.area > 1 and centerline.intersection(walls_guard).length < .001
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
    if not (120<cx<327 and 1272<cz<1490 and centerline.distance(Point(cx,cz))<28 and footprint.area>19):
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

t_gap = Point(berez_w.coords[-1]).distance(detstva_w)
polev_cap = Point(detstva_w.coords[-1])
assert t_gap < .29 and polev.distance(polev_cap) < .001
assert pavement.intersection(Point(berez_w.coords[-1]).buffer(.1)).area > .001
output = {"source": {str(x):p["source"]["vectorSha256"] for x,p in pages.items()},
          "paths":[{"tile":f"15/{x}/9900","row":row,"id":id,"lengthM":round(l.length,3),"axis":[mm(p) for p in l.coords]}
                    for x,row,id,l in route],
          "connections":{"existingDetstva":mm(start_detstva.coords[0]),"existingBerezovaya":mm(start_berez.coords[0]),
                         "westTurn":mm(berez_w.coords[-1]),"westTurnCenterlineGapM":round(t_gap,4),
                         "futurePolevaya":mm(polev_cap.coords[0]),
                         "detstvaPageSeam":[mm(detstva.coords[-1]),mm(detstva_w.coords[0])],
                         "berezovayaPageSeam":[mm(berez.coords[-1]),mm(berez_w.coords[0])]},
          "widthMNominal":width,"buildingClearanceM":clearance,
          "siteTrimAreaM2":round(obstructed.area,3),"reusedAreaM2":round(pavement.intersection(old).area,3),
          "roadAreaM2":round(new.area,3),"bounds":bounds,"cells":cells,"groups":groups}
(here/"link.generated.json").write_text(json.dumps(output,separators=(",",":"))+"\n",encoding="utf-8")
print("route", [p["lengthM"] for p in output["paths"]], "connections", output["connections"])
print("road", new.area, "trim", obstructed.area, "reuse", output["reusedAreaM2"],
      "groups", len(groups), "parts", sum(len(g["source"]) for g in groups.values()), "cells", list(cells))
