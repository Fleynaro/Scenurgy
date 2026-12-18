"""Bake the surveyed public upper frontage and the photographed store footway."""
import argparse,json
from math import floor
from pathlib import Path
from shapely import unary_union,constrained_delaunay_triangles
from shapely.geometry import Polygon,LineString,Point,box
P=Path(__file__).parent
def read(p):return json.loads(Path(p).read_text(encoding="utf-8"))
def pieces(s):
 if s.geom_type=="Polygon" and not s.is_empty:yield s
 elif hasattr(s,"geoms"):
  for g in s.geoms:yield from pieces(g)
def tris(poly):
 return [q for p in pieces(poly) for t in constrained_delaunay_triangles(p).geoms
  if t.area>2e-6 and Polygon(q:=[[round(x*1000),round(y*1000)] for x,y in t.exterior.coords[:3]]).area>0]
def sourcePaving(v):
 return LineString(v["axis"]).buffer(v["nominalWidthM"]/2,cap_style="flat",join_style="round",quad_segs=4)
def bake():
 raw=read(P/"source.json");lanes=raw["lanes"]
 nearby=P.parent/"northeast-mulyanka-east-residential"
 other=read(nearby/"source.json")
 generated=read(nearby/"generated.json")["cells"]
 clip=box(1924,1708,1984,1875)
 prior={}
 for section in ("road","walk","green"):
  p=[Polygon([(x/1000,n/1000) for x,n in t]) for cell in generated.values() for t in cell.get(section,[])]
  prior[section]=unary_union([q for q in p if q.intersects(clip)])
 baseline=unary_union(list(prior.values()))
 oldRoad=other["route"]["2861236"]
 returnStub=LineString(oldRoad["axis"])
 lane=LineString(lanes["frontage"]["axis"])
 walk=LineString(lanes["pavement"]["axis"])
 arc=LineString(lanes["shopShortcut"]["axis"])
 joints={"westernArcade":[1959.4208,1819.0346],
         "northCap":lanes["frontage"]["axis"][-1],"southCap":lanes["frontage"]["axis"][0],
         "existingShopPath":lanes["shopShortcut"]["axis"][-1]}
 for key,first,second in [("westernArcade",lane,returnStub),("northCap",lane,walk),("southCap",lane,walk),("southCap",walk,arc)]:
  p=Point(joints[key])
  assert max(p.distance(first),p.distance(second))<.00011
 house=unary_union([Polygon(o["rings"][0],o["rings"][1:]) for o in other["building"].values()])
 rawRoad=unary_union([sourcePaving(lanes["frontage"]),sourcePaving(oldRoad)]).difference(house)
 road=rawRoad.difference(baseline)
 paved=unary_union([sourcePaving(lanes["pavement"]),sourcePaving(lanes["shopShortcut"])]).difference(unary_union([rawRoad,house,baseline]))
 sources=raw["turf"]["rings"]
 turf=Polygon(sources[0],sources[1:]).difference(unary_union([paved,rawRoad,house,baseline]))
 for axis,union in [(lane,unary_union([road,prior["road"]])),(returnStub,unary_union([road,prior["road"],house])),
      (walk,unary_union([road,paved,prior["road"],prior["walk"]])),(arc,unary_union([road,paved,prior["road"],prior["walk"]]))]:
  gap=axis.difference(union.buffer(.013)).length
  assert gap<.006,gap
 values={"road":road,"walk":paved,"green":turf}
 assert max(road.intersection(paved).area,road.intersection(turf).area,paved.intersection(turf).area)<1e-8
 assert max(v.intersection(baseline).area for v in values.values())<1e-8
 assert all(v.is_valid and v.area>250 for v in values.values())
 cellData={};bounds={}
 west,south,east,north=unary_union(list(values.values())).bounds
 for x in range(floor(west/96),floor(east/96)+1):
  for z in range(floor(south/96),floor(north/96)+1):
   key=f"x{x}-z{z}"
   cell=box(x*96,z*96,(x+1)*96,(z+1)*96)
   chunks={k:t for k,v in values.items() if (t:=tris(v.intersection(cell)))}
   if not chunks:continue
   cellData[key]=chunks;p=[(x,z) for q in chunks.values() for t in q for x,z in t]
   bounds[key]=[min(q[0] for q in p)/1000,min(q[1] for q in p)/1000,max(q[0] for q in p)/1000,max(q[1] for q in p)/1000]
 return dict(cells=cellData,bounds=bounds,joints=joints,metrics=dict(
  frontageM=round(lane.length,4),directWalkM=round(walk.length,4),shopWalkM=round(arc.length,4),
  roadM2=round(road.area,4),walkM2=round(paved.area,4),greenM2=round(turf.area,4),overlapM2=0))
if __name__=="__main__":
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("--check",action="store_true");args=parser.parse_args()
 result=bake(); payload=json.dumps(result,sort_keys=True,separators=(",",":"))+"\n";out=P/"generated.json"
 if args.check and out.read_text(encoding="utf-8")!=payload:raise SystemExit("East public-footway bake differs")
 if not args.check:out.write_text(payload,encoding="utf-8")
 print(result["metrics"],result["bounds"],result["joints"])
