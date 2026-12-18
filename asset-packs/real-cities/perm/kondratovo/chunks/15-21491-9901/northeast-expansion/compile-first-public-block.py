"""Compile the first public Yablokova crossing block; no archive mutations.

The base physical road is not re-emitted. Three new public surfaces are
partitioned in metre space; the road overlay is only the actual zebra paint.
"""
import argparse
import json
import math
import re
from pathlib import Path

from shapely import constrained_delaunay_triangles, make_valid
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from shapely.geometry.polygon import orient

HERE = Path(__file__).resolve().parent
SOURCE = HERE / "first-public-block.source.json"
OUT = HERE / "first-public-block.generated.json"


def polygons(g):
    if g.geom_type == "Polygon":
        if not g.is_empty:
            yield g
    elif hasattr(g, "geoms"):
        for part in g.geoms:
            yield from polygons(part)


def ribbon(points, width):
    return LineString(points).buffer(width / 2, cap_style="flat", join_style="mitre")


def tris(g):
    points = []
    for p in polygons(make_valid(g)):
        for t in constrained_delaunay_triangles(p).geoms:
            mm = sorted((round(e * 1000), round(n * 1000)) for e, n in t.exterior.coords[:3])
            a, b, c = mm
            if abs((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])) > 25:
                points.append(mm)
    return sorted(points)


def compile_data():
    source = json.loads(SOURCE.read_text(encoding="utf-8"))
    data = {x["role"]: x["points"] for x in source["features"]}
    width = source["estimate"]
    # Reuse the published, unshifted exact road axis. Its strip in Babylon is
    # a shared per-vertex miter, so clip to that same flat-capped envelope.
    relative = (HERE / "yablokova-first-page.source.ts").read_text(encoding="utf-8")
    main_axis = json.loads(re.search(r"\bpoints:(\[\[.*?\]\]),", relative, flags=re.S).group(1))
    main = ribbon(main_axis, width["sideWidthM"])
    side = data["sideStreet"]
    if tuple(side[0]) != tuple(main_axis[7]):
        raise ValueError("The side branch must attach to the same archived T node")
    cross = data["crossing"]
    if cross != [data["southWalk"][-1], data["northWalk"][0]]:
        raise ValueError("The archived crossing must share both original walk endpoints")
    a, b = side[:2]
    dx, dz = b[0]-a[0], b[1]-a[1]
    normal = [-dz / math.hypot(dx, dz), dx / math.hypot(dx, dz)]
    def edge(p, half):
        return p[0] + normal[0]*half, p[1] + normal[1]*half
    flare = Polygon([edge(a, -width["sideMouthWidthM"]/2), edge(a, width["sideMouthWidthM"]/2),
                     edge(b, width["sideWidthM"]/2), edge(b, -width["sideWidthM"]/2)])
    branch = unary_union([ribbon(side, width["sideWidthM"]), flare]).difference(main)
    if branch.intersection(main).area > .000001 or branch.distance(main) > .000001:
        raise ValueError("The apron must meet but not duplicate 7678982")
    drive = main.union(branch)
    walks = {k: ribbon(data[k], width[k+"WidthM"]).difference(drive) for k in ("northWalk", "southWalk")}
    # Neither paint nor an invented raised slab changes the underlying road.
    # Bars face traffic. Short deliberate breaks reproduce worn paint rather
    # than baking an actual photograph or adding arbitrary lane markings.
    a,b=cross
    length=math.dist(a,b)
    u=((b[0]-a[0])/length,(b[1]-a[1])/length)
    v=(u[1],-u[0])
    c=((a[0]+b[0])/2,(a[1]+b[1])/2)
    def xz(w,l):
        return (c[0]+u[0]*w+v[0]*l,c[1]+u[1]*w+v[1]*l)
    marks={}
    for i in range(width["zebraStripeCount"]):
        band=width["zebraStripeWidthM"]
        w=(i/(width["zebraStripeCount"]-1)-.5)*(width["zebraSpreadM"]-band)
        run=width["zebraLengthM"]/2
        intervals=[(-run,run)] if i not in (1,3,5) else [(-run, -.36+i*.1),(-.14+i*.1,run)]
        for j,(lo,hi) in enumerate(intervals):
            p=Polygon([xz(w-band/2,lo),xz(w+band/2,lo),xz(w+band/2,hi),xz(w-band/2,hi)])
            marks[f"zebra{i}.{j}"]=p.intersection(main.buffer(-.065))
    shapes={"sideStreet":branch,**walks,**marks}
    cells={}
    for name,g in shapes.items():
        x1,z1,x2,z2=g.bounds
        for e in range(math.floor(x1/96),math.floor(x2/96)+1):
            for n in range(math.floor(z1/96),math.floor(z2/96)+1):
                t=tris(g.intersection(box(e*96,n*96,(e+1)*96,(n+1)*96)))
                if t:
                    cells.setdefault(f"x{e}-z{n}",{})[name]=t
    measured={k:round(p.area,4) for k,p in shapes.items() if not k.startswith("zebra")}
    measured["allPaint"]=round(sum(v.area for v in marks.values()),4)
    measured["baseDuplicatedArea"]=round(branch.intersection(main).area,7)
    # Check the final quantized geometry as well, not only mathematical input.
    after=unary_union([Polygon([(e/1000,n/1000) for e,n in t])
        for s in cells.values() for t in s.get("sideStreet",[])])
    measured["quantizedBaseOverlap"]=round(after.intersection(main).area,7)
    if measured["quantizedBaseOverlap"] >= .015:
        raise ValueError("The game mesh overlaps more than millimetre rounding allows")
    measured["baseJointM"]=round(branch.boundary.intersection(main.boundary).length,4)
    if measured["baseJointM"] < 6.0:
        raise ValueError("Missing complete driveable contact at the public T")
    bounds={}
    for cid,s in cells.items():
        pts=[p for ts in s.values() for t in ts for p in t]
        bounds[cid]=[f(p[j] for p in pts)/1000 for f in (min,max) for j in (0,1)]

    # Walk cuts must not draw vertical walls along their arbitrary game-cell
    # boundaries. Clip the *real* exposed edge, oriented clockwise outward.
    curbs={}
    for side,g in walks.items():
        for poly in polygons(g):
            ring=list(orient(poly,sign=1).exterior.coords)
            for a,b in zip(ring,ring[1:]):
                edge=LineString([a,b])
                for cid in cells:
                    em,nm=cid[1:].split("-z")
                    e,n=96*int(em),96*int(nm)
                    clip=edge.difference(drive.buffer(.03)).intersection(box(e,n,e+96,n+96))
                    for s in getattr(clip,"geoms",[clip]):
                        if s.geom_type!="LineString" or s.length<.015:
                            continue
                        q=[s.coords[0],s.coords[-1]]
                        if edge.project(Point(q[0])) > edge.project(Point(q[1])):
                            q.reverse()
                        curbs.setdefault(cid,{}).setdefault(side,[]).append(
                            [[round(x*1000),round(z*1000)] for x,z in q])
    return dict(cells=cells,bounds=bounds,curbs=curbs,metrics=measured)


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args=parser.parse_args()
    data=json.dumps(compile_data(),separators=(",",":"),sort_keys=True)+"\n"
    if args.check:
        if OUT.read_text(encoding="utf-8") != data:
            raise SystemExit("Generated first public block differs from the signed-in map evidence")
    else:
        OUT.write_text(data,encoding="utf-8")
