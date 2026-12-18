"""Bake an observed small Sadovoe play court outside the school boundary."""
from pathlib import Path
import math,runpy,argparse,json
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point,box
from shapely.ops import unary_union
from shapely.affinity import scale,rotate

HERE=Path(__file__).resolve().parent
TILE=HERE.parent.parent
LIB=runpy.run_path(str(TILE.parent/"south-pedestrian-crossings"/"compile-aprons.py"))
def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))
J=read(HERE/"source.json")
rows=J["streetReceipts"]
# School edge is an exact archival line, not a placed wall inferred from the image.
left,right=J["existingSouthBoundary"]["line"]
def edge(x):
    return left[1]+(right[1]-left[1])*(x-left[0])/(right[0]-left[0])
fence=LineString([left,right])
published_roads=read(TILE/"archive-inventory.json")["streets"]
focus=box(72,-255,125,-222)
roads=LIB["archive_cover"]([o for o in published_roads if o["kind"] in ("road","parking","walk")],focus.buffer(3))
walks=[]
for i in J["paths"]:
    line=LineString(rows[i]["l"][0])
    width=.63 if i=="17941813" else .70
    walks.append(line.buffer(width,cap_style="flat",join_style="mitre"))
walk=unary_union(walks).difference(roads).difference(fence.buffer(.23))
# Do not follow additional archived school legs beyond the photographed perimeter.
walk=walk.intersection(Polygon([(73,edge(73)+.25),(123,edge(123)+.25),(123,-219),(73,-219)]))
lawn=Polygon(J["lawnOutline"]).difference(roads).difference(walk)
gravel=Polygon(J["gravelOutline"]).difference(roads).difference(walk).difference(lawn)
worn=[]
for f in J["plantingFixtures"]:
    x,z=f["at"]
    assert lawn.buffer(.05).contains(Point(x,z))
    g=Point(x,z).buffer(1.0,quad_segs=4)
    worn.append(rotate(scale(g,*f["pad"]),f["yaw"],origin=(x,z)))
skin=unary_union(worn).intersection(lawn)
lawn=lawn.difference(skin)
areas={}
cells={}
fmt=lambda x:round(x,6)
for kind,g in {"lawn":lawn,"gravel":gravel,"path":walk,"wornFloor":skin}.items():
    w,s,e,n=g.bounds
    acc=0
    for a in range(math.floor(w/96),math.floor(e/96)+1):
        for b in range(math.floor(s/96),math.floor(n/96)+1):
            t=g.intersection(box(a*96,b*96,(a+1)*96,(b+1)*96))
            if t.area<1e-8:continue
            ts=[[[fmt(x),fmt(y)] for x,y in list(p.exterior.coords)[:3]] for p in constrained_delaunay_triangles(t).geoms if p.area>1e-9]
            assert abs(sum(Polygon(r).area for r in ts)-t.area)<.001
            acc+=t.area
            cells.setdefault(f"x{a}-z{b}",{})[kind]=ts
    areas[kind]=fmt(acc)
footprints=lawn.union(gravel).union(walk).union(skin)
out={"areaM2":areas,"cells":cells,"chainLengthM":fmt(sum(LineString(rows[k]["l"][0]).length for k in J["paths"])),
 "overlapPriorPavedM2":fmt(footprints.intersection(roads).area),"shopCarsOrPeople":0,
 "insideSchoolAreaM2":fmt(footprints.intersection(Polygon([(71,edge(71)),(125,edge(125)),(125,-270),(71,-270)])).area),
 "nearFixtureOwners":{f["kind"]:f"x{math.floor(f['at'][0]/96)}-z{math.floor(f['at'][1]/96)}" for f in J["plantingFixtures"]}}
assert out["overlapPriorPavedM2"]==out["insideSchoolAreaM2"]==0
q=argparse.ArgumentParser()
q.add_argument("--check",action="store_true")
d=HERE/"court.generated.json"
raw=json.dumps(out,ensure_ascii=False,sort_keys=True,separators=(",",":"))+"\n"
if q.parse_args().check:assert d.read_text(encoding="utf-8")==raw
else:d.write_text(raw,encoding="utf-8")
print({k:v for k,v in out.items() if k!="cells"},sorted(cells))