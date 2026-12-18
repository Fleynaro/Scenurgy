"""Read the original public street survey and splice only its visible drive mouth.

This offline fit has no writes to source four corner points, street topology,
parking, critical access or archived panorama files. WKT/archive geometry is
not a photogrammetric elevation survey; offsets fit the photographed sidewalk.
"""
import argparse
import json
import math
import runpy
from pathlib import Path
from shapely.geometry import Polygon, Point
from shapely.ops import unary_union

HERE=Path(__file__).resolve().parent
TS_SURVEY=HERE.parent/"survey.ts"
OUT=HERE/"landing.generated.json"
LIB=runpy.run_path(str(HERE.parents[2]/"sadovoe-ring-corridor"/"compile-connector.py"))
TRI=LIB["triangle_data"]
RIBBON=LIB["LIB"]["ribbon"]
ROAD_Y,WALK_Y=.026,.081
RAMP_M=.92
WALK="road-10020422-0-0"
DRIVE="road-10644969-0-0"

# The native old walk uses 1.75 m exactly. Keep that shape at both
# measured cut sections, opening at the broad bench-side footway only.
TABLE=(
    (-73.20,-25.83,-21.23), (-75.03,-26.06,-21.13),
    (-78.15,-26.20,-21.12), (-81.29,-26.47,-21.31),
    (-82.58,-26.97,-22.02), (-83.68,-27.17,-22.53),
    (-86.73,-27.06,-22.66), (-88.15,-26.63,-23.79),
)
BOUNDS=(-71.60,-90.92)


def raw_source():
    text=TS_SURVEY.read_text(encoding="utf8")
    return json.loads(text[text.index(" = {")+3:text.rindex("};")+1])


def station(points,north):
    for i,(a,b) in enumerate(zip(points,points[1:])):
        if not a[1]<north<b[1]:
            continue
        de,dn=b[0]-a[0],b[1]-a[1]
        m=math.hypot(de,dn)
        e=a[0]+de*(north-a[1])/dn
        d=(-dn*.875/m,de*.875/m)
        return i,(e,north),(e+d[0],north+d[1]),(e-d[0],north-d[1])
    raise ValueError("Cut must stay inside the actual archival walking segment")


def compile_land():
    doc=raw_source()
    items={o["key"]:o for o in doc["objects"]}
    walk=items[WALK]["paths"][0];drive=items[DRIVE]["paths"][0]
    assert doc["tile"]["y"]==9903
    # Old path runs south→north. The shared drive always keeps its exact
    # independent opposite-side bank and junction points.
    ia,a,wl,wr=station(walk,BOUNDS[0])
    ib,b,sl,sr=station(walk,BOUNDS[1])
    keep_n=[a,*walk[ia+1:]]
    keep_s=[*walk[:ib+1],b]
    span=Polygon([wl,*[(l,n) for n,l,r in TABLE],sl,sr,*[(r,n) for n,l,r in reversed(TABLE)],wr])
    hard=unary_union(RIBBON(drive,4.15))
    turf=unary_union([Polygon(x["paths"][0],x["paths"][1:]) for x in items.values() if x["kind"]=="lawn" and x["paths"]])
    land=span.difference(hard.union(turf))
    ramp_area=hard.buffer(RAMP_M,quad_segs=4)
    ramp=land.intersection(ramp_area); flat=land.difference(ramp_area)
    assert 44<flat.area<75 and 5<ramp.area<11
    assert hard.covers(Point(-25.11,-85.2))
    def elev0(e,n): return WALK_Y
    def elev1(e,n): return ROAD_Y+(WALK_Y-ROAD_Y)*min(1,hard.distance(Point(e,n))/RAMP_M)
    def bake(g, height):
        v=TRI(g)
        return {"areaM2":v["areaM2"],"triangles":[[[e,round(height(e/1000,n/1000)*1000),n] for e,n in q] for q in v["triangles"]]}
    return {
      "sourceWalk":WALK,"sourceDrive":DRIVE,"scene":"2025-09-15","sourceSha256":doc["sourceSha256"],
      "northKeep":keep_n,"southKeep":keep_s,"northCut":[wl,wr],"southCut":[sl,sr],
      "northMouth":bake(flat,elev0),"surfaceLips":bake(ramp,elev1),
      "dateSurveyIds":["1408409260_649002731_23_1759225568","1408409051_649005527_23_1759225562","1408407327_649005235_23_1759224183"],
    }


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--check",action="store_true")
    s=json.dumps(compile_land(),separators=(",",":"))+"\n"
    if p.parse_args().check:
        if s!=OUT.read_text(encoding="utf8"):raise SystemExit("Verified walk mouth has changed")
    else:OUT.write_text(s,encoding="utf8")
