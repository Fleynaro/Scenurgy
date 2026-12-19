"""Bake photo-readable lower Slobodskaya properties into 96 m Scenurgy cells."""
import argparse
import json
import math
from pathlib import Path
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

here = Path(__file__).resolve().parent
load = lambda f: json.loads((here / f).read_text(encoding="utf-8-sig"))
rec = load("source.json")
roads = load(rec["parentRoad"])
rp = load("../lower-slobodskaya-road/surface.generated.json")
axis = LineString(roads["roads"][rec["road"]]["enu"])
branch = LineString(roads["roads"][rec["connector"]]["enu"])
origin = axis.project(axis.intersection(branch))
gate_d = axis.project(Point(rp["gateCrossing"])) - origin
assert rec["southReachM"][1] + 4 < gate_d

def pos(d, w):
    s = origin+d
    u0,u1 = axis.interpolate(s-.08),axis.interpolate(s+.08)
    u,v=u1.x-u0.x,u1.y-u0.y
    l=math.hypot(u,v)
    p=axis.interpolate(s)
    return (p.x-v*w/l,p.y+u*w/l)

offset=roads["newStreetWidthM"]/2
road=unary_union([Polygon(t) for c in rp["populatedCells"].values() for t in c.get("road",[])])
previous=LineString([roads["baselineWestPreceding"],roads["baselineWestCut"]]).buffer(roads["oldMainWidthM"]/2,cap_style="flat")
prior_north=load("../lower-slobodskaya-verge/verge.generated.json")
other=unary_union([Polygon(t) for m in prior_north["cells"].values() for k in ("soil","turf","patch") for t in m.get(k,[])])
assert not road.is_empty
sides={1:"west",-1:"east"}
fences={d:LineString(r["line"]) for d,r in rec["boundaries"].items()}

def band(d, side, w):
    """Stop figure at a photo/profile width or the exact parcel boundary."""
    c=Point(pos(d,offset*side))
    tip=LineString([c, pos(d,(offset+w)*side)])
    cap=fences[sides[side]].intersection(tip)
    if not cap.is_empty:
        return tip.interpolate(max(0,tip.project(cap)-.15)).coords[0]
    return tip.coords[-1]

def make_strip(a,b,side,width_a,width_b):
    ds=[a+i*(b-a)/max(1,math.ceil((b-a)/.7)) for i in range(math.ceil((b-a)/.7)+1)]
    return Polygon([pos(d,side*offset) for d in ds]+[band(d,side,width_a+(width_b-width_a)*(d-a)/(b-a)) for d in ds[::-1]]).buffer(0)

blocked=road.union(previous).union(other)
aprons={}
limits={}
for row in rec["approaches"]:
    d,a,b=row["side"],*row["span"]
    h=row["lip"]
    access=make_strip(a-h,b+h,d,6.0,6.0)
    # Splay occurs near the asphalt. Rear edges are narrower than the curb cut.
    mouth=Polygon([pos(a-h,offset*d),pos(b+h,offset*d),band(b+row["rear"],d,6),band(a-row["rear"],d,6)]).buffer(0)
    g=access.intersection(mouth).difference(blocked)
    assert g.area>1
    aprons[row["kind"]]=aprons.get(row["kind"],Polygon()).union(g)
    limits.setdefault(d,[]).append((a-h,b+h))
hard=unary_union(list(aprons.values()))
turf=Polygon()
for west,sign in enumerate([1,-1],2):
    for (a,*wa),(b,*wb) in zip(rec["profile"],rec["profile"][1:]):
        turf=turf.union(make_strip(a,b,sign,wa[west-2],wb[west-2]))
turf=turf.difference(blocked).difference(hard)
# Reuse published road; these are faded, photo-visible strips on its surface.
bed=Polygon()
paint=[Polygon(),Polygon()]
for i,d in enumerate(rec["markers"]):
    bed=bed.union(Polygon([pos(d-1.10,-2.62),pos(d-1.10,2.64),pos(d+1.12,2.71),pos(d+1.12,-2.68)]))
    if i == 1:
        # Opposite photos resolve seven uneven bars. Preserve the existing
        # center and bed; image rays are not a survey of this street's grade.
        bars = rec["northMarkerReview"]["bars"]
        strips = []
        for lateral, width, length, drift, wear in bars:
            a, b = lateral-width/2, lateral+width/2
            lo, hi = d+drift-length/2, d+drift+length/2
            strip = Polygon([pos(lo,a),pos(hi,a+.026),pos(hi-.09,b),pos(lo+.037,b+.011)])
            strips.append(strip)
            paint[wear] = paint[wear].union(strip)
        assert len(unary_union(strips).geoms) == len(bars) == 7
        assert all(road.buffer(1e-7).covers(p) for p in strips)
    else:
        for j,w in enumerate([-2.29,-1.23,-.16,.90,1.97]):
            if j==2: continue # central bar nearly gone on the south witness
            w1=w+.26+.042*(j%3);t=.82+.08*(j%2)
            p=Polygon([pos(d-t,w),pos(d+t,w+.035),pos(d+t-.13,w1),pos(d-t+.055,w1+.015)])
            paint[j%2]=paint[j%2].union(p)
