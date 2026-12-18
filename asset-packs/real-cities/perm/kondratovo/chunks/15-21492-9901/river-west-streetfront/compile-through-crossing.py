"""Bake one signed historic crossing from exact MapToGame axes in ENU metres."""
from pathlib import Path
import argparse,json
from math import floor
from shapely import unary_union,constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point,box

P=Path(__file__).parent
def read(p):return json.loads(p.read_text(encoding="utf-8"))
def pieces(s):
 if s.geom_type=="Polygon" and not s.is_empty:
  yield s
 elif hasattr(s,"geoms"):
  for g in s.geoms:yield from pieces(g)
def load_cells(data,key,scale):
 return unary_union([Polygon([(x/scale,z/scale) for x,z in t])
  for c in data.values() for t in (c.get(key,[]) if key else c)])
def build(s,arterial,front,neighbor):
 lines=s["sourceLines"];z=LineString(lines[s["id"]]);a,b=z.boundary.geoms
 aN=LineString(lines["10060412"]);aS=LineString(lines["18853536"])
 assert Point(lines["10060412"][-1]).equals(a) and Point(lines["18853536"][0]).equals(b)
 road=load_cells(arterial,None,1)
 area=box(1154,1002,1176,1033)
 deck=road.intersection(area)
 oldWalk=load_cells(front,"walk",1000).union(load_cells(neighbor,"walk",1000))
 oldGrass=load_cells(front,"green",1000)
 # Use the same signed path axes. A very short extended strip reaches the
 # exact existing road deck; it adds no off-axis paving or new crossing.
 def approach(line,origin,f):
  link=LineString([origin,z.interpolate(f)])
  return unary_union([line,link]).buffer(s["walkWidthM"]/2,cap_style="flat",join_style="round",quad_segs=3)
 base=approach(aN,a,.52*z.length).union(approach(aS,b,.52*z.length))
 walk=base.difference(unary_union([road,oldWalk,oldGrass])).intersection(area)
 # Fit visible old style yellow/white rectangles into the surveyed carriageway;
 # no declaration of a raised deck/collision or fresh paint in another year.
 stripes=[]
 for i in range(7):
  d=.67+.90*i
  seg=LineString([z.interpolate(d-.246),z.interpolate(d+.246)])
  stripe=seg.buffer(s["markWidthM"]/2,cap_style="flat").intersection(deck)
  assert stripe.area>.8
  stripes.append(stripe)
 contact=walk.boundary.intersection(deck.buffer(.002)).length
 assert contact>2.9
 assert walk.intersection(road).area<1e-8 and walk.intersection(oldGrass).area<1e-8
 for sign in s["signs"]:
  xy=Point(sign["anchoredAt"])
  assert xy.distance(road)>.4 and xy.distance(walk)>.15
 groups={"approach":walk,"white":unary_union(stripes[::2]),"yellow":unary_union(stripes[1::2])}
 cells={};bounds={}
 for k,g in groups.items():
  for e in range(floor(area.bounds[0]/96),floor(area.bounds[2]/96)+1):
   for n in range(floor(area.bounds[1]/96),floor(area.bounds[3]/96)+1):
    cell=box(e*96,n*96,(e+1)*96,(n+1)*96);part=g.intersection(cell)
    tris=[[[round(x*1000),round(z*1000)] for x,z in t.exterior.coords[:3]] for p in pieces(part)
            for t in constrained_delaunay_triangles(p).geoms if t.area>2e-6]
    if tris:cells.setdefault(f"x{e}-z{n}",{})[k]=tris
 for key,g in cells.items():
  x,zz=zip(*(p for ts in g.values() for t in ts for p in t))
  bounds[key]=[min(x)/1000,min(zz)/1000,max(x)/1000,max(zz)/1000]
 return dict(cells=cells,bounds=bounds,metrics=dict(axisM=round(z.length,4),crossings=1,
  traversedArterialM=round(z.intersection(deck).length,4),stripeCount=len(stripes),
  approachesM=round(aN.length+aS.length,4),pavingM2=round(walk.area,4),
  roadContactM=round(contact,4),roadOverlapM2=round(walk.intersection(road).area,9),
  lawnOverlapM2=round(walk.intersection(oldGrass).area,9)))
def main():
 a=argparse.ArgumentParser(description=__doc__);a.add_argument("--check",action="store_true");args=a.parse_args()
 data=build(read(P/"east-through-crossing.source.json"),read(P.parent/"yablokova-middle-link/generated.json")["cells"],
     read(P/"streetfront.generated.json")["cells"],read(P.parent/"river-west-neighborhood/neighborhood.generated.json")["cells"])
 p=P/"east-through-crossing.generated.json";b=(json.dumps(data,sort_keys=True,separators=(",",":"))+"\n").encode()
 if args.check and b!=p.read_bytes():raise SystemExit("Survey crosswalk bake changed")
 if not args.check:p.write_bytes(b)
 print(data["metrics"],data["bounds"])
if __name__=="__main__":main()
