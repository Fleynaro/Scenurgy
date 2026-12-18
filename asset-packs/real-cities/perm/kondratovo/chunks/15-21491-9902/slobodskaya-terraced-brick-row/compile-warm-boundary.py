"""Compile the small, externally visible facing and its outside paving."""
import argparse,json,math,runpy
from pathlib import Path
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString,Point,Polygon,shape
from shapely.ops import transform,unary_union
here=Path(__file__).resolve().parent
lib=runpy.run_path(str(here.parents[2]/"area/capture-area.py"))
ap=argparse.ArgumentParser(description=__doc__);ap.add_argument("page",type=Path)
page=json.loads(ap.parse_args().page.read_text(encoding="utf-8-sig"))
main=json.loads((here/"source.json").read_text(encoding="utf-8-sig"))["southRoad"]
assert page["tile"]=="15/21491/9902"
def get(i):return transform(lib["enu"],shape(next(o for o in page["features"] if o["source"]["index"]==i)["geometry"]))
fence=get(653)
def mid(a,b):return tuple((a[k]+b[k])*.5 for k in range(2))
r=list(fence.exterior.coords);a,b=mid(r[0],r[3]),mid(r[1],r[2])
L=math.dist(a,b);u=((b[0]-a[0])/L,(b[1]-a[1])/L);n=(u[1],-u[0])
def pt(s,d=0):return (a[0]+u[0]*s+n[0]*d,a[1]+u[1]*s+n[1]*d)
def point(t):return [round(float(q),6) for q in t]
def polys(a):return [Polygon([(x,z) for x,_,z in t]) for t in a]
def write(poly):
 return [[point(p) for p in list(t.exterior.coords)[:3]] for p in lib["geoms"](poly,"Polygon")
         for t in lib["geoms"](constrained_delaunay_triangles(p),"Polygon") if t.area>1e-8]
road=unary_union(polys(main["road"]));shoulder=unary_union(polys(main["shoulder"]));old=road.union(shoulder)
assert L>76 and main["lengthM"]>112
ranges=[[25.60,28.83,"brick"],[28.83,31.76,"brick"],[31.76,34.60,"brick"],[34.60,35.86,"closed"],
 [35.86,37.85,"brick"],[37.85,39.82,"brick"],[39.82,44.30,"closed"],[44.30,46.13,"brick"],[46.13,48.08,"brick"]]
assert all(fence.covers(Point(pt(s))) for r in ranges for s in r[:2])
lower,upper=39.81,44.31
mask=Polygon([pt(lower,.17),pt(upper,.17),pt(upper+.29,10.6),pt(lower-.15,10.6)])
pad=mask.difference(old)
# At the outward half the installed pavement divides the large drafting mask;
# keep only the polygon still touching the observed exterior apron at the wall.
pad=max((z for z in lib["geoms"](pad,"Polygon") if z.distance(Point(pt((lower+upper)/2,.28)))<.03),key=lambda p:p.area)
assert 13<pad.area<55 and pad.intersection(old).area<1e-8 and pad.intersection(fence).area<1e-8
assert pad.distance(shoulder)<1e-6 and pad.bounds[1]>77 and pad.bounds[3]<96
strip=pad.intersection(shoulder.buffer(.35))
pavers=pad.difference(strip)
out={"schema":"scenurgy.slobodskaya-warm-boundary.v1","sourceTile":page["tile"],"fenceIndex":653,"roadId":"16017385",
 "axis":[point(a),point(b)],"sourceSpanM":round(L,6),"ranges":ranges,
 "publicApron":{"areaM2":round(pad.area,6),"roadOverlapM2":round(pad.intersection(road).area,6),
  "fenceOverlapM2":round(pad.intersection(fence).area,6),"bounds":point(pad.bounds),
  "visiblePaving":write(pavers),"fadedConcreteLip":write(strip)},
 "observations":["1408459296_648985820_23_1759224874","1408459976_648988852_23_1759224881"],
 "interpretation":"static street-visible face; no opening, access mechanics or touches on the interior"}
(here/"warm-boundary.json").write_text(json.dumps(out,separators=(",",":"),allow_nan=False)+"\n",encoding="utf-8",newline="\n")
