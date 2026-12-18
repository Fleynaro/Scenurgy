"""Generate the photographed verge in local metres without touching the parent asphalt.
Requires shapely 2.1 to regenerate. The committed mesh is data only."""
import argparse
import json
import math
import random
from pathlib import Path
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

HERE = Path(__file__).resolve().parent
load = lambda f: json.loads((HERE / f).read_text(encoding="utf-8-sig"))
j = load("source.json")
road = load(j["parentRoad"])
old = load("../lower-slobodskaya-road/surface.generated.json")
axis = LineString(road["roads"][j["road"]]["enu"])
g = Point(old["gateCrossing"])
origin = axis.project(g)
road_edge = road["newStreetWidthM"]/2
swath = j["profile"]

def coord(d, w):
    s = origin+d
    a,b = axis.interpolate(s-.04),axis.interpolate(s+.04)
    u,v=b.x-a.x,b.y-a.y
    l=math.hypot(u,v)
    p=axis.interpolate(s)
    return (p.x-v*w/l,p.y+u*w/l)

mask = unary_union([Polygon(t) for c in old["populatedCells"].values() for t in c.get("road",[])])
# Its last authoritative public footway contains the short corner at the
# Vodoprovodnaya junction; this mask keeps our shoulder off the real cap.
walk = LineString([(429.953,320.077),(468.035,363.286)]).buffer(.79,cap_style="flat")
source_main=LineString(road["roads"]["7678982"]["enu"]).buffer(3.25,cap_style="flat",join_style="mitre")
forbidden = unary_union([mask, walk, source_main])

def layer(sign, near, far):
    def chain(i):
        return [coord(r[0],sign*(road_edge+r[i] if isinstance(i,int) else road_edge)) for r in swath]
    a,b=chain(near),chain(far)
    p=Polygon(a+b[::-1])
    if not p.is_valid:p=p.buffer(0)
    return p.difference(forbidden)

# The west curb has a thin green ribbon behind a compacted margin. On
# the east, the earth swells around sporadic vegetation and thins to the
# taped corner; it is not a second driving lane.
soil=layer(1,None,3).union(layer(-1,None,4))
turf=layer(1,3,1).union(layer(-1,4,2)).difference(soil)
assert soil.intersection(forbidden).area<1e-8
assert turf.intersection(forbidden).area<1e-8
patches=[]
for i,(c,x,w,l) in enumerate(j["amendments"]):
    pts=[]
    for k in range(10):
        a=k*math.tau/10
        factor=.88+.16*math.cos(1.63*k + .79*i)+.055*math.sin(4*k+i)
        pts.append(coord(c+factor*l*math.cos(a),x+factor*w*math.sin(a)))
    patches.append(Polygon(pts))
paint_wear=unary_union(patches).intersection(mask)
assert paint_wear.difference(mask).area<1e-7

fmt=lambda x: round(x,6)
cells={}
area={}
for key,f in [("soil",soil),("turf",turf),("patch",paint_wear)]:
    lo,bot,hi,top=f.bounds
    acc=0
    for x in range(math.floor(lo/96),math.floor(hi/96)+1):
        for z in range(math.floor(bot/96),math.floor(top/96)+1):
            piece=f.intersection(box(96*x,96*z,96*(x+1),96*(z+1)))
            if piece.is_empty or piece.area<1e-7:
                continue
            tris=[]
            for tri in constrained_delaunay_triangles(piece).geoms:
                if tri.area<1e-9:continue
                tris.append([[fmt(a),fmt(b)] for a,b in list(tri.exterior.coords)[:3]])
            assert abs(sum(Polygon(t).area for t in tris)-piece.area)<1e-3
            acc+=piece.area
            cells.setdefault(f"x{x}-z{z}",{})[key]=tris
    area[key]=fmt(acc)

# Small procedural blades only within the surveyed appearance of the
# photographed turf. This is not a claim about exact stem positions.
rng=random.Random(16017385)
eligible=turf.buffer(-.15)
lo,bot,hi,top=eligible.bounds
for i in range(2300):
    x,z=rng.uniform(lo,hi),rng.uniform(bot,top)
    if not eligible.covers(Point(x,z)):continue
    key=f"x{math.floor(x/96)}-z{math.floor(z/96)}"
    row=cells.setdefault(key,{}).setdefault("tuft",[])
    if len(row)>=104:continue
    row.append([fmt(x),fmt(z),fmt(rng.uniform(.09,.24)),fmt(rng.uniform(0,math.tau)),i])
lo,hi=j["curb"]["visibleFromGateM"]
curb=[]
i=0
while lo<hi:
    end=min(lo+1.23,hi)
    a=coord(lo,j["curb"]["outerOffsetM"]+.028*math.sin(i*1.83))
    b=coord(end,j["curb"]["outerOffsetM"]+.028*math.sin(i*1.83+1))
    e=(a[0]+b[0])/2
    n=(a[1]+b[1])/2
    cell=f"x{math.floor(e/96)}-z{math.floor(n/96)}"
    cells.setdefault(cell,{}).setdefault("curb",[]).append([[fmt(v) for v in a],[fmt(v) for v in b]])
    curb.append(LineString([a,b]))
    lo=end+.042
    i+=1
out={"areaM2":area,"cells":cells,"curbMadeLengthM":fmt(sum(k.length for k in curb)),
     "noNewCarriageway":True,"asphaltOverlapM2":fmt((soil.union(turf)).intersection(mask).area),
     "allPatchesWithinRoad":True}
args=argparse.ArgumentParser()
args.add_argument("--check",action="store_true")
opts=args.parse_args()
raw=json.dumps(out,ensure_ascii=False,separators=(",",":"),sort_keys=True)+"\n"
dest=HERE/"verge.generated.json"
if opts.check:
    assert raw==dest.read_text(encoding="utf-8")
else:
    dest.write_text(raw,encoding="utf-8")
print({k:v for k,v in out.items() if k!="cells"},sorted(cells))
