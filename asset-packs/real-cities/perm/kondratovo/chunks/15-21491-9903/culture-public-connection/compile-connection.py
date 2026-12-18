"""Compile only the visible pavement needed to join two known walk ends.

No image use/network dependency or writes to the original source geometry.
Coordinates are in the fixed shared WGS84/ENU plane; exact archive drive and
crossing paths stay independent of the photographed appearance offsets.
"""
import argparse
import json
import math
import runpy
from pathlib import Path
from shapely.geometry import Polygon, box
from shapely.ops import unary_union

HERE=Path(__file__).resolve().parent
SRC=HERE.parent/"archive-inventory.json"
LINK=runpy.run_path(str(HERE.parents[1]/"sadovoe-ring-corridor"/"compile-connector.py"))
COVER=LINK["LIB"]["archive_cover"]
M=LINK["LIB"]["metres"]
TRI=LINK["triangle_data"]
OUT=HERE/"connection.generated.json"
# Public flare evident between the bright paint and both roadside sidewalks.
# Existing land, paving and the ordinary geometry of the neighboring street
# are clipped out, not just textured over the actual urban layout.
WING=(
    (266.15,-148.22),(267.51,-145.46),(269.43,-144.25),
    (271.76,-143.92),(274.18,-143.71),(275.98,-144.00),(277.78,-145.16),
    (278.19,-147.75),(277.78,-149.45),(276.74,-150.72),
    (275.07,-151.28),(273.36,-152.05),(271.97,-152.24),
    (269.63,-152.44),(267.72,-152.44),(266.62,-151.80),(265.82,-150.57),
)
PADS={
    "north":((271.82,-143.93),(271.83,-141.16),(272.66,-140.68),(273.79,-140.78),
             (274.57,-141.49),(274.50,-143.90),(273.22,-144.19)),
    "south":((268.98,-152.19),(269.78,-151.72),(271.60,-151.99),(273.28,-151.94),
             (273.42,-153.90),(272.67,-154.30),(270.24,-154.13),(269.20,-153.84)),
}
PATHS=("10268461","18834616")
ROAD="20308041"


def first_lip(a,b):
    e,n=a;dx,dn=b[0]-e,b[1]-n;size=math.hypot(dx,dn)
    t=(dx/size,dn/size)
    def p(l,s):return (e-t[0]*l-t[1]*s,n-t[1]*l+t[0]*s)
    return Polygon([p(0,-.8),p(1.52,-.8),p(1.52,.8),p(0,.8)])


def compile_data():
    a=json.loads(SRC.read_text(encoding="utf8"));features=a["streets"]
    fg={f["id"]:f for f in features}
    source=[M(fg[x]["lines"][0])[:2] for x in PATHS]
    assert M(fg["13259950"]["lines"][0])==[p[0] for p in source]
    cell=box(192.,-192.,288.,-96.)
    raw=[first_lip(p,q).intersection(cell) for p,q in source]
    rawpads={k:Polygon(v).intersection(cell) for k,v in PADS.items()}
    exclude=unary_union([*raw,*rawpads.values()])
    whole=Polygon(WING).intersection(cell)
    wing=whole.difference(COVER(features,whole).union(exclude))
    pads={k:v.difference(COVER(features,v).union(unary_union(raw))) for k,v in rawpads.items()}
    sides=[]
    for id,s,(p,q) in zip(PATHS,raw,source,strict=True):
        bank=s.difference(COVER(features,s))
        # Compute heights from the actual source endpoint to the point
        # where the added footway physically touches the paved road.
        dx,dn=q[0]-p[0],q[1]-p[1];L=math.hypot(dx,dn)
        f=lambda e,n:((p[0]-e)*dx+(p[1]-n)*dn)/L
        data=TRI(bank)
        far=max(.035,max(f(e/1000,n/1000) for t in data["triangles"] for e,n in t))
        def enc(e,n):
            h=.052-.027*min(1,max(0,f(e/1000,n/1000)/far))
            return [e,round(h*1000),n]
        sides.append({"id":id,"end":p,"areaM2":data["areaM2"],
                      "triangles":[[enc(e,n) for e,n in t] for t in data["triangles"]]})
    if not 8<wing.area<48 or any(x["areaM2"]<.06 for x in sides):
        raise ValueError("Unexpected pavement envelope")
    return {"date":"2025-09-15","axis":M(fg["13259950"]["lines"][0]),
            "wing":TRI(wing),"north":TRI(pads["north"]),"south":TRI(pads["south"]),"lips":sides}


if __name__=="__main__":
    cmd=argparse.ArgumentParser(description=__doc__);cmd.add_argument("--check",action="store_true")
    s=json.dumps(compile_data(),separators=(",",":"))+"\n"
    if cmd.parse_args().check:
        if s!=OUT.read_text(encoding="utf8"):raise SystemExit("Public crossing does not match its unchanged source")
    else:OUT.write_text(s,encoding="utf8")
