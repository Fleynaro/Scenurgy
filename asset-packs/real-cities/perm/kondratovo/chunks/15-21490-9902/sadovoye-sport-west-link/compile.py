"""Generate the photographed gap along the west side of Krasava.
No road graph or collision metadata is set by this geometry."""
from pathlib import Path
from math import floor,ceil,hypot
import argparse
import json
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString,Point,Polygon,box
from shapely.ops import unary_union,substring

HERE=Path(__file__).resolve().parent
S=json.loads((HERE/"source.json").read_text(encoding="utf-8-sig"))
O={int(k):v for k,v in S["rows"].items()}
axis=lambda k:LineString(O[k]["lines"][0])
reach=S["pavedReachNorthing"]
X0,X1=-233,-162
road=axis(132).reverse() # Archive runs north to south; normalize side offsets first.
original=LineString(O[186]["lines"][0][3:15])
lane=axis(116)
southern=axis(109)
fence=LineString(O[873]["line"])
west_entrance=axis(162)
def strip(height):
    return box(X0,reach[0],X1,height)
# Rounded photo curbs sit right of the unmodified class-7 road, not
# on top of it. The exact source footway line continues through the gap;
# a thin positive-side strip fills small archived transverse deviations.
carriage=unary_union([road.buffer(3.25,join_style="mitre"),lane.buffer(2.12,join_style="mitre"),
                      southern.buffer(2.12,join_style="mitre"),west_entrance.buffer(3.25,join_style="mitre")])
ribbon=lambda L,w:Polygon(list(L.coords)+list(L.offset_curve(-w,join_style="mitre").coords)[::-1]).buffer(0)
old_axis=LineString([[-192,123.97],[-181.34,142.56],[-174.36,153.66],[-170.19,158.74],[-164.48,162.55],[-154.96,166.99],[-114.33,181.95],[-96,188.47]])
old_axis=substring(old_axis,35,91)
# Matches the existing close strip from t=35. Work stops at its original
# shoulder cap; it never replaces the surveyed rail or parks layer.
old_edge=lambda w:old_axis.offset_curve(-w,join_style="mitre")
old_clip=Polygon(list(old_edge(3.24).coords)+list(old_edge(6.23).coords)[::-1]).buffer(0)
# Keep the previously accepted 37.1 m photo-verge exactly, rather than layering two curb profiles.
# Retain the checked earlier painted-road package's measured east-side shoulder
# and sidewalk. Same stations/radii as northwest-checker-verges.ts; a 5 mm
# conservative margin at mitres avoids intersections with its existing curb.
checker=LineString([[-215.94,86.38],[-208.64,97.17],[-192.45,123.19],[-181.34,142.56]])
checker_strip=ribbon(substring(checker,9.5,46.6),4.595)
protected=carriage.union(old_clip).union(checker_strip)
walk=ribbon(road,4.66).union(original.buffer(.70,cap_style="flat",join_style="mitre")).intersection(strip(reach[-1])).difference(protected)
# A broader hard apron really breaks the side at the north entrance.
# Keep it separate from the archived vehicle road, and omit it in routing.
apron=Polygon([(-187.36,123.89),(-179.21,126.58),(-178.80,134.94),(-181.55,135.36)]).difference(protected).difference(walk)
westward=lambda y:LineString([(-239,y),(-145,y)])
wall_lawn=Polygon(list(fence.coords)+list(fence.offset_curve(.95,join_style="mitre").coords)[::-1]).buffer(0)
lawn=wall_lawn.intersection(strip(151.6)).difference(protected).difference(walk.union(apron))
assert walk.area>120
assert old_clip.intersection(walk).area<1e-8
assert protected.intersection(walk.union(lawn).union(apron)).area<1e-8

R=lambda f:round(f,6)
cells={}
area={}
for key,g in [("walk",walk),("apron",apron),("lawn",lawn)]:
    w,s,e,n=g.bounds;acc=0
    for a in range(floor(w/96),floor(e/96)+1):
        for b in range(floor(s/96),floor(n/96)+1):
            t=g.intersection(box(96*a,96*b,96*(a+1),96*(b+1)))
            if t.area<1e-7:continue
            ts=[[[R(v),R(w)] for v,w in list(q.exterior.coords)[:3]] for q in constrained_delaunay_triangles(t).geoms if q.area>1e-9]
            assert abs(sum(Polygon(r).area for r in ts)-t.area)<.001
            acc+=t.area
            cells.setdefault(f"x{a}-z{b}",{})[key]=ts
    area[key]=R(acc)
def segments(g,maxw,kind):
    ls=[]
    for q in (g.geoms if hasattr(g,"geoms") else [g]):
        if not isinstance(q,LineString) or q.length<.23:continue
        for a,b in zip(q.coords,list(q.coords)[1:]):
            t=LineString([a,b])
            if t.length<.13:continue
            n=ceil(t.length/maxw)
            for i in range(n):
                p0,p1=[t.interpolate(k/n,normalized=True) for k in (i,i+1)]
                if p0.distance(p1)<.13:continue
                ls.append(LineString([p0,p1]))
    for l in ls:
        m=l.interpolate(.5,normalized=True)
        cells.setdefault(f"x{floor(m.x/96)}-z{floor(m.y/96)}",{}).setdefault(kind,[]).append([[R(x),R(z)] for x,z in l.coords])
    return ls
gaps=unary_union([box(X0,a,X1,b) for a,b in S["openFenceCutsNorthing"]])
foot=road.offset_curve(-3.37,join_style="mitre").intersection(strip(153.0)).difference(lane.buffer(2.23).union(southern.buffer(2.23)).union(old_clip).union(checker_strip).union(gaps))
curbs=segments(foot,1.35,"curb")
s,n=S["fenceReachNorthing"]
rails=segments(fence.intersection(box(X0,s,X1,n)).difference(gaps).difference(lane.buffer(2.30)).difference(old_clip),3.12,"rail")
receipt={
 "cells":cells,"areaM2":area,"bodyNorthingM":reach,"axisRetained":True,"overlapWithOlderWalkM2":R(walk.intersection(old_clip).area),
 "overlapFootwayCarriagewayM2":R(walk.intersection(carriage).area), "overlapPriorCheckerM2":R(walk.intersection(checker_strip).area), "westErrantWalkAreaM2":R(walk.intersection(ribbon(road.reverse(),9)).area), "overlapPriorCheckerCurbM":R(sum(p.intersection(checker_strip).length for p in curbs)),"northSeamDistanceM":R(walk.distance(old_clip)),
 "footwayCurbM":R(sum(p.length for p in curbs)),"photographedFenceM":R(sum(p.length for p in rails)),"routingChanged":False
}
args=argparse.ArgumentParser();args.add_argument("--check",action="store_true")
p=HERE/"link.generated.json";out=json.dumps(receipt,sort_keys=True,separators=(",",":"))+"\n"
if args.parse_args().check:assert out==p.read_text(encoding="utf-8")
else:p.write_text(out,encoding="utf-8")
print({k:v for k,v in receipt.items() if k!="cells"},sorted(cells))