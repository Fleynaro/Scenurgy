"""Bake two source planting beds and approximate fixture footpoints, never move paths."""
import argparse,json
from math import floor,hypot,cos,sin,pi
from pathlib import Path
from shapely import unary_union,constrained_delaunay_triangles
from shapely.geometry import Polygon,Point,box,LineString

P=Path(__file__).parent
def read(p):return json.loads(p.read_text(encoding="utf-8"))
def pieces(s):
 if s.geom_type=="Polygon" and not s.is_empty:
  yield s
 elif hasattr(s,"geoms"):
  for g in s.geoms:yield from pieces(g)
def key(x,z):return f"x{floor(x/96)}-z{floor(z/96)}"
def build(s,first,outer):
 limit=box(*s["window"])
 freeze={}
 for k in ("lane","road","parking","walk","green"):
  freeze[k]=unary_union([Polygon(t) for d in (first,outer) for c in d["cells"].values()
      for t in c.get(k,[]) if Polygon(t).is_valid and limit.intersects(Polygon(t))])
 blocks=unary_union([Polygon(p["rings"][0],p["rings"][1:]) for d in (first,outer)
          for g in d["groups"].values() for p in g if limit.intersects(Polygon(p["rings"][0]))])
 travel=unary_union([freeze[k] for k in ("lane","road","parking","walk")])
 protective=travel.union(blocks)
 greenery=unary_union([Polygon(r[0],r[1:]) for r in s["sourceBeds"].values()]).intersection(limit).difference(protective)
 turf=greenery.difference(freeze["green"])
 benches=[]
 for q in s["benches"]:
  e,n=q["approx"];dx,dn=q["tangent"];l=hypot(dx,dn);dx,dn=dx/l,dn/l
  search=[(0,e,n)]+[(r,e+cos(i*pi/8)*r,n+sin(i*pi/8)*r) for r in (.25,.5,.75,1,1.25,1.5) for i in range(16)]
  for offset,x,z in search:
   box2=LineString([(x-dx*.79,z-dn*.79),(x+dx*.79,z+dn*.79)]).buffer(.31,cap_style="square")
   if box2.distance(protective)<.045 or any(box2.distance(Point(*p["at"]))<.8 for p in benches):continue
   benches.append(dict(id=q["id"],style=q["kind"],at=[round(x,3),round(z,3)],
     heading=[round(dx,6),round(dn,6)],cell=key(x,z),shiftM=offset,
     walkClearanceM=round(box2.distance(travel),3)))
   break
 shrubs=[]
 for x,z,h in s["greenery"]:
  p=Point(x,z)
  if not greenery.buffer(-.19).contains(p) or p.distance(protective)<.52:continue
  shrubs.append(dict(at=[x,z],height=h,cell=key(x,z)))
 assert len(benches)>=3 and len(shrubs)>=3 and greenery.area>100 and turf.intersection(protective).area<1e-8
 cells={}
 bounds={}
 def extend(k,x,z):
  a=bounds.get(k,[x,z,x,z]);bounds[k]=[min(a[0],x),min(a[1],z),max(a[2],x),max(a[3],z)]
 for e in range(floor(s["window"][0]/96),floor(s["window"][2]/96)+1):
  for n in range(floor(s["window"][1]/96),floor(s["window"][3]/96)+1):
   cut=turf.intersection(box(96*e,96*n,96*(e+1),96*(n+1)))
   tri=[[[round(x*1000),round(z*1000)] for x,z in t.exterior.coords[:3]]
    for p in pieces(cut) for t in constrained_delaunay_triangles(p).geoms if t.area>2e-6]
   if not tri or cut.area<.01:continue
   k=f"x{e}-z{n}";cells[k]=tri
   for x,z in (p for t in tri for p in t):extend(k,x/1000,z/1000)
 for p in benches+shrubs:
  x,z=p["at"];extend(p["cell"],x-1.11,z-1.11);extend(p["cell"],x+1.11,z+1.11)
 return dict(cells=cells,bounds=bounds,benches=benches,shrubs=shrubs,
  metrics=dict(publishedTurfM2=round(turf.area,3),preservedTurfM2=round(greenery.area-turf.area,3),
   walkOverlapM2=round(turf.intersection(travel).area,8),buildingOverlapM2=round(turf.intersection(blocks).area,8),
   benchCount=len(benches),shrubCount=len(shrubs)))
def main():
 a=argparse.ArgumentParser(description=__doc__);a.add_argument("--check",action="store_true");args=a.parse_args()
 data=build(read(P/"eastern-park.source.json"),read(P/"source.json"),read(P.parent/"northeast-mulyanka-outer/source.json"))
 p=P/"eastern-park.generated.json";b=(json.dumps(data,sort_keys=True,separators=(",",":"))+"\n").encode()
 if args.check and b!=p.read_bytes():raise SystemExit("park bake changed")
 if not args.check:p.write_bytes(b)
 print(data["metrics"],data["bounds"],data["benches"],data["shrubs"])
if __name__=="__main__":main()
