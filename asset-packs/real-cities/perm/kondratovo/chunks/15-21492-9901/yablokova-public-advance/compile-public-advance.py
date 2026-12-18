"""Clip the next public Yablokova asphalt and sidewalk into existing ENU cells.

Both two-page cap gaps belong to the same physical feature, not to an
imagined connection. No private branch or building geometry is generated.
"""
import argparse
import json
import math
import re
import runpy
from pathlib import Path

from shapely import make_valid
from shapely.geometry import LineString, Point, Polygon, box
from shapely.geometry.polygon import orient

HERE = Path(__file__).resolve().parent
WEST = HERE.parents[1] / "15-21491-9901" / "northeast-expansion"
OUT = HERE / "public-advance.generated.json"
COMMON = runpy.run_path(str(WEST / "compile-first-public-block.py"))
ribbon, tris, polygons = [COMMON[x] for x in ("ribbon", "tris", "polygons")]


def section(a, b, p, width):
    """Two offset caps about survey endpoint p, in metres at width/2."""
    dx, dz = b[0]-a[0], b[1]-a[1]
    k = width / (2*math.hypot(dx,dz))
    return [(p[0]-dz*j*k,p[1]+dx*j*k) for j in (1,-1)]


def extend(old, new, width):
    """Keep both ENU source paths fixed; bridge only the millimetre cuts."""
    a,b=old[-2:]
    c,d=new[:2]
    gap=math.dist(b,c)
    if not .031 < gap < .053:
        raise ValueError("Both original Yablokova page gaps must be about four centimetres")
    before=ribbon(old,width)
    after=ribbon(new,width).difference(before)
    m,n=section(a,b,b,width)
    p,q=section(c,d,c,width)
    seam=make_valid(Polygon([m,p,q,n])).difference(before.union(after))
    if after.intersection(before).area>1e-8 or seam.distance(before)>.00001 or seam.distance(after)>.00001:
        raise ValueError("The expansion should touch the existing cap, never overlap its plan area")
    return before,after,seam,gap


def compile_data():
    s=json.loads((HERE / "public-advance.source.json").read_text(encoding="utf-8"))
    old_ts=(WEST / "yablokova-first-page.source.ts").read_text(encoding="utf-8")
    main_old=json.loads(re.search(r"\bpoints:(\[\[.*?\]\]),",old_ts,re.S).group(1))
    first=json.loads((WEST / "first-public-block.source.json").read_text(encoding="utf-8"))
    walk_old=next(x["points"] for x in first["features"] if x["id"]==s["walk"]["id"])
    roads={}
    for layer,old in (("road",main_old),("walk",walk_old)):
        roads[layer]=extend(old,s[layer]["points"],s[layer]["widthM"])
    _,drive,rseam,_=roads["road"]
    _,walk,wseam,_=roads["walk"]
    occupied=roads["road"][0].union(drive).union(rseam)
    p={"road":drive,"roadSeam":rseam,"walk":walk.difference(occupied),"walkSeam":wseam.difference(occupied)}
    by_cell={}
    for name,g in p.items():
        w,a,e,b=g.bounds
        for x in range(math.floor(w/96),math.floor(e/96)+1):
            for z in range(math.floor(a/96),math.floor(b/96)+1):
                clipped=tris(g.intersection(box(x*96,z*96,(x+1)*96,(z+1)*96)))
                if clipped:
                    by_cell.setdefault(f"x{x}-z{z}",{})[name]=clipped
    # Grass-side vertical curb edges come from the full footprint. A road
    # surface clip or any geometric game-cell cut must not create a new step.
    edgeband=p["walk"].union(p["walkSeam"])
    stops=roads["walk"][0].buffer(.03).union(occupied.buffer(.03))
    curbs={}
    for poly in polygons(edgeband):
        nodes=list(orient(poly,sign=1).exterior.coords)
        for a,b in zip(nodes,nodes[1:]):
            edge=LineString([a,b])
            for cid in by_cell:
                x,z=[int(v)*96 for v in cid[1:].split("-z")]
                cut=edge.difference(stops).intersection(box(x,z,x+96,z+96))
                for part in getattr(cut,"geoms",[cut]):
                    if part.geom_type!="LineString" or part.length<.014:
                        continue
                    u,v=part.coords[0],part.coords[-1]
                    if edge.project(Point(u))>edge.project(Point(v)):
                        u,v=v,u
                    curbs.setdefault(cid,[]).append([[round(e*1000),round(n*1000)] for e,n in (u,v)])
    metrics={f"{k}AreaM2":round(g.area,6) for k,g in p.items()}
    for k in ("road","walk"):
        metrics[k+"LengthM"]=round(LineString(s[k]["points"]).length,5)
        metrics[k+"OpenPageGapM"]=round(roads[k][3],5)
    metrics["overlapOldRoadM2"]=round(drive.intersection(roads["road"][0]).area,7)
    metrics["overlapOldWalkM2"]=round(p["walk"].intersection(roads["walk"][0]).area,7)
    bounds={}
    for key,v in by_cell.items():
        points=[p for section in v.values() for tri in section for p in tri]
        bounds[key]=[f(p[j] for p in points)/1000 for f in (min,max) for j in (0,1)]
    return dict(cells=by_cell,bounds=bounds,curbs=curbs,metrics=metrics)


if __name__=="__main__":
    a=argparse.ArgumentParser(description=__doc__)
    a.add_argument("--check",action="store_true")
    output=json.dumps(compile_data(),separators=(",",":"),sort_keys=True)+"\n"
    if a.parse_args().check:
        if OUT.read_text(encoding="utf-8")!=output:
            raise SystemExit("Generated Yablokova public segment differs from its fixed source pages")
    else:
        OUT.write_text(output,encoding="utf-8")
