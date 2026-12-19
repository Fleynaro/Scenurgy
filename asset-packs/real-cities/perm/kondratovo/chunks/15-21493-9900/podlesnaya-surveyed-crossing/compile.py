"""Keep the original single-sided crossing and the source path ends under one local asphalt footprint."""
import argparse,json
from math import floor,hypot
from pathlib import Path
from shapely import unary_union,constrained_delaunay_triangles
from shapely.geometry import LineString,Point,Polygon,box
from shapely.ops import substring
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
 raw=read(P/"source.json");runs={k:v["line"] for k,v in raw["runs"].items()}
 west,mark,east,approach,existing=(runs[k] for k in ("5128865","17355714","701371","9756574","6287136"))
 assert west[-1]==mark[0] and mark[-1]==east[0] and east[-1]==approach[0] and approach[-1]==existing[0]
 surveyed=raw["carriageway"]["line"];A,B=surveyed
 south,north=(r["line"] for r in raw["carriageway"]["runs"])
 seam=LineString([south[-1],north[0]])
 assert 0<seam.length<.05
 # Only bridge the 40mm numerical gap between archive pages, never the gap
 # between the two distinct carriageways of the same road feature.
 road=LineString([*south,*north]);assert road.is_simple
 assert max(road.distance(Point(p)) for p in surveyed)<.001
 dx,dz=B[0]-A[0],B[1]-A[1];span=hypot(dx,dz);u,v=dx/span,dz/span;nx,nz=v,-u
 def lateral(q):return (q[0]-A[0])*nx+(q[1]-A[1])*nz
 low,high=sorted(map(lateral,mark))
 assert 7.3<high-low<7.5
 # Width is not assumed symmetric: the surveyed zebra brackets asymmetric curbs
 # of this local carriageway, while the archive vector gives its longitudinal trend.
 low-=.05;high+=.05
 # Shapely's positive offset is left of travel (opposite our measured normal).
 inner=road.offset_curve(-low,join_style="mitre")
 outer=road.offset_curve(-high,join_style="mitre")
 assert inner.geom_type==outer.geom_type=="LineString"
 asphalt=Polygon([*inner.coords,*reversed(outer.coords)])
 assert asphalt.is_valid and asphalt.geom_type=="Polygon" and road.difference(asphalt).length<1e-8
 crossing=LineString(mark)
 ew=LineString([*east,*approach[1:],*existing[1:]])
 oldWalk=LineString(existing).buffer(1,cap_style="flat",join_style="round",quad_segs=3)
 path=unary_union([LineString(west).buffer(1,cap_style="flat"),ew.buffer(1,cap_style="flat",join_style="round",quad_segs=3)]).difference(unary_union([oldWalk,asphalt]))
 path=unary_union([q for q in pieces(path,"Polygon") if q.area>1e-7])
 assert path.is_valid and path.distance(oldWalk)<1e-8 and path.intersection(oldWalk).area<1e-8
 assert asphalt.intersection(path).area<1e-8 and crossing.difference(asphalt).length<1e-6
 w=raw["stripeNominalWidthM"]/2;h=raw["stripeNominalLengthM"]/2
 bars=[]
 for i in range(raw["bars"]):
  pt=crossing.interpolate((i+.5)*crossing.length/raw["bars"]);x,z=pt.coords[0]
  rectangle=Polygon([(x+a*nx+b*u,z+a*nz+b*v) for a,b in [(-w,-h),(w,-h),(w,h),(-w,h)]])
  assert rectangle.difference(asphalt).area<1e-8
  bars.append(rectangle)
 markings=unary_union(bars);assert len(list(pieces(markings,"Polygon")))==raw["bars"]
 # Centre dashes are visible either side, but not through the zebra or the
 # two adjacent turn mouths. Phase/length are visual approximations only.
 dividers=[]
 for d in range(2,floor(road.length)-3,9):
  dash=substring(road,d,d+2.7)
  if dash.intersects(box(1974,1831,1996,1840)) or dash.intersects(box(1974,1864,1996,1881)):continue
  marking=dash.buffer(.065,cap_style="flat",join_style="mitre")
  if marking.difference(asphalt).area<1e-8:dividers.append(marking)
 divider=unary_union(dividers)
 assert divider.intersection(markings).area<1e-8
 layers={"walk":path,"road":asphalt,"paint":markings,"divider":divider};bounds={};ground={}
 x,z,X,Z=unary_union(list(layers.values())).bounds
 for e in range(floor(x/96),floor(X/96)+1):
  for n in range(floor(z/96),floor(Z/96)+1):
   tile=f"x{e}-z{n}";cell=box(e*96,n*96,(e+1)*96,(n+1)*96)
   chunks={k:t for k,v in layers.items() if (t:=tris(v.intersection(cell)))}
   if not chunks:continue
   ground[tile]=chunks;bounds[tile]=unary_union([v.intersection(cell) for v in layers.values()]).bounds
 return dict(ground=ground,bounds=bounds,metrics=dict(crossM=round(crossing.length,4),barCount=len(bars),
  approachM=round(LineString(east).length+LineString(approach).length+LineString(west).length,4),
  roadM2=round(asphalt.area,4),paintM2=round(markings.area,4),overlapM2=round(path.intersection(oldWalk).area,7),
  roadM=round(road.length,4),archiveGapM=round(seam.length,4),dividerCount=len(dividers)))
if __name__=="__main__":
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("--check",action="store_true");args=parser.parse_args()
 result=bake(); payload=json.dumps(result,sort_keys=True,separators=(",",":"))+"\n";out=P/"generated.json"
 if args.check and out.read_text(encoding="utf-8")!=payload:raise SystemExit("Surveyed crossing bake differs")
 if not args.check:out.write_text(payload,encoding="utf-8")
 print(result["bounds"],result["metrics"])
