"""Bake additions to the photographed street-facing entrance outside school fence #944."""
from pathlib import Path
import argparse,json,runpy
from math import floor
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point,box
from shapely.ops import unary_union
H=Path(__file__).resolve().parent
T=H.parent.parent
read=lambda p: json.loads(p.read_text(encoding="utf-8-sig"))
J=read(H/"source.json")
A=J["source"]
exclude=unary_union([Polygon(x[0],x[1:]) for i in ("1580509134","4320026988") for x in A[i]["polygons"]])
school=Polygon(J["inaccessibleSchoolSide"])
base=runpy.run_path(str(T.parent/"south-pedestrian-crossings"/"compile-aprons.py"))["archive_cover"](
 [r for r in read(T/"archive-inventory.json")["streets"] if r["kind"] in ("road","parking","walk")], box(180,-353,217,-325))
# Width is fit to the visible asphalt edge outside the original strip, not a resurvey of the road.
# The path remains connected to its original path and lane. Planters are low objects on its flank.
apron=Polygon(J["visibleAsphaltEnvelope"]).difference(unary_union([exclude,school,base]))
lawn=Polygon(J["visibleTurfEnvelope"]).difference(unary_union([exclude,school,base,apron]))
result={"cells":{},"meters":round(LineString(A["14748566"]["l"][0]).length,6),"areaM2":{},
 "schoolOverlapM2":round(apron.union(lawn).intersection(school).area,6),"existingSurfaceOverlapM2":round(apron.union(lawn).intersection(base).area,6),
 "sourcePathSeamM":round(apron.distance(base),6),"footprintOverlapM2":round(apron.union(lawn).intersection(exclude).area,6)}
for kind,g in {"apron":apron,"turf":lawn}.items():
    result["areaM2"][kind]=round(g.area,6)
    w,s,e,n=g.bounds
    for i in range(floor(w/96),floor(e/96)+1):
        for j in range(floor(s/96),floor(n/96)+1):
            t=g.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
            if t.area<.001:continue
            tr=[[[round(x,6),round(y,6)] for x,y in list(p.exterior.coords)[:3]] for p in constrained_delaunay_triangles(t).geoms if p.area>1e-8]
            assert abs(sum(Polygon(q).area for q in tr)-t.area)<.001
            result["cells"].setdefault(f"x{i}-z{j}",{})[kind]=tr
assert result["schoolOverlapM2"]==result["footprintOverlapM2"]==result["existingSurfaceOverlapM2"]==result["sourcePathSeamM"]==0,result
for p in J["planters"]:assert apron.union(base).covers(Point(p)),p
p=argparse.ArgumentParser()
p.add_argument("--check",action="store_true")
f=H/"entry.generated.json"
raw=json.dumps(result,sort_keys=True,separators=(",",":"))+"\n"
if p.parse_args().check:assert f.read_text(encoding="utf-8")==raw
else:f.write_text(raw,encoding="utf-8")
print({k:v if k!="cells" else sorted(v) for k,v in result.items()})
