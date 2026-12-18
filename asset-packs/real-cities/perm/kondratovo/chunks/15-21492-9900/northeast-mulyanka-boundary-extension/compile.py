"""Bake uncut archived 3m shells and the nearest true north junction links."""
from pathlib import Path
import argparse,json
from math import floor
from shapely import unary_union,constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point,box

P=Path(__file__).parent
def read(p):return json.loads(p.read_text(encoding="utf-8"))
def pieces(s):
 if s.geom_type=="Polygon" and not s.is_empty:yield s
 elif hasattr(s,"geoms"):
  for g in s.geoms:yield from pieces(g)
def build(s,old):
 window=box(*s["bounds"]);oldRoad=unary_union([Polygon(t) for c in old["cells"].values()
   for t in c.get("lane",[]) if Polygon(t).intersects(window) and Polygon(t).is_valid])
 oldWalk=unary_union([Polygon(t) for c in old["cells"].values()
   for t in c.get("walk",[]) if Polygon(t).intersects(window) and Polygon(t).is_valid])
 houses={i:Polygon(p["rings"][0],p["rings"][1:]) for i,p in s["build"].items()}
 assert all(g.is_valid and g.area>20 and window.contains(g) for g in houses.values())
 assert not (set(houses)&set(old["groups"]))
 roads={i:LineString(r["vertices"]) for i,r in s["roads"].items()}
 assert all(roads[q["a"]].distance(Point(q["at"]))<.00001 and roads[q["b"]].distance(Point(q["at"]))<.00001 for q in s["junctions"])
 # Window clips approach into already-modelled ground, not walls of any house.
 full=unary_union([g.buffer(s["roads"][i]["widthM"]/2,cap_style="flat",join_style="round",quad_segs=3) for i,g in roads.items()]).intersection(window)
 new=full.difference(unary_union([oldRoad,oldWalk,*houses.values()]))
 assert new.intersection(oldRoad).area<1e-8
 assert new.intersection(unary_union(list(houses.values()))).area<1e-8
 east=window.intersection(box(1300,1600,1405,1745))
 west=window.intersection(box(1115,1600,1280,1745))
 meets={key:round(new.buffer(.002).intersection(oldRoad.boundary).intersection(region).length,3) for key,region in [("west",west),("east",east)]}
 assert min(meets.values())>4
 extent={};cells={}
 def grow(k,x,z):
  a=extent.get(k,[x,z,x,z]);extent[k]=[min(a[0],x),min(a[1],z),max(a[2],x),max(a[3],z)]
 for e in range(floor(s["bounds"][0]/96),floor(s["bounds"][2]/96)+1):
  for n in range(floor(s["bounds"][1]/96),floor(s["bounds"][3]/96)+1):
   cut=new.intersection(box(96*e,96*n,96*(e+1),96*(n+1)))
   ts=[[[round(e*1000),round(n*1000)] for e,n in t.exterior.coords[:3]]
       for q in pieces(cut) for t in constrained_delaunay_triangles(q).geoms if t.area>2e-6]
   if not ts:continue
   k=f"x{e}-z{n}";cells[k]=ts
   for x,z in (p for t in ts for p in t):grow(k,x/1000,z/1000)
 receipts={}
 for i,g in houses.items():
  rx,rz,RX,RZ=g.bounds;k=f"x{floor(((rx+RX)/2)/96)}-z{floor(((rz+RZ)/2)/96)}"
  grow(k,rx,rz);grow(k,RX,RZ)
  roof=[[[round(x,4),round(z,4)] for x,z in t.exterior.coords[:3]] for t in constrained_delaunay_triangles(g).geoms if t.area>1e-8]
  assert abs(sum(Polygon(t).area for t in roof)-g.area)<.01
  receipts[i]=dict(cell=k,roof=roof,bounds=[rx,rz,RX,RZ],areaM2=round(g.area,4))
 return dict(bounds=extent,road=cells,houses=receipts,metrics=dict(houses=len(receipts),junctions=len(s["junctions"]),
  roofAreaM2=round(sum(g.area for g in houses.values()),4),roadAreaM2=round(new.area,4),contactM=meets,
  duplicateRoadM2=round(new.intersection(oldRoad).area,9),houseRoadOverlapM2=round(new.intersection(unary_union(list(houses.values()))).area,9)))
def main():
 a=argparse.ArgumentParser(description=__doc__);a.add_argument("--check",action="store_true");args=a.parse_args()
 data=build(read(P/"source.json"),read(P.parent/"northeast-mulyanka-outer/source.json"))
 p=P/"generated.json";b=(json.dumps(data,sort_keys=True,separators=(",",":"))+"\n").encode()
 if args.check and b!=p.read_text(encoding="utf-8").encode():raise SystemExit("North extension bake changed")
 if not args.check:p.write_bytes(b)
 print(data["metrics"],data["bounds"])
if __name__=="__main__":main()
