"""Bake the exact two walking fragments and only the observed central photo join."""
import argparse,json
from math import floor
from pathlib import Path
from shapely import unary_union,constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,box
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
 raw=read(P/"source.json");a=raw["lines"]["6369227"]["value"];b=raw["lines"]["19200602"]["value"]
 join=raw["photoConfirmedJoin"];bridge=join["line"]
 assert bridge==[a[0],b[-1]] and len(join["stations"])==2 and join["nearHeadingSpreadDeg"]<2
 trace=LineString([*a[::-1],b[-1],*b[-2::-1]])
 assert trace.is_simple and abs(trace.length-(LineString(a).length+LineString(b).length+LineString(bridge).length))<1e-8
 width=next(iter(raw["lines"].values()))["nominalWidthM"];assert all(r["nominalWidthM"]==width for r in raw["lines"].values())
 path=trace.buffer(width/2,cap_style="flat",join_style="round",quad_segs=3)
 older=read(P.parent/"podlesnaya-long-south-front/source.json")
 house=Polygon(older["ring"])
 oldWalk=LineString(older["walk"]["axis"]).buffer(older["walk"]["nominalWidthM"]/2,cap_style="flat",join_style="round",quad_segs=3)
 assert path.is_valid and path.intersection(house).area<1e-8 and path.intersection(oldWalk).area<1e-8
 grass=Polygon(raw["green"]["ring"]).difference(unary_union([path,house,oldWalk]))
 assert grass.is_valid and path.intersection(grass).area<1e-8
 layers={"walk":path,"grass":grass};ground={};bounds={}
 x,z,X,Z=unary_union(list(layers.values())).bounds
 for e in range(floor(x/96),floor(X/96)+1):
  for n in range(floor(z/96),floor(Z/96)+1):
   tile=f"x{e}-z{n}";cell=box(e*96,n*96,(e+1)*96,(n+1)*96)
   chunks={k:t for k,v in layers.items() if (t:=tris(v.intersection(cell)))}
   if not chunks:continue
   ground[tile]=chunks;bounds[tile]=unary_union([v.intersection(cell) for v in layers.values()]).bounds
 return dict(ground=ground,bounds=bounds,metrics=dict(totalM=round(trace.length,4),photoJoinM=round(LineString(bridge).length,4),
  archivedM=round(LineString(a).length+LineString(b).length,4),grassM2=round(grass.area,4),
  walkM2=round(path.area,4),minBuildingClearanceM=round(path.distance(house),4)))
if __name__=="__main__":
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("--check",action="store_true");args=parser.parse_args()
 result=bake(); payload=json.dumps(result,sort_keys=True,separators=(",",":"))+"\n";out=P/"generated.json"
 if args.check and out.read_text(encoding="utf-8")!=payload:raise SystemExit("Podlesnaya east path bake differs")
 if not args.check:out.write_text(payload,encoding="utf-8")
 print(result["bounds"],result["metrics"])
