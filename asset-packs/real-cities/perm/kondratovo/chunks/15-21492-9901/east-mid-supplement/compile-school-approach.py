"""Bake the single visible forecourt against the unchanged source civic ring.

The hardstand extent is an interpretation, not a source polygon. Its frontage
is referenced to the correct west facade; the other end joins the existing
archive road. No added route graph, lawn change, or parking positions.
"""
import argparse,json
from math import hypot,floor
from pathlib import Path
from shapely import unary_union,constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point,box
from shapely.ops import nearest_points
P=Path(__file__).parent
def read(p):return json.loads(p.read_text(encoding="utf-8"))
def main():
 a=argparse.ArgumentParser(description=__doc__);a.add_argument("--check",action="store_true");args=a.parse_args()
 g=read(P/"g5170196486.json")["parts"][0]["polys"][0]
 f,b=[tuple(n/100 for n in p) for p in (g["rings"][0][2],g["rings"][0][3])]
 t=((b[0]-f[0])/hypot(b[0]-f[0],b[1]-f[1]),(b[1]-f[1])/hypot(b[0]-f[0],b[1]-f[1]));n=(-t[1],t[0])
 def at(frac,offset=0):
  return (f[0]+(b[0]-f[0])*frac+n[0]*offset,f[1]+(b[1]-f[1])*frac+n[1]*offset)
 source=read(P.parent/"river-west-neighborhood/neighborhood.source.json")
 axis=LineString(next(v["lines"][0] for v in source["roads"] if v["id"]=="19236528")[4:11])
 baked=read(P.parent/"river-west-neighborhood/neighborhood.generated.json")["cells"]
 road=unary_union([Polygon([(x/1000,z/1000) for x,z in tri]) for part in baked.values() for tri in part.get("road",[])])
 street=read(P.parent/"river-west-streetfront/streetfront.generated.json")["cells"]
 lawns=unary_union([Polygon([(x/1000,z/1000) for x,z in tri]) for part in street.values() for tri in part.get("green",[])])
 assert road.area>0 and lawns.area>0
 frontage=Polygon([at(.316),at(.587),at(.587,4),at(.316,4)])
 seat=Point(at(.451,2))
 _,end=nearest_points(seat,axis)
 spur=LineString([seat,end]).buffer(2.4,cap_style="flat",join_style="mitre")
 inside=Polygon([[x/100,z/100] for x,z in g["rings"][0]],[[[x/100,z/100] for x,z in r] for r in g["rings"][1:]])
 patch=frontage.union(spur).difference(unary_union([road,lawns,inside]))
 assert patch.is_valid and patch.geom_type=="Polygon" and 35<patch.area<180
 contact=road.boundary.intersection(patch.buffer(.002)).length
 assert contact>4.0
 cells={}
 bounds={}
 a,b,e,n=patch.bounds
 for i in range(floor(a/96),floor(e/96)+1):
  for j in range(floor(b/96),floor(n/96)+1):
   cut=patch.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
   if cut.is_empty or cut.area<1e-8:continue
   ps=[cut] if cut.geom_type=="Polygon" else [k for k in cut.geoms if k.geom_type=="Polygon"]
   tri=[[[round(x*1000),round(z*1000)] for x,z in t.exterior.coords[:3]]
    for p in ps for t in constrained_delaunay_triangles(p).geoms if t.area>1e-8]
   k=f"x{i}-z{j}"
   cells[k]=tri
   xx,zz=zip(*(p for t in tri for p in t))
   bounds[k]=[min(xx)/1000,min(zz)/1000,max(xx)/1000,max(zz)/1000]
 data=dict(cells=cells,bounds=bounds,metrics=dict(source="19236528",areaM2=round(patch.area,3),
  roadContactM=round(contact,3),roadOverlapM2=round(patch.intersection(road).area,8),
  lawnOverlapM2=round(patch.intersection(lawns).area,8)))
 output=P/"school-approach.generated.json"
 body=(json.dumps(data,sort_keys=True,separators=(",",":"))+"\n").encode()
 if args.check and output.read_bytes()!=body:raise SystemExit("School approach bake drift")
 if not args.check:output.write_bytes(body)
 print(data["metrics"],data["bounds"])
if __name__=="__main__":main()
