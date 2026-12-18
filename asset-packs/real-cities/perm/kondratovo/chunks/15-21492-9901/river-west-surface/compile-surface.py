"""Bake exact source shore polygons into independently clipped 96 m game cells.

Requires Python Shapely >= 2.1 / GEOS >= 3.10; no MapToGame or photo access.
"""
from pathlib import Path
from math import floor
import argparse
import json
from shapely import unary_union, constrained_delaunay_triangles
from shapely.geometry import LineString, Polygon, box

HERE = Path(__file__).parent
CELL_M = 96

def polygons(shape):
    """Yield the polygon components, rejecting only zero-area touch edges."""
    if shape.is_empty:
        return
    if shape.geom_type == "Polygon":
        if shape.area > 1e-10:
            yield shape
    elif hasattr(shape, "geoms"):
        for part in shape.geoms:
            yield from polygons(part)

def mm(p):
    """Integer millimetre mesh coordinates in the unchanged engineering frame."""
    return [round(x * 1000) for x in p]

def assemble(source):
    """Intersect true source shapes with the user's rectangle and game cells."""
    scope = Polygon(source["windowM"])
    river_parts = [Polygon(r[0], r[1:]) for page in source["parts"] for r in page["polys"]]
    if not all(p.is_valid for p in river_parts):
        raise ValueError("Invalid archived hydro_a ring; inspect the original page")
    full_river = unary_union(river_parts)
    seam = Polygon(source["pageSeam"]["ring"]).intersection(scope).difference(full_river)
    if not 19 < seam.area < 23:
        raise ValueError("Hydro seam must be the same paired source intervals")
    river = full_river.union(seam).intersection(scope)
    path = source["parkPath"]
    centre = unary_union([LineString(r) for r in path["lines"]])
    bank_path = centre.buffer(path["widthM"]/2, cap_style="flat", join_style="mitre").intersection(scope)
    if river.distance(bank_path) < 3.9:
        raise ValueError("Archived land path now conflicts with source water")
    cells = {}
    areas = {}
    for key, geom in (("water",river),("walk",bank_path)):
        x0,z0,x1,z1 = geom.bounds
        for e in range(floor(x0/CELL_M),floor(x1/CELL_M)+1):
            for n in range(floor(z0/CELL_M),floor(z1/CELL_M)+1):
                cell = box(e*CELL_M,n*CELL_M,(e+1)*CELL_M,(n+1)*CELL_M)
                triangles = [tri for poly in polygons(geom.intersection(cell))
                             for tri in constrained_delaunay_triangles(poly).geoms]
                if not triangles:
                    continue
                tag = "x"+str(e)+"-z"+str(n)
                items = [list(map(mm,tri.exterior.coords[:3])) for tri in triangles
                         if tri.area > 1e-7]
                if items:
                    cells.setdefault(tag,{})[key]=items
                    areas.setdefault(tag,{})[key]=sum(t.area for t in triangles)
    metrics = dict(
        waterAreaM2=river.area, archiveWaterAreaM2=full_river.intersection(scope).area,
        pageSeamAreaM2=seam.area, pathM=centre.intersection(scope).length,
        pathAreaM2=bank_path.area, minPathToWaterM=river.distance(bank_path),
    )
    bounds = {}
    for key, parts in cells.items():
        p = [point for tris in parts.values() for tri in tris for point in tri]
        es,ns = zip(*p)
        bounds[key] = [v/1000 for v in [min(es),min(ns),max(es),max(ns)]]
    return dict(cells=cells,bounds=bounds,metrics=metrics,areas=areas)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    source=json.loads((HERE/"surface.source.json").read_text(encoding="utf-8"))
    output=HERE/"surface.generated.json"
    data=json.dumps(assemble(source),separators=(",",":"),sort_keys=True)+"\n"
    if args.check:
        if output.read_bytes() != data.encode("utf-8"):
            raise SystemExit("Hydro bake drifted")
    else:
        output.write_bytes(data.encode("utf-8"))

if __name__ == "__main__":
    main()
