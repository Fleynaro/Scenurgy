"""Retain both source outlines but hide their one square metre of overlap in city mode."""
import argparse,json
from math import floor
from pathlib import Path
from shapely import unary_union,constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point,box
P=Path(__file__).parent
def read(p):return json.loads(Path(p).read_text(encoding="utf-8"))
def pieces(s,type):
 if s.geom_type==type and not s.is_empty:yield s
 elif hasattr(s,"geoms"):
  for g in s.geoms:yield from pieces(g,type)
def tris(poly,scale=0):
 return [q for p in pieces(poly,"Polygon") for t in constrained_delaunay_triangles(p).geoms if t.area>2e-6
  and Polygon(q:=[(round(x*scale),round(n*scale)) if scale else (round(x,4),round(n,4)) for x,n in t.exterior.coords[:3]]).area>0]
def bake():
 raw=read(P/"source.json");homes=raw["houses"];houses={i:Polygon(x["ring"]) for i,x in homes.items()}
 assert all(h.is_valid and not h.interiors and h.area>600 for h in houses.values())
 h=unary_union(list(houses.values()));assert h.geom_type=="Polygon"
 a,b=houses["1594678536"],houses["1594678426"];overlap=a.intersection(b).area;assert 1.05<overlap<1.07
 physical={"1594678536":a,"1594678426":b.difference(a)}
 assert physical["1594678426"].intersection(a).area<1e-8 and unary_union(list(physical.values())).symmetric_difference(h).area<1e-8
 ext=h.boundary.buffer(.00015)
 bounds={};owners={}
 def include(id,bb):
  e,n,E,N=bb;x,z,X,Z=bounds.get(id,bb);bounds[id]=[min(e,x),min(n,z),max(E,X),max(N,Z)]
 for i,g in houses.items():
  b=list(g.bounds);x,z,X,Z=b
  k=f"x{floor((x+X)/192)}-z{floor((z+Z)/192)}"
  edge={}
  for j,(p,q) in enumerate(zip(homes[i]["ring"],homes[i]["ring"][1:])):
   l=LineString([p,q])
   edge[str(j)]=[r for seg in pieces(l.intersection(ext),"LineString") if
    (r:=sorted(round(l.project(Point(seg.coords[v])),5) for v in (0,-1)))[1]-r[0]>.005]
  owners[i]=dict(cell=k,bounds=b,cityRoof=tris(physical[i]),cardRoof=tris(g),edge=edge);include(k,b)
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
   ground[tile]=chunks;include(tile,unary_union([v.intersection(cell) for v in layers.values()]).bounds)
 return dict(owners=owners,bounds=bounds,ground=ground,metrics=dict(houseM2={i:round(v.area,4) for i,v in houses.items()},
  grassM2=round(grass.area,4),walkM=round(l.length,4),walkM2=round(walk.area,4),joinedRoofOverlapRemovedM2=round(overlap,5)))
if __name__=="__main__":
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("--check",action="store_true");args=parser.parse_args()
 result=bake(); payload=json.dumps(result,sort_keys=True,separators=(",",":"))+"\n";out=P/"generated.json"
 if args.check and out.read_text(encoding="utf-8")!=payload:raise SystemExit("Grey panel pair bake differs")
 if not args.check:out.write_text(payload,encoding="utf-8")
 print(result["bounds"],result["metrics"])
