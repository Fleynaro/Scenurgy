"""Stitch the two actual source paths to the printed street-edge continuation."""
import argparse,json
from math import floor
from pathlib import Path
from shapely import unary_union,constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,box
from shapely.ops import linemerge
P=Path(__file__).parent
def read(p):return json.loads(Path(p).read_text(encoding="utf-8"))
def pieces(s,type):
 if s.geom_type==type and not s.is_empty:yield s
 elif hasattr(s,"geoms"):
  for g in s.geoms:yield from pieces(g,type)
def tris(poly):
 return [q for p in pieces(poly,"Polygon") for t in constrained_delaunay_triangles(p).geoms if t.area>2e-6
  and Polygon(q:=[(round(x*1000),round(n*1000)) for x,n in t.exterior.coords[:3]]).area>0]
def bake():
 raw=read(P/"source.json");a=raw["lines"]["5765704"]["value"];b=raw["lines"]["6287136"]["value"]
 old=read(P.parent.parent/"15-21493-9899/podlesnaya-grey-south-walk/source.json")
 north=old["lines"]["10465856"]["value"]
 assert a[0]==raw["seam"]["sourceSouth"] and north[0]==raw["seam"]["sourceNorth"] and a[1]==b[-1]
 bounds={};ground={}
 trace=LineString([north[1],north[0],*a]);branch=LineString(b)
 existing=linemerge([LineString(v["value"]) for v in old["lines"].values()]).buffer(1,cap_style="flat",join_style="round",quad_segs=3)
 path=unary_union([trace.buffer(1,cap_style="flat",join_style="round",quad_segs=3),
   branch.buffer(1,cap_style="flat",join_style="round",quad_segs=3)]).difference(existing)
 # The subtraction can leave numerically nonempty but sub-micron zero-width lines.
 path=unary_union([q for q in pieces(path,"Polygon") if q.area>1e-7])
 assert path.geom_type=="Polygon" and path.is_valid and path.distance(existing)<1e-8
 assert path.intersection(existing).area<1e-8
 olderGrass=unary_union([Polygon(r["value"]) for r in old["verges"].values()]).difference(existing)
 grass=unary_union([Polygon(r["value"]) for r in raw["verges"].values()]).difference(unary_union([path,existing,olderGrass]))
 assert grass.is_valid and max(path.intersection(grass).area,olderGrass.intersection(grass).area)<1e-8
 layers={"walk":path,"grass":grass}
 x,z,X,Z=unary_union(list(layers.values())).bounds
 for e in range(floor(x/96),floor(X/96)+1):
  for n in range(floor(z/96),floor(Z/96)+1):
   tile=f"x{e}-z{n}";cell=box(e*96,n*96,(e+1)*96,(n+1)*96)
   chunks={k:t for k,v in layers.items() if (t:=tris(v.intersection(cell)))}
   if not chunks:continue
   ground[tile]=chunks;bounds[tile]=unary_union([v.intersection(cell) for v in layers.values()]).bounds
 return dict(ground=ground,bounds=bounds,metrics=dict(mainM=round(LineString(a).length,4),branchM=round(branch.length,4),
  grassM2=round(grass.area,4),walkM2=round(path.area,4),overlapM2=round(path.intersection(existing).area,7)))
if __name__=="__main__":
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("--check",action="store_true");args=parser.parse_args()
 result=bake(); payload=json.dumps(result,sort_keys=True,separators=(",",":"))+"\n";out=P/"generated.json"
 if args.check and out.read_text(encoding="utf-8")!=payload:raise SystemExit("Podlesnaya pedestrian seam bake differs")
 if not args.check:out.write_text(payload,encoding="utf-8")
 print(result["bounds"],result["metrics"])
