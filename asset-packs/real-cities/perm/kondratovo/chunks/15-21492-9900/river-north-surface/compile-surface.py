"""Bake the northern source river outline, preserving holes and page ties."""
import argparse
import json
from pathlib import Path
from math import floor
from shapely import unary_union, constrained_delaunay_triangles
from shapely.geometry import Polygon, box

HOME = Path(__file__).parent

def pieces(q):
    """Recursively yield only area pieces after archive/game clips."""
    if q.is_empty:
        return
    if q.geom_type == "Polygon":
        if q.area > 1e-8:
            yield q
    elif hasattr(q,"geoms"):
        for sub in q.geoms:
            yield from pieces(sub)

def build(src):
    """Create one identical physical partition for full and streaming views."""
    scope=Polygon(src["windowM"])
    parts=[Polygon(loops[0],loops[1:]) for page in src["parts"] for loops in page["polys"]]
    if not all(p.is_valid for p in parts):
        raise ValueError("An archive ring is invalid")
    original=unary_union(parts)
    strips=unary_union([Polygon(q["ring"]) for q in src["seams"]])
    bridge=strips.intersection(scope).difference(original)
    if not 8 < bridge.area < 15:
        raise ValueError("Page joins must cover only shared sub-4 cm clipped margins")
    water=original.union(bridge).intersection(scope)
    components=list(pieces(water))
    if len(components)!=2 or not 45 < components[0].distance(components[1]) < 49:
        raise ValueError("Expected the two clipped natural water parts without a new link")
    x0,z0,x1,z1=water.bounds
    cells,bounds={},{}
    for x in range(floor(x0/96),floor(x1/96)+1):
        for z in range(floor(z0/96),floor(z1/96)+1):
            q=water.intersection(box(96*x,96*z,96*(x+1),96*(z+1)))
            tris=[]
            for g in pieces(q):
                for t in constrained_delaunay_triangles(g).geoms:
                    ring=[[round(a*1000),round(b*1000)] for a,b in t.exterior.coords[:3]]
                    p,r,s=ring
                    if (r[0]-p[0])*(s[1]-p[1])==(r[1]-p[1])*(s[0]-p[0]):
                        continue
                    tris.append(ring)
            if tris:
                id=f"x{x}-z{z}"
                cells[id]=tris
                E,N=zip(*(v for tri in tris for v in tri))
                bounds[id]=[u/1000 for u in [min(E),min(N),max(E),max(N)]]
    return dict(cells=cells,bounds=bounds,metrics=dict(waterAreaM2=water.area,
                archiveAreaM2=original.intersection(scope).area,pageSeamAreaM2=bridge.area,components=len(components), componentGapM=components[0].distance(components[1])))

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args=parser.parse_args()
    src=json.loads((HOME/"surface.source.json").read_text(encoding="utf-8"))
    res=build(src)
    previous=HOME.parents[1]/"15-21492-9901"/"river-west-surface"/"surface.generated.json"
    old=json.loads(previous.read_text(encoding="utf-8"))
    def area(tris):
        return unary_union([Polygon([(x/1000,z/1000) for x,z in t]) for t in tris])
    a=area(t for c in old["cells"].values() for t in c.get("water",[]))
    b=area(t for c in res["cells"].values() for t in c)
    contact=a.intersection(b)
    if contact.area > .025 or not 45 < contact.length < 47:
        raise ValueError("The northern and southern water layers must meet without duplicate faces")
    data=(json.dumps(res,separators=(",",":"),sort_keys=True)+"\n").encode("utf-8")
    out=HOME/"surface.generated.json"
    if args.check:
        if data!=out.read_bytes():
            raise SystemExit("North river bake drifted")
    else:
        out.write_bytes(data)

if __name__=="__main__":
    main()
