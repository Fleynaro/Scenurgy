"""Bake five archived axes to non-overlapping polygons and stable game cells."""
import argparse
import json
from pathlib import Path
from math import floor
from shapely import unary_union, constrained_delaunay_triangles
from shapely.geometry import LineString, box

HERE=Path(__file__).parent

def pieces(shape):
    if shape.is_empty:
        return
    if shape.geom_type=="Polygon":
        if shape.area>1e-8:
            yield shape
    elif hasattr(shape,"geoms"):
        for q in shape.geoms:
            yield from pieces(q)

def bake(source):
    """The mainland parcels and neighboring Yablokova spine are never emitted."""
    road_axis=unary_union([LineString(line) for q in source["roads"] for line in q["lines"]])
    walk_axis=unary_union([LineString(line) for q in source["paths"] for line in q["lines"]])
    road=road_axis.buffer(source["widthsM"]["road"]/2, cap_style="flat",join_style="mitre")
    walk=walk_axis.buffer(source["widthsM"]["walk"]/2, cap_style="flat",join_style="mitre")
    if road.intersects(walk):
        raise ValueError("An archival road/walk overlap requires explicit surveyed evidence")
    cells={}
    for kind,geom in [("road",road),("walk",walk)]:
        x0,z0,x1,z1=geom.bounds
        for x in range(floor(x0/96),floor(x1/96)+1):
            for z in range(floor(z0/96),floor(z1/96)+1):
                cell=box(x*96,z*96,(x+1)*96,(z+1)*96)
                tris=[t for p in pieces(cell.intersection(geom)) for t in constrained_delaunay_triangles(p).geoms if t.area>1e-7]
                if not tris:
                    continue
                group=cells.setdefault("x"+str(x)+"-z"+str(z),{})
                group[kind]=[[[round(q*1000) for q in pt] for pt in t.exterior.coords[:3]] for t in tris]
    bounds={}
    for k,sub in cells.items():
        p=[v for ts in sub.values() for tri in ts for v in tri]
        E,N=zip(*p)
        bounds[k]=[v/1000 for v in [min(E),min(N),max(E),max(N)]]
    metrics=dict(roadM=road_axis.length,walkM=walk_axis.length,
                 roadArea=road.area,walkArea=walk.area,nearestBetweenM=road.distance(walk))
    return dict(cells=cells,bounds=bounds,metrics=metrics)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check",action="store_true")
    args=parser.parse_args()
    src=json.loads((HERE/"neighborhood.source.json").read_text(encoding="utf-8"))
    data=(json.dumps(bake(src),separators=(",",":"),sort_keys=True)+"\n").encode("utf-8")
    out=HERE/"neighborhood.generated.json"
    if args.check:
        if data!=out.read_bytes():
            raise SystemExit("Sector geometry differs from bake")
    else:
        out.write_bytes(data)

if __name__=="__main__":
    main()
