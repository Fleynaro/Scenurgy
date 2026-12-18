"""Bake only the part of source footway 17901971 not already in the scene."""
from pathlib import Path
import argparse,json
from math import floor
from shapely import unary_union,constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point,box

P=Path(__file__).parent
def read(p):return json.loads(p.read_text(encoding="utf-8"))
def bake(raw,outer):
 old_axis,new_axis=[LineString(a["axis"]) for a in raw["parts"]]
 seam=Point(old_axis.coords[-1]).distance(Point(new_axis.coords[0]))
 assert seam<.05 and tuple(raw["startAnchor"]["sameVertex"])==old_axis.coords[0]
 buf=new_axis.buffer(raw["widthM"]/2,cap_style="flat",join_style="round",quad_segs=3)
 masks=unary_union([Polygon(t) for a in outer["cells"].values() for k in ("lane","walk","parking","green")
   for t in a.get(k,[]) if Polygon(t).is_valid and Polygon(t).intersects(buf)])
 cut=buf.difference(masks)
 pieces=[cut] if cut.geom_type=="Polygon" else [h for h in cut.geoms if h.geom_type=="Polygon"]
 ground=max(pieces,key=lambda g:g.area)
 assert ground.is_valid and ground.distance(Point(new_axis.coords[-1]))<.002
 # Do not lay tiny parallel slivers along the already accepted paving edge.
 assert sum(g.area for g in pieces if g!=ground)<1.0
 assert new_axis.difference(unary_union([ground,masks]).buffer(.002)).length<.001
 assert ground.intersection(masks).area<1e-8
 prev=new_axis.intersection(masks)
 assert prev.geom_type=="LineString" and Point(prev.coords[0]).distance(Point(new_axis.coords[0]))<.002
 join=Point(prev.coords[-1])
 contact=ground.buffer(.002).intersection(masks.boundary).intersection(join.buffer(1.7)).length
 assert 1.45<contact<5.0, contact
 cut={}
 bounds={}
 rx,rz,RX,RZ=ground.bounds
 for e in range(floor(rx/96),floor(RX/96)+1):
  for n in range(floor(rz/96),floor(RZ/96)+1):
   q=ground.intersection(box(96*e,96*n,96*(e+1),96*(n+1)))
   if q.is_empty:continue
   pieces=[q] if q.geom_type=="Polygon" else [h for h in q.geoms if h.geom_type=="Polygon"]
   triangles=[[[round(x*1000),round(z*1000)] for x,z in t.exterior.coords[:3]]
    for part in pieces for t in constrained_delaunay_triangles(part).geoms if t.area>2e-6]
   triangles=[t for t in triangles if Polygon(t).area>0]
   if not triangles:continue
   k=f"x{e}-z{n}"
   cut[k]=triangles
   bounds[k]=[v/1000 for v in unary_union([Polygon(t) for t in triangles]).bounds]
 return dict(cells=cut,bounds=bounds,metrics=dict(seamM=round(seam,5),eastAxisM=round(new_axis.length,4),
  appendedAxisM=round(new_axis.difference(masks).length,4),pavingM2=round(ground.area,4),
  contactM=round(contact,4),duplicateM2=round(ground.intersection(masks).area,9)))
if __name__=="__main__":
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("--check",action="store_true");args=parser.parse_args()
 result=bake(read(P/"source.json"),read(P.parent/"northeast-mulyanka-outer/source.json"))
 payload=(json.dumps(result,sort_keys=True,separators=(",",":"))+"\n").encode()
 out=P/"generated.json"
 if args.check and out.read_text(encoding="utf-8").encode()!=payload:raise SystemExit("East Mulyanka footway bake changed")
 if not args.check:out.write_bytes(payload)
 print(result["metrics"],result["bounds"])
