"""Bake two adjacent panel buildings without drawing duplicated hidden bits."""
import argparse,json
from math import floor
from pathlib import Path
from shapely import unary_union,constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point
P=Path(__file__).parent
def read(p):return json.loads(Path(p).read_text(encoding="utf-8"))
def pieces(s,type):
 if s.geom_type==type and not s.is_empty:yield s
 elif hasattr(s,"geoms"):
  for g in s.geoms:yield from pieces(g,type)
def tris(poly):
 return [q for p in pieces(poly,"Polygon") for t in constrained_delaunay_triangles(p).geoms
  if t.area>2e-6 and Polygon(q:=[[round(x,4),round(y,4)] for x,y in t.exterior.coords[:3]]).area>0]
def bake():
 raw=read(P/"source.json")["homes"]
 west="1594678576";south="1594678606"
 footprints={i:Polygon(r["ring"]) for i,r in raw.items()}
 total=unary_union(list(footprints.values()))
 hidden=footprints[west].intersection(footprints[south]).area
 assert total.geom_type=="Polygon" and total.is_valid and 1.4<hidden<1.6
 outer=total.boundary.buffer(.00015)
 owner={};cells={}
 drawn=[]
 for i,r in raw.items():
  g=footprints[i];parts=[Polygon(q["ring"]) for q in r["parts"]]
  if len(parts)==2:
   seam=Polygon(r["bridge"])
   assert g.symmetric_difference(unary_union([*parts,seam])).area<.001
   assert abs(parts[0].distance(parts[1])-r["seamM"])<.0002
  else:assert parts[0].equals(g)
  city=g if i==south else g.difference(footprints[south]);drawn.append(city)
  rings=r["ring"]
  edges={}
  for k,(a,b) in enumerate(zip(rings,rings[1:])):
   l=LineString([a,b])
   ranges=[]
   for segment in pieces(l.intersection(outer),"LineString"):
    limits=sorted([l.project(Point(segment.coords[0])),l.project(Point(segment.coords[-1]))])
    if limits[1]-limits[0]>.005:ranges.append([round(v,5) for v in limits])
   edges[str(k)]=sorted(ranges)
  bb=list(g.bounds);x,z,X,Z=bb
  cell=f"x{floor((x+X)/192)}-z{floor((z+Z)/192)}"
  owner[i]=dict(cell=cell,bounds=bb,cityRoof=tris(city),cardRoof=tris(g),edges=edges)
  lo,le,hi,he=cells.get(cell,bb);cells[cell]=[min(lo,x),min(le,z),max(hi,X),max(he,Z)]
 assert max(drawn[0].intersection(drawn[1]).area,total.symmetric_difference(unary_union(drawn)).area)<1e-8
 return dict(owners=owner,bounds=cells,hiddenOverlapM2=round(hidden,5),exteriorAreaM2=round(total.area,5))
if __name__=="__main__":
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("--check",action="store_true");args=parser.parse_args()
 result=bake(); payload=json.dumps(result,sort_keys=True,separators=(",",":"))+"\n";out=P/"generated.json"
 if args.check and out.read_text(encoding="utf-8")!=payload:raise SystemExit("Panel-pair bake differs")
 if not args.check:out.write_text(payload,encoding="utf-8")
 print(result["bounds"],result["hiddenOverlapM2"],result["exteriorAreaM2"])
