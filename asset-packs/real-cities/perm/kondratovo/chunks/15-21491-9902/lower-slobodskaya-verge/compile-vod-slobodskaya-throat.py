"""Fit only the photographed west asphalt flare at the existing Slobodskaya mouth.

The fixed mask records the actual rendered neighbouring road, walk, apron and
curb triangles for this little area, not the underlying panorama archive.
"""
import argparse,json,math
from pathlib import Path
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point
from shapely.ops import unary_union

here=Path(__file__).resolve().parent
ap=argparse.ArgumentParser(description=__doc__);ap.add_argument("--check",action="store_true");args=ap.parse_args()
read=lambda p:json.loads(p.read_text(encoding="utf-8-sig"))
mask=read(here/"vod-slobodskaya-throat.mask.json")
road=read(here.parent/"lower-slobodskaya-road/source.json")["roads"]["16017385"]["enu"]
lane=LineString(road[::-1])
assert lane.coords[0]==tuple(mask["publicJunction"])
def point(s,w):
    p=lane.interpolate(s);a=lane.interpolate(max(0,s-.01));b=lane.interpolate(min(lane.length,s+.01))
    l=math.dist((a.x,a.y),(b.x,b.y));return (p.x-(b.y-a.y)*w/l,p.y+(b.x-a.x)*w/l)
# Width and wear are exterior estimates from the three local street views.
# The additions stop on the west side; the east shoulder is untouched.
profile=[(1.1,-3.3),(3.3,-4.75),(6.1,-5.55),(8,-5.95),(9.7,-5.62),(12.3,-4.76),
         (15.1,-4.35),(18.4,-3.72),(19.64,-3.35),(22,-2.8)]
proposed=Polygon([point(s,w) for s,w in profile]+[point(22,-1.7),point(19.64,-1.7),point(1.1,-1.7)])
assert proposed.is_valid
old=unary_union([Polygon(t) for r in mask["surfaces"] for t in r["triangles"]])
apron=proposed.difference(old.buffer(.002))
assert apron.is_valid and 15<apron.area<36 and apron.intersection(old).area<1e-8
ground=read(here/"verge.generated.json")["cells"]["x4-z3"]
zs={k:unary_union([Polygon(t) for t in ground.get(k,[])]) for k in ["soil","turf"]}
def polys(g):
    if g.geom_type=="Polygon" and not g.is_empty:
        yield g
    elif hasattr(g,"geoms"):
        for p in g.geoms:yield from polys(p)
def triangles(g):
    out=[]
    for p in polys(g):
        for t in constrained_delaunay_triangles(p).geoms:
            if t.area>1e-8:out.append([[round(x,6),round(y,6)] for x,y in list(t.exterior.coords)[:3]])
    assert abs(sum(Polygon(t).area for t in out)-g.area)<.00025
    return out
# A few subtle existing wear patches are modelled in the new pale surface;
# they are level pigment, not depressions or additional driving geometry.
wear=[]
for s,o,w,h in [(4.8,-4.16,.47,1.10),(7.22,-4.62,.63,1.29),(9.59,-4.34,.40,.88),(14.6,-3.64,.52,1.30)]:
    wear.append(Polygon([point(s-h,o),point(s-h*.65,o-w),point(s+h*.2,o-w*.77),point(s+h,o+w*.36),point(s+h*.38,o+w)]))
wear=unary_union(wear).intersection(apron.buffer(-.03))
keep=[i for i,p in enumerate(ground.get("tuft",[])) if apron.distance(Point(*p[:2]))>.14]
out={"schema":"scenurgy.vodoprovodnaya-slobodskaya-throat.v1","source":"15/21491/9902#160","cell":"x4-z3",
     "axisShiftsM":0,"pavedOverlapM2":0,"replacedSoilM2":round(zs["soil"].intersection(apron).area,6),
     "replacedTurfM2":round(zs["turf"].intersection(apron).area,6),
     "addedAsphaltM2":round(apron.area,6),"paved":triangles(apron.difference(wear)),"dryWear":triangles(wear),
     "clipped":{k:triangles(g.difference(apron)) for k,g in zs.items()},"keepTuftIndices":keep}
dst=here/"vod-slobodskaya-throat.generated.json"; raw=json.dumps(out,separators=(",",":"),sort_keys=True,allow_nan=False)+"\n"
if args.check:assert dst.read_text(encoding="utf-8")==raw
else:dst.write_text(raw,encoding="utf-8",newline="\n")
print({k:v for k,v in out.items() if k not in ["paved","dryWear","clipped","keepTuftIndices"]})