bed=bed.intersection(road)
paint=[p.intersection(bed) for p in paint]

fmt=lambda z:round(z,6)
cells={}
area={}
for k,g in {"turf":turf,**aprons,"bed":bed,"paintA":paint[0],"paintB":paint[1]}.items():
    acc=0
    xlo,zlo,xhi,zhi=g.bounds
    for x in range(math.floor(xlo/96),math.floor(xhi/96)+1):
        for z in range(math.floor(zlo/96),math.floor(zhi/96)+1):
            q=g.intersection(box(96*x,96*z,96*(x+1),96*(z+1)))
            if q.area<1e-8:continue
            ts=[[[fmt(x),fmt(z)] for x,z in list(tri.exterior.coords)[:3]] for tri in constrained_delaunay_triangles(q).geoms if tri.area>1e-9]
            assert abs(sum(Polygon(t).area for t in ts)-q.area)<.001
            cells.setdefault(f"x{x}-z{z}",{})[k]=ts
            acc+=q.area
    area[k]=fmt(acc)
for row in rec["curbs"]:
    d=row["side"]
    for a,b in row["ranges"]:
        while a < b-.12:
            c=min(b,a+1.16)
            p=pos(a,d*(offset+.13)); q=pos(c,d*(offset+.13))
            line=LineString([p,q])
            overlap=line.intersection(hard.buffer(.11)).length
            if line.intersection(road).length<1e-6 and overlap<1e-6:
                m=line.interpolate(.5,normalized=True)
                cells.setdefault(f"x{math.floor(m.x/96)}-z{math.floor(m.y/96)}",{}).setdefault("curb",[]).append([[fmt(k) for k in p],[fmt(k) for k in q]])
            a=c+.053

for ds,lateral,h in rec["shrubs"]:
    x,z=pos(ds,offset+lateral)
    if not turf.buffer(-.21).covers(Point(x,z)):continue
    cells.setdefault(f"x{math.floor(x/96)}-z{math.floor(z/96)}",{}).setdefault("shrub",[]).append([fmt(x),fmt(z),h])

# Fence style changes are photo estimates, but each member sits on the
# original parcel edge. The earlier smaller photo-tested 642 builder
# keeps ownership of its existing intervals.
old_east = LineString([(489.04482,172.77405),(466.616195,278.50344)])
exclude = []
for r in rec["fenceWitness"]["previousEastPictures"]:
    a,b = [axis.project(old_east.interpolate(r[k]))-origin for k in ("fromM","toM")]
    exclude.append((min(a,b)-.21,max(a,b)+.21))
def boundary_pt(d,si):
    probe=LineString([pos(d,0),pos(d,15*si)])
    p=fences[sides[si]].intersection(probe)
    if p.geom_type!="Point":raise ValueError((d,si,p.geom_type))
    return p
def kept(a,b,skip):
    for x,y in sorted(skip):
        if x>=b or y<=a:continue
        if a<x:yield (a,x)
        a=max(a,y)
    if b>a:yield (a,b)
fence_count=0
for si,side_name in sides.items():
    for a,b,style in rec["fenceWitness"][side_name]:
        for aa,bb in kept(a,b,exclude if si<0 else []):
            sections=max(1,math.ceil((bb-aa)/3.35)) if style in ("brick","ornamental") else 1
            for i in range(sections):
                p=boundary_pt(aa+(bb-aa)*i/sections,si)
                q=boundary_pt(aa+(bb-aa)*(i+1)/sections,si)
                if p.distance(q)<.15:continue
                l=LineString([p,q])
                assert l.distance(road)>.23 and l.distance(other)>.17
                m=l.interpolate(.5, normalized=True)
                cells.setdefault(f"x{math.floor(m.x/96)}-z{math.floor(m.y/96)}",{}).setdefault("fence",[]).append([[fmt(p.x),fmt(p.y)],[fmt(q.x),fmt(q.y)],style])
                fence_count+=1

out={
 "cells":cells,"areaM2":area,"visibleLaneReachM":fmt(rec["southReachM"][1]-rec["southReachM"][0]),
 "unchangedAxes":True,"overlapWithRoadM2":fmt(turf.union(hard).intersection(road).area),
 "overlapWithNorthVergeM2":fmt(turf.union(hard).intersection(other).area),
 "unobservedAccessAdded":False,"markingsWithinRoad":bed.difference(road).area<1e-8,
 "sourceFenceSections":fence_count,
 "curbLengthM":fmt(sum(LineString(x).length for m in cells.values() for x in m.get("curb",[]))),
}
assert out["overlapWithRoadM2"]==out["overlapWithNorthVergeM2"]==0 and out["markingsWithinRoad"]
payload=json.dumps(out,ensure_ascii=False,separators=(",",":"),sort_keys=True)+"\n"
p=argparse.ArgumentParser()
p.add_argument("--check",action="store_true")
dest=here/"south-frontage.generated.json"
if p.parse_args().check:
    assert payload==dest.read_text(encoding="utf-8")
else:
    dest.write_text(payload,encoding="utf-8")
print({k:v for k,v in out.items() if k!="cells"},sorted(cells))
