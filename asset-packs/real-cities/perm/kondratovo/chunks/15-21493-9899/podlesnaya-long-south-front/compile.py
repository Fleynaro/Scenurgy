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
def weathering(f):
 # Isocontours of three deterministic noise scales. Triangular interpolation
 # gives brittle interconnected edges without a repeated dot/stamp pattern.
 from math import ceil,sin
 x0,x1,y0,y1=(f[k] for k in ("startM","endM","lowM","highM"))
 def lattice(x,y):
  v=sin(x*42.137+y*41.731+16.9)*14382.577
  return v-floor(v)
 def noise(x,y):
  a,b=floor(x),floor(y);u=x-a;v=y-b
  u=u*u*(3-2*u);v=v*v*(3-2*v)
  p=lattice(a,b)*(1-u)+lattice(a+1,b)*u
  q=lattice(a,b+1)*(1-u)+lattice(a+1,b+1)*u
  return p*(1-v)+q*v
 def field(x,y):
  q=.59*noise(x/.89,y/1.64)+.30*noise(x/.47+4,y/.59+2)+.11*noise(x/.24+18,y/.27)
  return q+.075*abs((y-12.5)/13)
 def cut(tri):
  pts=[]
  for a,b in zip(tri,tri[1:]+tri[:1]):
   x,y,t=a;u,v,s=b
   if t>.565:pts.append((x,y))
   if (t>.565)!=(s>.565):
    k=(.565-t)/(s-t);pts.append((x+k*(u-x),y+k*(v-y)))
  if len(pts)>=3:return Polygon(pts)
 sx,sy=ceil((x1-x0)/.228),ceil((y1-y0)/.225)
 def p(a,b):
  x=x0+(x1-x0)*a/sx;y=y0+(y1-y0)*b/sy
  return x,y,field(x,y)
 ps=[]
 for x in range(sx):
  for y in range(sy):
   a,b,c,d=p(x,y),p(x+1,y),p(x+1,y+1),p(x,y+1)
   for t in ((a,b,c),(a,c,d)):
    q=cut(t)
    if q is not None and q.area>1e-8:ps.append(q)
 mask=unary_union(ps).buffer(.012).buffer(-.012)
 assert 24<mask.area<92
 result={}
 for lod,eps,minArea in (("near",.078,.17),("mid",.145,.27),("far",.255,.85)):
  polys=[p.simplify(eps,preserve_topology=True) for p in pieces(mask) if p.area>minArea]
  result[lod]=tris(unary_union(polys).intersection(box(x0,y0,x1,y1)),1)
 assert len(result["near"])>len(result["mid"])>len(result["far"])
 return result,round(mask.area,4)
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
 wear,wearArea=weathering(raw["weathering"])
 return dict(bounds=bounds,owner=owner,ownerBounds=H,roof=roof,ground=ground,wear=wear,metrics=dict(wearAreaM2=wearArea,houseM2=round(house.area,3),
  walkM=round(a.length,4),walkM2=round(walk.area,4),grassM2=round(grass.area,4),overlapM2=0))
if __name__=="__main__":
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("--check",action="store_true");args=parser.parse_args()
 result=bake(); payload=json.dumps(result,sort_keys=True,separators=(",",":"))+"\n";out=P/"generated.json"
 if args.check and out.read_text(encoding="utf-8")!=payload:raise SystemExit("Long south frontage bake differs")
 if not args.check:out.write_text(payload,encoding="utf-8")
 print(result["bounds"],result["metrics"])
