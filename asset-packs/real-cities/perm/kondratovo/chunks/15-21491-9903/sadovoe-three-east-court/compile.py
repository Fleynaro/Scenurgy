"""Clip four photographed approach pads against the original carriageway and building."""
import argparse, json, math, runpy
from pathlib import Path
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
H=Path(__file__).resolve().parent
T=H.parent
read=lambda p: json.loads(p.read_text(encoding="utf-8-sig"))
S=read(H/"source.json"); A=S["source"]
profile=S["porchApproaches"]
ring=read(T/"southeast-first-pass/residential-three.source.json")["parts"][0]["polys"][0]["rings"][0]
house=Polygon([(x/100,z/100) for x,z in ring])
keys={j["path"] for j in profile}
cover=runpy.run_path(str(T.parent/"south-pedestrian-crossings"/"compile-aprons.py"))["archive_cover"]
archive=read(T/"archive-inventory.json")["streets"]
window=box(410,-469,451,-422)
existing_archive=cover([f for f in archive if f["kind"] in ("road","parking","walk") and f["id"] not in keys],window)
compiler=runpy.run_path(str(T.parent/"south-pedestrian-crossings"/"compile-aprons.py"))
drive=LineString(A["14816743"][0]["l"][0][19:21])
turn=LineString(A["18978027"][0]["l"][0])
assert drive.coords[-1]==turn.coords[0]
original=unary_union(compiler["ribbon"](list(drive.coords),4.2)+compiler["ribbon"](list(turn.coords),4.2))
road_hole=original.intersection(box(437,-438,446,-398)).difference(existing_archive.union(house))
existing=existing_archive.union(road_hole)
assert road_hole.area>85 and road_hole.distance(existing_archive)<1e-5
assert road_hole.intersection(existing_archive).area<1e-6
def triangulate(p):
    tris=[[[round(x,6),round(y,6)] for x,y in list(t.exterior.coords)[:3]] for t in constrained_delaunay_triangles(p).geoms if t.area>1e-8]
    assert abs(sum(Polygon(t).area for t in tris)-p.area)<.001
    return tris
mark=lambda n:round(n,6)
corners={}
def face(j):
    i=j["edge"]
    a,b=ring[i],ring[(i+1)%len(ring)]
    d=math.dist(a,b)
    u=((b[0]-a[0])/d,(b[1]-a[1])/d)
    n=(-u[1],u[0])
    c=(a[0]/100+u[0]*j["atM"],a[1]/100+u[1]*j["atM"])
    return c,u,n
def translated(c,u,n,f,r):
    return [c[0]+u[0]*f+n[0]*r,c[1]+u[1]*f+n[1]*r]
all_landings=[]
for j in profile:
    c,u,n=face(j)
    w=j["roofWidth"]*.5
    all_landings.append(Polygon([translated(c,u,n,k,h) for k,h in [(-w,0),(w,0),(w,j["landingDepth"]),(-w,j["landingDepth"])]]))
pads={}; stats={}
for j,landing in zip(profile,all_landings):
    k=j["path"]
    line=LineString(A[k][0]["l"][0])
    road_near=LineString(A["14816743"][0]["l"][0])
    x,y=sorted(line.coords,key=lambda p:road_near.distance(Point(p)))
    c,u,n=face(j); end=translated(c,u,n,0,j["landingDepth"]-.18)
    # The archive line is preserved exactly; the photographed flare and the
    # last few decimetres to the mapped thresholds are visible geometry only.
    approach=LineString([x,y,end])
    surf=approach.buffer(j["flaredWidth"]/2,cap_style="flat",join_style="bevel")
    p=surf.difference(unary_union([existing,house,*all_landings]))
    if p.geom_type=="MultiPolygon":p=unary_union([q for q in p.geoms if q.area>.042 and q.distance(line)<.47])
    assert p.area>3 and p.distance(existing)<1e-5 and p.distance(landing)<1e-5,(k,p.area,p.distance(existing),p.distance(landing))
    assert p.intersection(house).area<1e-6 and p.intersection(existing).area<1e-6,(k,"overlap")
    tris=triangulate(p)
    pads[k]=p
    stats[k]={"lengthM":mark(line.length),"areaM2":mark(p.area),"landingGapM":mark(p.distance(landing)),"roadGapM":mark(p.distance(existing))}
    corners[k]=tris
retained=unary_union(list(pads.values())+all_landings)
for j in S["shrubs"]:
    p=Point(j[:2])
    assert p.distance(retained)>.23 and p.distance(existing)>.23 and p.distance(house)>.23,(j,p.distance(retained),p.distance(existing),p.distance(house))
curbs=[]
for row in S["curbChains"]:
    ln=LineString(row).difference(retained.buffer(.14)).difference(house.buffer(.3))
    parts=list(ln.geoms) if ln.geom_type=="MultiLineString" else [ln]
    for v in parts:
        if v.length<.51:continue
        for a,b in zip(v.coords,list(v.coords)[1:]):
            seg=LineString([a,b])
            if seg.length<.19:continue
            cnt=max(1,math.ceil(seg.length/1.26))
            curbs.extend([[[mark(f.x),mark(f.y)],[mark(g.x),mark(g.y)]] for f,g in [(seg.interpolate(i/cnt,normalized=True),seg.interpolate((i+1)/cnt,normalized=True)) for i in range(cnt)]])
assert all(LineString(c).distance(retained)>.11 for c in curbs)
assert all(box(384,-480,480,-384).covers(q) for q in pads.values())
# The exact archive cutoff also clipped the two planted strips immediately
# behind this curb. Its uncut grass rings are observed; no large lawn is
# filled in just to beautify the empty centre of the block.
bank=unary_union([Polygon(r[0],r[1:]) for key in ["2073291","3873334","3689458"] for feature in A[key] for r in feature["polygons"]])
bank=bank.intersection(box(440.23,-463.1,450,-430.75)).difference(unary_union([existing,retained,house]))
assert bank.area>36 and bank.intersection(existing.union(retained)).area<1e-6
assert all(bank.union(cover([f for f in archive if f["kind"]=="green"],window)).distance(Point(q[:2]))<.01 for q in S["shrubs"])
R={"cell":"x4-z-5","grass":{"areaM2":mark(bank.area),"tris":triangulate(bank)},"aprons":corners,"stats":stats,"curbs":curbs,"curbLengthM":mark(sum(LineString(c).length for c in curbs)), "road":{"areaM2":mark(road_hole.area),"axisLengthM":mark(drive.intersection(box(440.23,-438,446,-398)).length),"originalRoadGapM":mark(road_hole.distance(existing_archive)),"tris":triangulate(road_hole)}}
p=argparse.ArgumentParser()
p.add_argument("--check",action="store_true")
f=H/"walk.generated.json"; raw=json.dumps(R,sort_keys=True,separators=(",",":"))+"\n"
if p.parse_args().check:assert f.read_text(encoding="utf-8")==raw
else:f.write_text(raw,encoding="utf-8")
print({k:v for k,v in R.items() if k not in ("aprons","curbs","road","grass")})