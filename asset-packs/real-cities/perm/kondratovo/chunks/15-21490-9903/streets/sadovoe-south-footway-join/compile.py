"""Restore a missing archive pedestrian connection beside southwest Sadovoe."""
import argparse
import json
import math
import runpy
from pathlib import Path
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point,box
from shapely.ops import unary_union,substring

HERE=Path(__file__).resolve().parent
TILE=HERE.parent.parent
LIB=runpy.run_path(str(TILE.parent/"south-pedestrian-crossings"/"compile-aprons.py"))
def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))
src=read(HERE/"source.json")
rows=src["streetReceipts"]
f=lambda k:rows[k]["l"][0]
a=LineString(f("13658757")[src["splitIndex13658757"]:])
b=LineString(f("13658870"))
west=LineString(f("14913098"))
east=LineString(f("19391054"))
assert a.coords[-1]==west.coords[0]
assert a.coords[0]==b.coords[0]
assert b.coords[-1]==east.coords[0]
walk_union=a.buffer(.80,cap_style="flat",join_style="mitre").union(b.buffer(.80,cap_style="flat",join_style="mitre"))
focus=walk_union.envelope.union(west.envelope).buffer(4)
local=read(TILE/"archive-inventory.json")["streets"]
road_rows=[r for r in local if r["kind"]=="road"]
roads=LIB["archive_cover"](road_rows,focus)
old_walks=LIB["archive_cover"]([r for r in local if r["kind"]=="walk"],focus)
protected=roads.union(old_walks)
walk=walk_union.difference(protected)
# The older corner's exposed aggregate and mound still own their original
# polygon. Adjacent strip follows existing source carriageway, not a lane extension.
past=read(HERE.parent/"sadovoe-south-bend"/"surfaces.generated.json")["gravel"]["triangles"]
old_gravel=unary_union([Polygon([(x/1000,z/1000) for x,z,_ in t]) for t in past])
existing_west=LIB["archive_cover"]([r for r in road_rows if r["id"]=="14913098"],focus)
other_roads=LIB["archive_cover"]([r for r in road_rows if r["id"]!="14913098"],focus)
track=substring(west,0,west.length-4.1)
new_gravel=track.buffer(1.63,cap_style="flat",join_style="mitre").intersection(existing_west).difference(old_gravel).difference(other_roads)
features={"walk":walk,"gravel":new_gravel}
fmt=lambda v:round(v,6)
cells={}
area={}
for key,f in features.items():
    w,s,e,n=f.bounds
    acc=0
    for x in range(math.floor(w/96),math.floor(e/96)+1):
        for z in range(math.floor(s/96),math.floor(n/96)+1):
            t=f.intersection(box(96*x,96*z,96*(x+1),96*(z+1)))
            if t.area<1e-8:continue
            ts=[[[fmt(x),fmt(z)] for x,z in list(tri.exterior.coords)[:3]] for tri in constrained_delaunay_triangles(t).geoms if tri.area>1e-9]
            assert abs(sum(Polygon(q).area for q in ts)-t.area)<.001
            acc+=t.area
            cells.setdefault(f"x{x}-z{z}",{})[key]=ts
    area[key]=fmt(acc)
assert new_gravel.distance(old_gravel)<.03, (new_gravel.distance(old_gravel), "existing 14913098 gravel taper")
assert walk.distance(roads)<1e-7
out={"areaM2":area,"cells":cells,"axisLengthM":fmt(a.length+b.length),
     "eastSourceMeet":list(b.coords[-1]),"westSourceMeet":list(a.coords[-1]),
     "publicArchiveNodesTouch":True,"vehicleAxisChanged":False,"retainedUncertainTail":False,
     "overlapWalkOnOldRoadM2":fmt(walk.intersection(roads).area),
     "overlapWalkOnOldWalkM2":fmt(walk.intersection(old_walks).area),
     "overlapPriorGravelM2":fmt(new_gravel.intersection(old_gravel).area),
     "uncoveredLegacyGravelGapM":fmt(new_gravel.distance(old_gravel))}
assert out["overlapWalkOnOldRoadM2"]==out["overlapWalkOnOldWalkM2"]==out["overlapPriorGravelM2"]==0
p=argparse.ArgumentParser()
p.add_argument("--check",action="store_true")
dest=HERE/"link.generated.json"
raw=json.dumps(out,ensure_ascii=False,sort_keys=True,separators=(",",":"))+"\n"
if p.parse_args().check:assert raw==dest.read_text(encoding="utf-8")
else:dest.write_text(raw,encoding="utf-8")
print({k:v for k,v in out.items() if k!="cells"},sorted(cells))