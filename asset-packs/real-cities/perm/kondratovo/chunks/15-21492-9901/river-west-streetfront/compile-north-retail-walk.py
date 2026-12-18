"""Bake public paver ends of an unpainted source crossing, without touching its road."""
from pathlib import Path
import argparse,json
from math import floor
from shapely import unary_union,constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point,box

P=Path(__file__).parent
def read(p):return json.loads(p.read_text(encoding="utf-8"))
def groups(g):
 if g.geom_type=="Polygon" and not g.is_empty:
  yield g
 elif hasattr(g,"geoms"):
  for child in g.geoms:yield from groups(child)
def layers(cells,keys,scale,clip):
 return unary_union([Polygon([(x/scale,z/scale) for x,z in t])
  for c in cells.values() for k in keys for t in c.get(k,[])
  if Polygon([(x/scale,z/scale) for x,z in t]).intersects(clip)])
def build(s,outer,arterial,front):
 l=s["sourceLines"];z=LineString(l[s["id"]]);a,b=z.boundary.geoms
 A=LineString(l["18684388"]);B=LineString(l["18371591"])
 assert A.boundary.distance(a)<.001 and B.boundary.distance(b)<.001
 scope=box(*s["ownershipWindow"]);nearCross=box(*s["window"])
 legacy=layers(arterial,(s["arterial"],),1000,scope)
 inherited=layers(outer,("lane",),1,scope)
 oldRoad=legacy.union(inherited)
 oldWalk=layers(outer,("walk",),1,scope).union(layers(front,("walk",),1000,scope)).union(layers(arterial,(s["parallelWalkId"],),1000,scope))
 oldPark=layers(outer,("parking",),1,scope)
 grass=layers(outer,("green",),1,scope).union(layers(front,("green",),1000,scope))
 # The WEST owner ends at the published meridian; the north tile starts
 # later. Clip a literal existing centreline ribbon between their surfaces.
 roadAxis=LineString(s["streetAxis"])
 whole=roadAxis.buffer(s["streetWidthM"]/2,cap_style="flat",join_style="mitre").intersection(scope)
 road=whole.difference(unary_union([oldRoad,grass]))
 roadUsed=road.union(oldRoad)
 # Keep the actual adjacent sidewalk from the same existing source.
 sideAxis=LineString(s["parallelWalkAxis"])
 side=sideAxis.buffer(s["parallelWalkWidthM"]/2,cap_style="flat",join_style="mitre").intersection(scope)
 side=side.difference(unary_union([roadUsed,oldWalk,oldPark,grass]))
 # Keep 0.9 m on the both archived approach axes so the ends overlap in
 # construction but their submitted triangles do not double existing paving.
 def extension(line,p):
  d=line.project(p)
  return LineString([p,line.interpolate(min(line.length,d+.9) if d<.01 else max(0,d-.9))])
 strip=unary_union([z,extension(A,a),extension(B,b)]).buffer(s["walkWidthM"]/2,cap_style="flat",join_style="round")
 crossing=strip.intersection(nearCross).difference(unary_union([roadUsed,side,oldPark,oldWalk,grass]))
 road_contact=crossing.intersection(roadUsed.boundary.buffer(.002)).area
 legacy_contact=legacy.boundary.intersection(road.buffer(.002)).length
 inherited_contact=inherited.boundary.intersection(road.buffer(.002)).length
 assert 2<z.intersection(roadUsed).length<10 and road_contact>.005
 assert legacy_contact>4 and inherited_contact>4
 assert road.intersection(oldRoad).area<1e-8
 assert crossing.intersection(roadUsed).area<1e-8 and crossing.intersection(oldWalk).area<1e-8 and crossing.intersection(grass).area<1e-8
 pieces={"lane":road,"walk":side,"crossing":crossing}
 cells={};bounds={}
 for key,g in pieces.items():
  for e in range(floor(scope.bounds[0]/96),floor(scope.bounds[2]/96)+1):
   for n in range(floor(scope.bounds[1]/96),floor(scope.bounds[3]/96)+1):
    part=g.intersection(box(e*96,n*96,(e+1)*96,(n+1)*96))
    if part.area<1e-5:continue
    tris=[[[round(x*1000),round(z*1000)] for x,z in t.exterior.coords[:3]]
     for p in groups(part) for t in constrained_delaunay_triangles(p).geoms if t.area>2e-6]
    if not tris:continue
    cell=f"x{e}-z{n}";cells.setdefault(cell,{})[key]=tris
 for cell,ts in cells.items():
  xx,zz=zip(*(p for t in ts.values() for tri in t for p in tri))
  bounds[cell]=[min(xx)/1000,min(zz)/1000,max(xx)/1000,max(zz)/1000]
 return dict(cells=cells,bounds=bounds,metrics=dict(axisM=round(z.length,4),axisOnExistingRoadM=round(z.intersection(roadUsed).length,4),
  roadM2=round(road.area,4),walkM2=round(side.area,4),pavementM2=round(crossing.area,4),
  westJoinM=round(legacy_contact,4),northJoinM=round(inherited_contact,4),
  establishedDeckContactBandM2=round(road_contact,6),roadOverlapM2=round(road.intersection(oldRoad).area,9),
  roadGrassOverlapM2=round(road.intersection(grass).area,9),crossingDeckOverlapM2=round(crossing.intersection(roadUsed).area,9),walkOverlapM2=round(crossing.intersection(oldWalk).area,9),
  grassOverlapM2=round(crossing.intersection(grass).area,9),paintStripes=0))
def main():
 a=argparse.ArgumentParser(description=__doc__);a.add_argument("--check",action="store_true");args=a.parse_args()
 data=build(read(P/"north-retail-walk.source.json"),read(P.parent.parent/"15-21492-9900/northeast-mulyanka-outer/source.json")["cells"],
  read(P.parent/"artemyevskaya-source-link/generated.json")["cells"],read(P/"streetfront.generated.json")["cells"])
 p=P/"north-retail-walk.generated.json";b=(json.dumps(data,sort_keys=True,separators=(",",":"))+"\n").encode()
 if args.check and b!=p.read_text(encoding="utf-8").encode():raise SystemExit("Survey retail crossing bake changed")
 if not args.check:p.write_bytes(b)
 print(data["metrics"],data["bounds"])
if __name__=="__main__":main()
