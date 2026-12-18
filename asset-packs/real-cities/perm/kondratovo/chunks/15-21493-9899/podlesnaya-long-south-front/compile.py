"""Bake the full single-owner shell and the visible southern public border."""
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
def tris(poly,scale):
 return [q for p in pieces(poly) for t in constrained_delaunay_triangles(p).geoms
  if t.area>2e-6 and Polygon(q:=[[round(x*scale,4 if scale==1 else 0),round(y*scale,4 if scale==1 else 0)] for x,y in t.exterior.coords[:3]]).area>0]
def bake():
 raw=read(P/"source.json");house=Polygon(raw["ring"]);A,B=[Polygon(x["ring"]) for x in raw["parts"]];seam=Polygon(raw["bridge"])
 assert A.is_valid and B.is_valid and house.is_valid
 assert abs(A.distance(B)-raw["seamM"])<.0002 and 2.5<seam.area<2.9
 assert house.symmetric_difference(unary_union([A,B,seam])).area<.002
 roof=tris(house,1);assert abs(sum(Polygon(t).area for t in roof)-house.area)<.008
 H=house.bounds
 def id(x,z):return f"x{floor(x/96)}-z{floor(z/96)}"
 owner=id((H[0]+H[2])/2,(H[1]+H[3])/2);bounds={owner:H}
 g=unary_union([Polygon(r[0],r[1:]) for r in raw["grass"]["parts"]])
 a=LineString(raw["walk"]["axis"])
 walk=a.buffer(raw["walk"]["nominalWidthM"]/2,cap_style="flat",join_style="round",quad_segs=3).difference(house)
 grass=g.difference(unary_union([house,walk]))
 assert all(x.is_valid for x in (walk,grass)) and grass.area>390
 assert max(v.intersection(house).area for v in (walk,grass))<1e-8 and walk.intersection(grass).area<1e-8
 layers={"walk":walk,"grass":grass}
 west,south,east,north=unary_union(list(layers.values())).bounds
 ground={}
 for e in range(floor(west/96),floor(east/96)+1):
  for n in range(floor(south/96),floor(north/96)+1):
   tile=f"x{e}-z{n}";cell=box(e*96,n*96,(e+1)*96,(n+1)*96)
   chunks={k:t for k,v in layers.items() if (t:=tris(v.intersection(cell),1000))}
   if not chunks:continue
   ground[tile]=chunks
   x,z,X,Z=bounds.get(tile,(float("inf"),float("inf"),-float("inf"),-float("inf")))
   pts=[(x/1000,z/1000) for zt in chunks.values() for tri in zt for x,z in tri]
   bounds[tile]=[min(x,min(p[0] for p in pts)),min(z,min(p[1] for p in pts)),max(X,max(p[0] for p in pts)),max(Z,max(p[1] for p in pts))]
 return dict(bounds=bounds,owner=owner,ownerBounds=H,roof=roof,ground=ground,metrics=dict(houseM2=round(house.area,3),
  walkM=round(a.length,4),walkM2=round(walk.area,4),grassM2=round(grass.area,4),overlapM2=0))
if __name__=="__main__":
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("--check",action="store_true");args=parser.parse_args()
 result=bake(); payload=json.dumps(result,sort_keys=True,separators=(",",":"))+"\n";out=P/"generated.json"
 if args.check and out.read_text(encoding="utf-8")!=payload:raise SystemExit("Long south frontage bake differs")
 if not args.check:out.write_text(payload,encoding="utf-8")
 print(result["bounds"],result["metrics"])
