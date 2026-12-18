"""Fill only the photographed narrow roadside gap between previously checked clips."""
import argparse
import json
import math
import runpy
from pathlib import Path
from shapely.geometry import Polygon, Point, box
from shapely.ops import unary_union

HERE = Path(__file__).resolve().parent
S = json.loads((HERE / "evidence.json").read_text(encoding="utf-8"))
LINK = runpy.run_path(str(HERE.parents[1] / "sadovoe-ring-corridor" / "compile-connector.py"))
ARC = LINK["LIB"]
OUT = HERE / "banks.generated.json"
CELLS = [(3,-4),(3,-5),(4,-4),(4,-5)]


def compile_banks():
    src = json.loads((HERE.parent / "archive-inventory.json").read_text(encoding="utf-8"))["streets"]
    ids = {x["id"]: x for x in src}
    west, east = S["archiveRoad"]
    if ids[S["road"]]["lines"][0][-2:] != [[round(e*100),round(n*100)] for e,n in (west,east)]:
        raise ValueError("the eastern source road changed")
    gradient = (east[1]-west[1])/(east[0]-west[0])

    def north(e, off=0):
        return west[1]+(e-west[0])*gradient+off

    s = S["south"]
    south = lambda e: north(e,-3.249) + min(1,max(0,(e-s["returnFrom"])/(s["to"]-s["returnFrom"]))) * (s["contact"][1]-north(s["to"],-3.249))
    curve = [s["from"],s["returnFrom"],s["to"]]
    n = S["north"]
    ends = [n["from"],n["to"]]
    # At full/off, left and right combine into one continuous band. In
    # streaming, clip by both cell axes so a new cell never removes a sliver.
    left = Polygon([(e,north(e,3.255)) for e in ends] + [(e,north(e,5.84)) for e in reversed(ends)])
    right = Polygon([(e,south(e)) for e in curve] + [(e,north(e,-5.86)) for e in reversed(curve)])
    wing = Polygon([(s["returnFrom"],north(s["returnFrom"],-3.25*math.hypot(1,gradient))),
                    (s["to"],north(s["to"],-3.25*math.hypot(1,gradient))),tuple(s["contact"])])
    existing = [f for f in src if f["kind"] != "crossing"]
    def bare(p):
        return p.difference(ARC["archive_cover"](existing,p))
    grass = bare(unary_union([left,right])).difference(wing)
    pavement = bare(wing)
    if not (16 < grass.area < 125 and .025 < pavement.area < 3.4):
        raise ValueError((grass.area,pavement.area))

    R = S["rail"]
    # Join to the actual verified preceding post; keep the new posts on
    # published turf (ordinary spacing reconstructed, not a weld survey).
    def off(e):
        for (x,a),(y,b) in zip(R["offsets"],R["offsets"][1:]):
            if x<=e<=y:
                return a + (b-a)*(e-x)/(y-x)
        raise ValueError(e)
    x0,z0 = R["join"]
    rail = [(x0,z0)]+[(e,north(e,off(e))) for e in
        (x0+(R["end"]-x0)*i/R["intervals"] for i in range(1,R["intervals"]+1))]
    env = Polygon([(e/100,n/100) for e,n in ids[S["northGreen"]]["polys"][0]["rings"][0]])
    if not all(env.union(grass).buffer(.015).covers(Point(p)) for p in rail[1:]):
        raise ValueError("a reconstructed post would leave its supporting lawn")

    slabs = {}
    for x,z in CELLS:
        region = box(x*96,z*96,(x+1)*96,(z+1)*96)
        slabs[f"x{x}-z{z}"] = {"turf":LINK["triangle_data"](grass.intersection(region)),
                               "pave":LINK["triangle_data"](pavement.intersection(region))}
    return {"cells":slabs,"rail":[[round(e*1000),round(n*1000)] for e,n in rail]}


if __name__=="__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--check",action="store_true")
    content = json.dumps(compile_banks(),separators=(",",":"))+"\n"
    if ap.parse_args().check:
        if OUT.read_text(encoding="utf-8") != content:
            raise SystemExit("Local roadside seam geometry is out of date")
    else:
        OUT.write_text(content,encoding="utf-8")
