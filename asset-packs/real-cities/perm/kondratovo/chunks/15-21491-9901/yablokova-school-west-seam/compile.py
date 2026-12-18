"""Close the one verified ENU section of Shkolnaya between independent owners."""
import argparse
import json
import math
import runpy
from pathlib import Path
from shapely import unary_union
from shapely.geometry import LineString,Polygon,box
HERE=Path(__file__).resolve().parent
NEIGHBOR=(HERE/"../../15-21492-9901/yablokova-school-link").resolve()
COMMON=runpy.run_path(str(NEIGHBOR/"compile.py"))
ribbon,tris=[COMMON[k] for k in ("ribbon","tris")]

def read(path):
    return json.loads(path.read_text(encoding="utf-8"))

def cap(a,b,point,width):
    dx,dz=b[0]-a[0],b[1]-a[1]
    k=width/(2*math.hypot(dx,dz))
    return [(point[0]-dz*j*k,point[1]+dx*j*k) for j in (1,-1)]

def compile_data():
    source=read(HERE/"west-seam.source.json")
    east=read(NEIGHBOR/"school-link.source.json")["road"]
    a,b=source["road"]["ourPoints"]
    if a!=source["road"]["original"][1] or east["points"][0]!=source["span"]["storedEndpointEast"][1]:
        raise ValueError("East archive caps no longer match their source endpoints")
    gap=math.dist(a,east["points"][0])
    if not .031 < gap < .052:
        raise ValueError("Only the measured Shkolnaya source page gap can be stitched")
    w=source["span"]["widthM"]
    # Independent owners share the same polyline and section plane; never
    # extend the west footprint beyond its assigned latitude split cap.
    outer0,outer1=(tuple(k/1000 for k in p) for p in source["span"]["westCapMm"])
    start0,start1=cap(a,b,a,w)
    full=Polygon([start0,outer0,outer1,start1])
    old=read(NEIGHBOR/"school-link.generated.json")
    east_patch=unary_union([Polygon([(x/1000,z/1000) for x,z in t])
                           for c in old["cells"].values() for t in c.get(east["id"],[])])
    left0,left1=cap(a,b,a,w)
    e0,e1=east["points"][:2]
    # The east archive chain is reversed relative to its new neighbor.
    right1,right0=cap(e0,e1,e0,source["span"]["eastWidthM"])
    connector=Polygon([left0,right0,right1,left1]).buffer(0).difference(full.union(east_patch))
    combined=full.union(connector).difference(east_patch)
    w0,s0,e1,n1=combined.bounds
    results={}
    for x in range(math.floor(w0/96),math.floor(e1/96)+1):
        for z in range(math.floor(s0/96),math.floor(n1/96)+1):
            t=tris(combined.intersection(box(96*x,96*z,(x+1)*96,(z+1)*96)))
            if t:
                results[f"x{x}-z{z}"]=t
    bounds={}
    for c,ts in results.items():
        p=[p for tri in ts for p in tri]
        bounds[c]=[(f(q[k] for q in p)+d)/1000 for f,d in ((min,-.2),(max,.2)) for k in (0,1)]
    # The nearest adjacent source housing may reach across the source page.
    # Any geometry collision here is a failed import rather than a reason to displace it.
    shells=[]
    for f in (NEIGHBOR.parent/"yablokova-housing-strip").glob("*.source.json"):
        for p in read(f)["parts"]:
            shells.extend(Polygon(g["ring"]) for fragment in p["fragments"] for g in fragment["polygons"])
    house=round(combined.intersection(unary_union(shells)).area,8)
    if house>.01:
        raise ValueError("Road overlaps source home footprints")
    return {"cells":results,"bounds":bounds,"metrics":{"streetM":round(math.dist(a,b),6),"eastArchiveGapM":round(gap,7),
        "areaM2":round(combined.area,6),"eastHoleM":round(combined.distance(east_patch),7),
        "eastOverlapM2":round(combined.intersection(east_patch).area,9),"houseOverlapM2":house}}

if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--check",action="store_true")
    path=HERE/"west-seam.generated.json"
    output=json.dumps(compile_data(),separators=(",",":"),sort_keys=True)+"\n"
    if cli.parse_args().check:
        assert path.read_text(encoding="utf-8")==output, "Source or generated output changed"
    else:
        path.write_text(output,encoding="utf-8")
