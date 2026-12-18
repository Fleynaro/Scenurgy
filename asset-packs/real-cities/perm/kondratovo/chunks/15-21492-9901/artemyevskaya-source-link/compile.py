"""Compile the signed Artemyevskaya road, walk and crossing inside only our east meridian."""
import argparse
import json
import math
import runpy
from pathlib import Path
from shapely import unary_union
from shapely.geometry import LineString,Polygon,box
HERE=Path(__file__).resolve().parent
OLD=HERE.parent/"yablokova-school-link"
COMMON=runpy.run_path(str(OLD/"compile.py"))
ribbon,tris=[COMMON[k] for k in ("ribbon","tris")]

def read(p):
    return json.loads(p.read_text(encoding="utf-8"))

def main():
    s=read(HERE/"source.json")
    prev=read(OLD/"school-link.source.json")
    assert s["road"]["points"][0] in prev["road"]["points"]
    assert s["walk"]["points"][1] in prev["walks"][1]["points"]
    assert s["crossing"]["points"][-1] == s["walk"]["points"][0]
    a,b=s["meridianEnu"]
    # The meridian projects to an almost straight north-south line at this
    # scale. A 1 mm inward tolerance protects rounding at the east cap.
    clip=Polygon([(a[0]-.001,a[1]),(b[0]-.001,b[1]),(a[0]-450,b[1]),(a[0]-450,a[1])])
    old=read(OLD/"school-link.generated.json")
    def old_plane(ids):
        return unary_union([Polygon([(x/1000,z/1000) for x,z in t])
          for c in old["cells"].values() for k,triangles in c.items() if k in ids for t in triangles])
    old_road=old_plane(["352128"])
    old_walk=old_plane(["2253563","2197352"])
    road=ribbon(s["road"]["points"],s["road"]["widthM"]).intersection(clip).difference(old_road)
    walk=ribbon(s["walk"]["points"],s["walk"]["widthM"]).intersection(clip).difference(unary_union([old_walk,old_road,road]))
    # Where the actual crossing traverses the asphalt, paint neutral bands.
    # This represents the mapped crossing, not surveyed existing paint geometry.
    p,q=s["crossing"]["points"]
    l=math.dist(p,q)
    def loc(d):
        return (p[0]+(q[0]-p[0])*d/l,p[1]+(q[1]-p[1])*d/l)
    contents=unary_union([ribbon([loc(k*.8+.28),loc(k*.8+.62)],s["crossing"]["widthM"]) for k in range(int(l/.8))])
    cross=contents.intersection(old_road.union(road))
    patches={"7874130":road,"1773914":walk,"4950460":cross}
    by={}
    for id,p in patches.items():
        w,a,e,b=p.bounds
        for x in range(math.floor(w/96),math.floor(e/96)+1):
            for z in range(math.floor(a/96),math.floor(b/96)+1):
                t=tris(p.intersection(box(96*x,96*z,(x+1)*96,(z+1)*96)))
                if t:
                    by.setdefault(f"x{x}-z{z}",{})[id]=t
    bounds={}
    for c,groups in by.items():
        p=[p for ts in groups.values() for tri in ts for p in tri]
        bounds[c]=[(f(q[k] for q in p)+d)/1000 for f,d in ((min,-.2),(max,.2)) for k in (0,1)]
    blocks=[]
    for f in (HERE.parent/"yablokova-housing-strip").glob("*.source.json"):
        for p in read(f)["parts"]:
            blocks.extend(Polygon(g["ring"]) for fragment in p["fragments"] for g in fragment["polygons"])
    housing=unary_union(blocks)
    metrics={f"{k}AreaM2":round(g.area,6) for k,g in patches.items()}
    for line in (s["road"],s["walk"]):
        id=line["id"];path=LineString(line["points"]).intersection(clip)
        metrics[id+"LengthM"]=round(path.length,6)
        metrics[id+"Terminal"]=list(path.coords[-1])
    metrics.update(roadJoinGapM=round(road.distance(old_road),8),walkJoinGapM=round(walk.distance(old_walk),8),
        overlapOldRoadM2=round(road.intersection(old_road).area,9),overlapOldWalkM2=round(walk.intersection(old_walk).area,9),
        overlapHousingM2=round(road.union(walk).intersection(housing).area,8))
    if metrics["overlapHousingM2"]>.01:
        raise ValueError(f"Street or walk clips an existing source house: {metrics}")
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
