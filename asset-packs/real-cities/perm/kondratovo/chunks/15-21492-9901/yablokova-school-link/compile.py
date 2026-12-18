"""Bake signed road and footway profiles from MapToGame ENU; no synthetic links."""
import argparse
import json
import math
import runpy
from pathlib import Path
from shapely import unary_union
from shapely.geometry import LineString, Polygon, box
HERE=Path(__file__).resolve().parent
OLD=HERE.parent/"yablokova-public-advance"
COMMON=runpy.run_path(str(OLD/"compile-public-advance.py"))
ribbon,tris=[COMMON[k] for k in ("ribbon","tris")]

def read(path):
    return json.loads(path.read_text(encoding="utf-8"))

def main():
    s=read(HERE/"school-link.source.json")
    prev=read(OLD/"public-advance.source.json")
    assert s["road"]["points"][-1] == prev["road"]["points"][-1] == s["join"]["node"]
    assert s["walks"][0]["points"][-1] in s["walks"][1]["points"]
    old_bake=read(OLD/"public-advance.generated.json")
    def old_plane(layer):
        return unary_union([Polygon([(x/1000,z/1000) for x,z in triangle])
                           for cell in old_bake["cells"].values() for k,triangles in cell.items()
                           if k.startswith(layer) for triangle in triangles])
    prev_road,prev_walk=[old_plane(k) for k in ("road","walk")]
    road=ribbon(s["road"]["points"],s["road"]["widthM"]).difference(prev_road)
    walk0,walk1=[ribbon(v["points"],v["widthM"]) for v in s["walks"]]
    joint=unary_union([road,prev_road,prev_walk])
    first=walk0.difference(joint)
    second=walk1.difference(joint.union(first))
    by_cell={}
    patches={s["road"]["id"]:road,s["walks"][0]["id"]:first,s["walks"][1]["id"]:second}
    for key,p in patches.items():
        w,a,e,b=p.bounds
        for x in range(math.floor(w/96),math.floor(e/96)+1):
            for z in range(math.floor(a/96),math.floor(b/96)+1):
                clipped=tris(p.intersection(box(x*96,z*96,(x+1)*96,(z+1)*96)))
                if clipped:
                    by_cell.setdefault(f"x{x}-z{z}",{})[key]=clipped
    bounds={}
    for k,v in by_cell.items():
        points=[p for section in v.values() for tri in section for p in tri]
        # Include the 1 mm source round-trip and float32 upload at kilometre scale.
        bounds[k]=[(f(p[j] for p in points)+d)/1000 for f,d in ((min,-.2),(max,.2)) for j in (0,1)]
    metrics={f"{k}AreaM2":round(g.area,6) for k,g in patches.items()}
    for line in [s["road"], *s["walks"]]:
        metrics[line["id"]+"LengthM"]=round(LineString(line["points"]).length,6)
    metrics.update(overlapOldRoadM2=round(road.intersection(prev_road).area,9),
        overlapOldWalkM2=round(unary_union([first,second]).intersection(prev_walk).area,9),
        junctionGapM=round(road.distance(prev_road),8))
    # Do not silently shave five real houses to fit a road buffer.
    shells=[]
    for f in (HERE.parent/"yablokova-housing-strip").glob("*.source.json"):
        for p in read(f)["parts"]:
            shells.extend(Polygon(x["ring"]) for fragment in p["fragments"] for x in fragment["polygons"])
    for k,patch in patches.items():
        overlap=patch.intersection(unary_union(shells)).area
        metrics[k+"HouseOverlapM2"]=round(overlap,7)
        if overlap>.01:
            raise ValueError(f"{k} overlaps a transferred building ({overlap:.3f} m²)")
    return {"cells":by_cell,"bounds":bounds,"metrics":metrics}

if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--check",action="store_true")
    path=HERE/"school-link.generated.json"
    output=json.dumps(main(),separators=(",",":"),sort_keys=True)+"\n"
    if cli.parse_args().check:
        assert path.read_text(encoding="utf-8")==output, "Source or generated output changed"
    else:
        path.write_text(output,encoding="utf-8")
