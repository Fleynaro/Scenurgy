"""Deterministic physical north frontage of residential #4, not a routing graph.

The 2025 exterior survey lists the visible street/footway profiles. Exact
existing house anchors/footprint are transformed separately with the
project's WGS84 convention. The compiler does not modify its inputs.
"""
import argparse
import json
import math
import runpy
from pathlib import Path
from shapely.geometry import box, Polygon, Point, LineString
from shapely.ops import unary_union

HERE = Path(__file__).resolve().parent
PACK = HERE.parents[2]
CHUNKS = HERE.parents[1]
SOURCE = HERE.parent / "archive-inventory.json"
HOUSE = CHUNKS / "15-21490-9903" / "houses" / "karl-marx-4.json"
OUT = HERE / "frontage.generated.json"
READ = runpy.run_path(str(PACK / "area" / "capture-area.py"))
LINK = runpy.run_path(str(CHUNKS / "sadovoe-ring-corridor" / "compile-connector.py"))
archive_cover = LINK["LIB"]["archive_cover"]
triangles = LINK["triangle_data"]


def generate():
    look = json.loads((HERE / "survey.json").read_text(encoding="utf-8"))
    tile = json.loads(SOURCE.read_text(encoding="utf-8"))
    house = json.loads(HOUSE.read_text(encoding="utf-8"))
    assert look["group"] == house["group"] and look["tile"] == tile["key"]
    z = float(house["units"])
    col, row = house["anchorTile"]
    anchor_ids = {d["source"][2]:d for d in house["doors"]}
    ground = tile["streets"]
    road = [f for f in ground if f["kind"] == "road" and f["id"] == look["road"] and f["ref"] == 0]
    assert len(road) == 1
    measures = look["profile"]

    def loc(p):
        return READ["enu"](*READ["archive_lnglat"](col + p[0]/z,row + p[1]/z,15))

    rings = {p["id"]:[list(map(loc,r)) for r in p["rings"]] for p in house["parts"]}
    built = unary_union([Polygon(r[0],r[1:]) for r in rings.values()])
    # The public asphalt footway is a separate physical layer against the
    # nominal source width. Any hidden road top under a lifted walk is left
    # at its original Y; there is no coplanar duplicate walk or road.
    p0 = [(x,a) for x,a,_ in measures]
    p1 = [(x,b) for x,_,b in measures]
    def strip(a,b): return Polygon(list(a)+list(b)[::-1])
    outline = strip(p0,p1)
    occupied = archive_cover([f for f in ground if f["kind"] in ("walk","parking")],outline)
    walk = outline.difference(occupied.union(built))
    # Join only a narrow frontage strip not already on the exact archived
    # drive. This leaves the public road network and geometry unchanged.
    side = strip(p0,[(x,a+.74) for x,a in p0])
    road_join = side.difference(archive_cover(ground,side).union(built))
    porch_parts = []
    porch_starts = []
    for sid,p in look["porches"].items():
        e = anchor_ids[sid]
        rim = rings[e["part"]][0]
        a,b = rim[e["edge"]],rim[(e["edge"]+1)%len(rim)]
        size = math.hypot(b[0]-a[0],b[1]-a[1])
        fmt = lambda q: round(float(q),4)
        t = tuple((b[j]-a[j])/size for j in (0,1))
        # These existing north-facing sites are proved by the source wall
        # winding and known entrance records; no new sites can appear.
        n = (t[1],-t[0]) if Polygon(rim).exterior.is_ccw else (-t[1],t[0])
        if n[1] < .96:
            raise ValueError("Selected anchor is not on the verified street facade")
        p0d = loc(e["point"])
        u = sum((p0d[j]-a[j])*t[j] for j in (0,1))
        b0 = tuple(a[j]+u*t[j] for j in (0,1))
        def project(depth,half):
            return tuple(b0[j]+depth*n[j]+half*t[j] for j in (0,1))
        stay = p["width"]*.5
        footprint = Polygon([project(0,stay),project(p["depth"],stay),project(p["depth"],-stay),project(0,-stay)])
        lip = project(p["depth"],0)
        approach = LineString([lip,project(p["depth"]+2.2,0)])
        touches=approach.intersection(outline)
        if touches.is_empty or Point(lip).distance(outline) > 1.65 or footprint.intersects(archive_cover(road,footprint)):
            raise ValueError("Porch cannot reach the measured footway or crosses the main drive")
        # Give the toe a short paved landing to join the parallel sidewalk.
        # Trim exactly against both features to avoid overlap and z fighting.
        connector = Polygon([project(p["depth"]-.025,stay-.11),project(p["depth"]+2.16,stay-.11),
            project(p["depth"]+2.16,-stay+.11),project(p["depth"]-.025,-stay+.11)])
        connector=connector.difference(outline.union(footprint).union(built)).difference(archive_cover(road,connector))
        # Never spill an approach across the traveled side of the footway.
        orient=strip(p1,[(x,b-11) for x,b in p1])
        connector=connector.intersection(orient)
        walk=walk.union(connector)
        porch_parts.append(footprint)
        porch_starts.append({"source":sid,"base":list(map(fmt,b0)),"tip":list(map(fmt,lip)),
            "join":round(float(connector.area),3),"floor":p["threshold"]})
    garden = strip(p1,[(x,b-8.0) for x,b in p1])
    # Real grass is on the north exterior, bounded by street and the known
    # house. A rectangular filling across an interior room is never generated.
    g = garden.difference(built.union(walk).union(unary_union(porch_parts)))
    # Where the shell runs behind the green profile its rear isn't visible.
    # Keep only the continuous visible side of the wall, not pieces behind it.
    g = unary_union([p for p in LINK["LIB"]["polys"](g) if p.distance(LineString(p1))<.004])
    bed = Polygon(look["flowers"]).intersection(g)
    g=g.difference(bed)
    if not (135 < walk.area < 188 and 6 < bed.area < 13 and road_join.area < 25):
        raise ValueError(f"Measured surface capacity mismatch: walk={walk.area}, bed={bed.area}, fill={road_join.area}")
    cells={}
    for i,key in enumerate(("x0-z-1","x1-z-1")):
        mask=box(i*96,-96,(i+1)*96,0)
        cells[key]={name:triangles(shape.intersection(mask)) for name,shape in
          (("walk",walk),("grass",g),("bed",bed),("roadJoin",road_join))}
    return {"date":look["date"],"porches":porch_starts,"cells":cells}


if __name__ == "__main__":
    a=argparse.ArgumentParser(description=__doc__);a.add_argument("--check",action="store_true")
    out=json.dumps(generate(),separators=(",",":"))+"\n"
    if a.parse_args().check:
        if out!=OUT.read_text(encoding="utf8"):raise SystemExit("North frontage cache mismatch")
    else:OUT.write_text(out,encoding="utf8")
