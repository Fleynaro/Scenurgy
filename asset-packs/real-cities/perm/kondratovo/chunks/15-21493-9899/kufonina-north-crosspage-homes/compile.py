"""Bake two complete archive owners and the existing street across the tile seam."""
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
 raw=read(P/"source.json");owners={};bounds={}
 houses=[]
 def grow(id,bb):
  x,z,X,Z=bb
  a,b,A,B=bounds.get(id,bb)
  bounds[id]=[min(a,x),min(b,z),max(A,X),max(B,Z)]
 for id,row in raw["houses"].items():
  A,B=map(lambda q:Polygon(q["ring"]),row["parts"]);bridge=Polygon(row["bridge"]);whole=Polygon(row["ring"])
  assert A.is_valid and B.is_valid and whole.is_valid
  assert abs(A.distance(B)-row["seamM"])<.0002 and .35<bridge.area<.5
  assert whole.symmetric_difference(unary_union([A,B,bridge])).area<.001
  bb=whole.bounds;cell=f"x{floor((bb[0]+bb[2])/192)}-z{floor((bb[1]+bb[3])/192)}"
  roof=tris(whole,1);assert abs(sum(Polygon(t).area for t in roof)-whole.area)<.003
  owners[id]=dict(cell=cell,bounds=bb,areaM2=round(whole.area,4),roof=roof)
  grow(cell,bb);houses.append(whole)
 seed=raw["sourceAxes"];a,b=seed["south"]["axis"],seed["north"]["axis"]
 assert (LineString([a[-1],b[0]]).length-raw["axisSeamM"])<.0001
 axis=LineString(a+b)
 legacy=read(P.parent.parent/"15-21493-9900"/"northeast-mulyanka-east-residential"/"generated.json")["cells"]
 clip=axis.buffer(7)
 legacyRoad=[];protect=[]
 for v in legacy.values():
  for layer in ("road","walk","green","rubber","observedLawn"):
   for t in v.get(layer,[]):
    p=Polygon([(e/1000,n/1000) for e,n in t])
    if not p.intersects(clip):continue
    protect.append(p)
    if layer=="road":legacyRoad.append(p)
 # Both end stations show a through residential drive. Seal only the measured
 # 16 cm archive alignment sliver at the old rendering boundary.
 paving=axis.buffer(raw["nominalWidthM"]/2,cap_style="flat",join_style="round",quad_segs=3)
 paving=paving.difference(unary_union(protect+houses))
 assert paving.area>140
 gap=axis.difference(unary_union(legacyRoad+[paving]).buffer(.015)).length
 assert gap<.005,gap
 cells={};x,z,X,Z=paving.bounds
 for i in range(floor(x/96),floor(X/96)+1):
  for j in range(floor(z/96),floor(Z/96)+1):
   tile=f"x{i}-z{j}"
   t=tris(paving.intersection(box(96*i,96*j,96*(i+1),96*(j+1))),1000)
   if not t:continue
   cells[tile]=t;p=[p for q in t for p in q]
   grow(tile,[min(q[0] for q in p)/1000,min(q[1] for q in p)/1000,max(q[0] for q in p)/1000,max(q[1] for q in p)/1000])
 return dict(owners=owners,bounds=bounds,cells=cells,newPavingM2=round(paving.area,4),northDriveM=round(LineString(b).length,4))
if __name__=="__main__":
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("--check",action="store_true");args=parser.parse_args()
 result=bake(); payload=json.dumps(result,sort_keys=True,separators=(",",":"))+"\n";out=P/"generated.json"
 if args.check and out.read_text(encoding="utf-8")!=payload:raise SystemExit("Cross-page bake differs")
 if not args.check:out.write_text(payload,encoding="utf-8")
 print(result["bounds"],result["newPavingM2"],result["northDriveM"])
