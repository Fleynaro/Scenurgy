"""Bake an archived walkway completion without repainting the turn or the published north seam."""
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
 raw=read(P/"source.json");R=2
 lines={k:LineString(r["value"]) for k,r in raw["lines"].items()}
 trace=linemerge(list(lines.values()))
 assert trace.geom_type=="LineString" and trace.is_simple and abs(trace.length-sum(v.length for v in lines.values()))<1e-8
 width=next(iter(raw["lines"].values()))["nominalWidthM"]
 assert width==R and all(v["nominalWidthM"]==width for v in raw["lines"].values())
 walk=trace.buffer(width/2,cap_style="flat",join_style="round",quad_segs=3)
 ext=read(P.parent/"podlesnaya-paired-grey-west/source.json")
 northWalk=LineString(ext["walk"]["line"]).buffer(width/2,cap_style="flat",join_style="round",quad_segs=3)
 # At the span seam the last source edge was already rendered north of this cap.
 # Keep the older pavement, and remove only a rounded decimal tolerance (sub mm).
 seam=list(trace.boundary.geoms)
 assert any(list(q.coords[0])==raw["seam"] for q in seam)
 assert walk.intersection(northWalk).area<1e-3
 walk=walk.difference(northWalk)
 green=unary_union([Polygon(r["value"]) for r in raw["verges"].values()]).difference(unary_union([walk,northWalk]))
 assert green.is_valid and walk.is_valid and walk.intersection(green).area<1e-8
 oldGrass=Polygon(ext["green"]["ring"]).difference(unary_union([northWalk,*[Polygon(v["ring"]) for v in ext["houses"].values()]]))
 assert green.intersection(oldGrass).area<.001
 layers={"walk":walk,"grass":green};ground={};bounds={}
 x,z,X,Z=unary_union(list(layers.values())).bounds
 for e in range(floor(x/96),floor(X/96)+1):
  for n in range(floor(z/96),floor(Z/96)+1):
   tile=f"x{e}-z{n}";cell=box(e*96,n*96,(e+1)*96,(n+1)*96)
   chunks={k:t for k,v in layers.items() if (t:=tris(v.intersection(cell)))}
   if not chunks:continue
   ground[tile]=chunks;bounds[tile]=unary_union([v.intersection(cell) for v in layers.values()]).bounds
 return dict(ground=ground,bounds=bounds,metrics=dict(walkM=round(trace.length,4),walkM2=round(walk.area,4),
  grassM2=round(green.area,4),pavementOverlapM2=round(walk.intersection(northWalk).area,7),greenOverlapM2=round(green.intersection(oldGrass).area,7)))
if __name__=="__main__":
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("--check",action="store_true");args=parser.parse_args()
 result=bake(); payload=json.dumps(result,sort_keys=True,separators=(",",":"))+"\n";out=P/"generated.json"
 if args.check and out.read_text(encoding="utf-8")!=payload:raise SystemExit("Grey south walk bake differs")
 if not args.check:out.write_text(payload,encoding="utf-8")
 print(result["bounds"],result["metrics"])
