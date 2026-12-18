"""Bake separate archived footprints and only the visible public frontage."""
import argparse,json
from math import floor
from pathlib import Path
from shapely import unary_union,constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,box
P=Path(__file__).parent
def read(p):return json.loads(Path(p).read_text(encoding="utf-8"))
def pieces(s):
 if s.geom_type=="Polygon" and not s.is_empty:yield s
 elif hasattr(s,"geoms"):
  for g in s.geoms:yield from pieces(g)
def tris(poly,scale=0):
 return [q for p in pieces(poly) for t in constrained_delaunay_triangles(p).geoms if t.area>2e-6
  and Polygon(q:=[(round(x*scale),round(n*scale)) if scale else (round(x,4),round(n,4)) for x,n in t.exterior.coords[:3]]).area>0]
def bake():
 raw=read(P/"source.json");homes=raw["houses"];houses={i:Polygon(x["ring"]) for i,x in homes.items()}
 assert all(h.is_valid and not h.interiors and h.area>900 for h in houses.values())
 h=unary_union(list(houses.values()));assert h.geom_type=="MultiPolygon"
 bounds={};owners={}
 def include(id,bb):
  e,n,E,N=bb;x,z,X,Z=bounds.get(id,bb);bounds[id]=[min(e,x),min(n,z),max(E,X),max(N,Z)]
 for i,g in houses.items():
  b=list(g.bounds);x,z,X,Z=b
  k=f"x{floor((x+X)/192)}-z{floor((z+Z)/192)}"
  owners[i]=dict(cell=k,bounds=b,roof=tris(g));include(k,[x-.35,z-.35,X+.35,Z+.35])
 g=Polygon(raw["green"]["ring"]);l=LineString(raw["walk"]["line"])
 walk=l.buffer(raw["walk"]["nominalWidthM"]/2,cap_style="flat",join_style="round",quad_segs=3).difference(h)
 grass=g.difference(unary_union([h,walk]));assert walk.intersection(grass).area<1e-8 and grass.is_valid and walk.is_valid
 layers={"walk":walk,"grass":grass};ground={}
 x,z,X,Z=unary_union(list(layers.values())).bounds
 for e in range(floor(x/96),floor(X/96)+1):
  for n in range(floor(z/96),floor(Z/96)+1):
   tile=f"x{e}-z{n}";cell=box(e*96,n*96,(e+1)*96,(n+1)*96)
   chunks={k:t for k,v in layers.items() if (t:=tris(v.intersection(cell),1000))}
   if not chunks:continue
   ground[tile]=chunks
   bounds2=unary_union([v.intersection(cell) for v in layers.values()]).bounds
   include(tile,bounds2)
 return dict(owners=owners,bounds=bounds,ground=ground,metrics=dict(houseM2={i:round(v.area,4) for i,v in houses.items()},
  grassM2=round(grass.area,4),walkM=round(l.length,4),walkM2=round(walk.area,4),overlapM2=0))
if __name__=="__main__":
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("--check",action="store_true");args=parser.parse_args()
 result=bake(); payload=json.dumps(result,sort_keys=True,separators=(",",":"))+"\n";out=P/"generated.json"
 if args.check and out.read_text(encoding="utf-8")!=payload:raise SystemExit("West residential frontage bake differs")
 if not args.check:out.write_text(payload,encoding="utf-8")
 print(result["bounds"],result["metrics"])
