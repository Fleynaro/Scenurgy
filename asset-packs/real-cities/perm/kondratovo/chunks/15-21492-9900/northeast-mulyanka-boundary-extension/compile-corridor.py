"""Bake exact shared street nodes and all uncut height-bearing parts of each group."""
from pathlib import Path
import argparse, json
from math import floor
from shapely import unary_union, constrained_delaunay_triangles
from shapely.geometry import LineString, Polygon, Point, box

P=Path(__file__).parent
def read(p): return json.loads(p.read_text(encoding="utf-8"))
def pieces(s):
 if s.geom_type=="Polygon" and not s.is_empty:yield s
 elif hasattr(s,"geoms"):
  for g in s.geoms:yield from pieces(g)
def build(raw,original,earlier,background,connector):
 window=box(*raw["bounds"])
 old = unary_union([Polygon(t) for c in background["cells"].values()
   for k in ("lane","walk","parking") for t in c.get(k,[]) if Polygon(t).is_valid and Polygon(t).intersects(window)]
  +[Polygon([(e/1000,n/1000) for e,n in t]) for ts in earlier["road"].values() for t in ts]
  +[Polygon(t) for ts in connector["cells"].values() for t in ts if Polygon(t).intersects(window)])
 houses={}
 for group,parts in raw["build"].items():
  assert group not in background["groups"] and group not in original["build"]
  houses[group]=[Polygon(p["rings"][0],p["rings"][1:]) for p in parts]
 polygons=[p for ps in houses.values() for p in ps]
 assert all(g.is_valid and g.area>2 and window.contains(g) for g in polygons)
 house_mask=unary_union(polygons+[Polygon(p["rings"][0],p["rings"][1:]) for p in original["build"].values()]
  +[Polygon(p["rings"][0],p["rings"][1:]) for ps in background["groups"].values() for p in ps
    if Polygon(p["rings"][0],p["rings"][1:]).intersects(window)])
 roads={i:LineString(r["vertices"]) for i,r in raw["roads"].items()}
 assert all(q["at"] in raw["roads"][q["a"]]["vertices"] and q["at"] in raw["roads"][q["b"]]["vertices"] for q in raw["junctions"])
 # Union the verified original road beds before cutting the chunk triangles. No overlap
 # between road strips at the real shared nodes; subtract any already-owned coverage.
 paved=unary_union([g.buffer(raw["roads"][i]["widthM"]/2,cap_style="flat",join_style="round",quad_segs=3) for i,g in roads.items()])
 new=paved.intersection(window).difference(unary_union([old,house_mask]))
 assert new.intersection(old).area<1e-8 and new.intersection(house_mask).area<1e-8
 for i,axis in roads.items():
  assert axis.difference(unary_union([new,old]).buffer(.003)).length<.015, i
 def contact(at):
  return round(new.buffer(.002).intersection(old.boundary).intersection(Point(at).buffer(8)).length,3)
 meets={k:contact(raw["roads"][k]["vertices"][0 if k=="10721896" else -1]) for k in ("10721896","3691711")}
 cap=raw["southernCap"]["cap"]
 assert cap==connector["sources"][-1]["axis"][-1]==raw["roads"]["7678982"]["vertices"][0]
 meets["southernConnector"]=contact(cap)
 assert min(meets.values())>4
 extent={};cells={}
 def grow(k,x,z):
  a=extent.get(k,[x,z,x,z]);extent[k]=[min(a[0],x),min(a[1],z),max(a[2],x),max(a[3],z)]
 for e in range(floor(raw["bounds"][0]/96),floor(raw["bounds"][2]/96)+1):
  for n in range(floor(raw["bounds"][1]/96),floor(raw["bounds"][3]/96)+1):
   cut=new.intersection(box(96*e,96*n,96*(e+1),96*(n+1)))
   ts=[[[round(e*1000),round(n*1000)] for e,n in t.exterior.coords[:3]]
       for q in pieces(cut) for t in constrained_delaunay_triangles(q).geoms if t.area>2e-6]
   # An area smaller than half a square millimetre can collapse to one integer edge.
   ts=[t for t in ts if Polygon(t).area>0]
   if not ts:continue
   k=f"x{e}-z{n}";cells[k]=ts
   for x,z in (p for t in ts for p in t):grow(k,x/1000,z/1000)
 receipts={}
 for i,ps in houses.items():
  rx,rz,RX,RZ=unary_union(ps).bounds;k=f"x{floor(((rx+RX)/2)/96)}-z{floor(((rz+RZ)/2)/96)}"
  grow(k,rx,rz);grow(k,RX,RZ)
  roofs=[]
  for g in ps:
   roof=[[[round(x,4),round(z,4)] for x,z in t.exterior.coords[:3]] for t in constrained_delaunay_triangles(g).geoms if t.area>1e-8]
   assert abs(sum(Polygon(t).area for t in roof)-g.area)<.01
   roofs.append(roof)
  receipts[i]=dict(cell=k,roofs=roofs,bounds=[rx,rz,RX,RZ],areaM2=round(sum(g.area for g in ps),4))
 return dict(bounds=extent,road=cells,houses=receipts,metrics=dict(groups=len(receipts),parts=len(polygons),junctions=len(raw["junctions"]),
  roofAreaM2=round(sum(g.area for g in polygons),4),routeLengthM=round(sum(g.length for g in roads.values()),3),
  newRoadAreaM2=round(new.area,4),contactM=meets,duplicateRoadM2=round(new.intersection(old).area,9),
  houseRoadOverlapM2=round(new.intersection(house_mask).area,9)))
def main():
 a=argparse.ArgumentParser(description=__doc__);a.add_argument("--check",action="store_true");args=a.parse_args()
 data=build(read(P/"corridor.source.json"),read(P/"source.json"),read(P/"generated.json"),read(P.parent/"northeast-mulyanka-outer/source.json"),
  read(P.parent/"northeast-nifantova-connector/source.json"))
 p=P/"corridor.generated.json";b=(json.dumps(data,sort_keys=True,separators=(",",":"))+"\n").encode()
 if args.check and b!=p.read_bytes():raise SystemExit("North corridor bake changed")
 if not args.check:p.write_bytes(b)
 print(data["metrics"],data["bounds"])
if __name__=="__main__":main()
