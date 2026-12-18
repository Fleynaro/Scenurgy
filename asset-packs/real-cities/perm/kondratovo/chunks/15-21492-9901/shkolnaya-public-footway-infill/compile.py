"""Bake public street-footway infill without re-emitting a prior sector's surfaces."""
import argparse
import json
import math
import runpy
from pathlib import Path
from shapely import unary_union
from shapely.geometry import LineString,Polygon,box
HERE=Path(__file__).resolve().parent
SCHOOL=HERE.parent/"yablokova-school-link"
ART=HERE.parent/"artemyevskaya-source-link"
WEST=HERE.parent.parent/"15-21491-9901"/"yablokova-school-west-seam"
COMMON=runpy.run_path(str(SCHOOL/"compile.py"))
ribbon,tris=[COMMON[k] for k in ("ribbon","tris")]

def read(p):
    return json.loads(p.read_text(encoding="utf-8"))

def main():
    s=read(HERE/"source.json")
    prev=read(SCHOOL/"school-link.source.json")["walks"][1]["points"]
    assert s["joins"]["schoolOriginalEast"]==prev[0]
    assert s["joins"]["schoolOriginalWest"]==prev[-1]
    assert s["joins"]["westBranch"] in s["receiver"]["points"]
    assert s["joins"]["eastBranch"]==s["long"]["points"][0]
    def old_plane(path,keys=None):
        old=read(path)["cells"]
        if keys is None:
            rows=old.values()
        else:
            rows=(v for by in old.values() for k,v in by.items() if k in keys)
        return unary_union([Polygon([(x/1000,z/1000) for x,z in t]) for ts in rows for t in ts])
    sh_road=old_plane(SCHOOL/"school-link.generated.json",{"352128"})
    sh_walk=old_plane(SCHOOL/"school-link.generated.json",{"1773914","2253563","2197352"})
    ar_road=old_plane(ART/"generated.json",{"7874130"})
    ar_walk=old_plane(ART/"generated.json",{"1773914"})
    west_road=old_plane(WEST/"west-seam.generated.json")
    occupied=unary_union([sh_road,sh_walk,ar_road,ar_walk,west_road])
    limits=Polygon(s["cornersEnu"]).buffer(-.001)
    patches={}
    for key in ["west","receiver","east","long"]:
        path=s[key]["points"]
        if key=="west":
            # 39.67 mm archived same-ID trim: both ends remain unchanged.
            path=[s["joins"]["schoolOriginalWest"],*path]
        patches[s[key]["id"]]=ribbon(path,s[key]["widthM"]).intersection(limits).difference(occupied)
        occupied=occupied.union(patches[s[key]["id"]])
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
    for key in ("west","receiver","east","long"):
        line=s[key]
        metrics[line["id"]+"LengthM"]=round(LineString(line["points"]).intersection(limits).length,6)
    result=unary_union(list(patches.values()))
    metrics.update(westSchoolGapM=round(patches["2197352"].distance(sh_walk),8),
        eastSchoolGapM=round(patches["9677785"].distance(sh_walk),8),
        westBranchGapM=round(patches["2197352"].distance(patches["18383616"]),8),
        eastBranchGapM=round(patches["9677785"].distance(patches["1639692"]),8),
        overlapRoadM2=round(result.intersection(sh_road.union(ar_road).union(west_road)).area,8),
        overlapEarlierWalkM2=round(result.intersection(sh_walk.union(ar_walk)).area,8),
        overlapHousingM2=round(result.intersection(housing).area,8))
    if metrics["overlapHousingM2"]>.01:
        raise ValueError(f"Footway clips an existing source house: {metrics}")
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
