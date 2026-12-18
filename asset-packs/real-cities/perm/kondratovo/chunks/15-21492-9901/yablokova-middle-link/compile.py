"""Compile only the five verified missing links of the single Yablokova source chain."""
import argparse
import json
import math
import runpy
from pathlib import Path
from shapely import unary_union,make_valid,constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,box
HERE=Path(__file__).resolve().parent
OLD=HERE.parent/"yablokova-school-link"
ADVANCE=HERE.parent/"yablokova-public-advance"
COMMON=runpy.run_path(str(OLD/"compile.py"))
ribbon=COMMON["ribbon"]

def read(p):
    return json.loads(p.read_text(encoding="utf-8"))

def triangles(geometry):
    # Preserve the independently published NE five-decimal edge vertices;
    # normal millimetre rounding would alter one stakeholder's cap.
    polys=make_valid(geometry)
    out=[]
    for p in getattr(polys,"geoms",[polys]):
        if p.geom_type!="Polygon":
            continue
        for t in constrained_delaunay_triangles(p).geoms:
            if t.area < .0000125:
                continue
            out.append(sorted([round(x,5),round(z,5)] for x,z in t.exterior.coords[:3]))
    return sorted(out)

def face_polygon(a,b,tx,tz,sgn):
    return Polygon([a,b,[b[0]+tx*350*sgn,b[1]+tz*350*sgn],[a[0]+tx*350*sgn,a[1]+tz*350*sgn]])

def main():
    s=read(HERE/"source.json")
    prev=read(ADVANCE/"public-advance.source.json")
    pts=s["originalRun"]
    assert s["ownedSourceRange"]==[7,12]
    assert pts[0]==prev["road"]["points"][-1]
    a,b=s["edgeSupport"]["northeastCap"]
    cx,cz=(a[0]+b[0])/2,(a[1]+b[1])/2
    assert math.dist((cx,cz),pts[-1])<.00002
    def old_plane(path,keys):
        old=read(path)
        return unary_union([Polygon([(x/1000,z/1000) for x,z in t])
          for c in old["cells"].values() for k,triangles in c.items() if k in keys for t in triangles])
    prev_road=old_plane(ADVANCE/"public-advance.generated.json",{"road","roadSeam"})
    shkolnaya=old_plane(OLD/"school-link.generated.json",{"352128"})
    before,after=[s["edgeSupport"][k] for k in ("precedingVertex6","followingVertex13")]
    width=s["widthM"]
    # Build the actual bend about vertex 12, then trim with the NE builder's
    # already-rendered perpendicular cap, not with a guessed turning angle.
    # A finite extension of the outer surface onto the cap guarantees both
    # edge vertices remain even with source projection rounding.
    tx,tz=after[0]-cx,after[1]-cz
    l=math.hypot(tx,tz);tx/=l;tz/=l
    northeast=face_polygon(a,b,tx,tz,1)
    edge=LineString([a,b])
    cap_guard=face_polygon(a,b,tx,tz,-1).intersection(edge.buffer(.005,cap_style="flat"))
    full=ribbon([before,*pts,after],width)
    # This removes the previously covered halves in both directions. The
    # remaining north shoulder fill belongs to the same turning pavement.
    patch=full.union(cap_guard).difference(northeast).difference(unary_union([prev_road,shkolnaya]))
    # No slivers from subtracting previously rounded surfaces at vertex 6.
    x0,z0=pts[0]
    dx,dz=pts[1][0]-x0,pts[1][1]-z0
    ll=math.hypot(dx,dz);dx/=ll;dz/=ll
    cut=[x0-dx*.09,z0-dz*.09]
    begin=face_polygon([cut[0]-dz*20,cut[1]+dx*20],[cut[0]+dz*20,cut[1]-dx*20],dx,dz,1)
    patch=patch.intersection(begin)
    by={}
    w,south,e,n=patch.bounds
    for x in range(math.floor(w/96),math.floor(e/96)+1):
        for z in range(math.floor(south/96),math.floor(n/96)+1):
            t=triangles(patch.intersection(box(96*x,96*z,(x+1)*96,(z+1)*96)))
            if t:
                by[f"x{x}-z{z}"]=t
    bounds={}
    for c,ts in by.items():
        p=[p for tri in ts for p in tri]
        bounds[c]=[f(q[k] for q in p)+d for f,d in ((min,-.0002),(max,.0002)) for k in (0,1)]
    blocks=[]
    for f in (HERE.parent/"yablokova-housing-strip").glob("*.source.json"):
        for p in read(f)["parts"]:
            blocks.extend(Polygon(g["ring"]) for fragment in p["fragments"] for g in fragment["polygons"])
    housing=unary_union(blocks)
    metrics=dict(lengthM=round(LineString(pts).length,6),areaM2=round(patch.area,6),southGapM=round(patch.distance(prev_road),8),
        northCapGapM=round(patch.distance(edge),8),overlapPriorM2=round(patch.intersection(prev_road.union(shkolnaya)).area,8),
        overlapNortheastM2=round(patch.intersection(northeast).area,8),overlapHousingM2=round(patch.intersection(housing).area,8))
    if metrics["overlapHousingM2"]>.01:
        raise ValueError(f"Street hits existing source homes: {metrics}")
    return {"cells":by,"bounds":bounds,"metrics":metrics}

if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--check",action="store_true")
    path=HERE/"generated.json"
    output=json.dumps(main(),separators=(",",":"),sort_keys=True)+"\n"
    if cli.parse_args().check:
        assert path.read_text(encoding="utf-8")==output, "Source or generated output changed"
    else:
        path.write_text(output,encoding="utf-8")
