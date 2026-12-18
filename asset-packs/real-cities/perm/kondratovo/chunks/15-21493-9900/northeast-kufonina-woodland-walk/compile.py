"""Keep the original western footway, archived woodland profile and honest end caps."""
import json,argparse,random
from pathlib import Path
from math import floor
from shapely import unary_union,constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point,box
P=Path(__file__).parent
def read(p):return json.loads(p.read_text(encoding="utf-8"))
def pieces(s):
 if s.geom_type=="Polygon" and not s.is_empty:yield s
 elif hasattr(s,"geoms"):
  for g in s.geoms:yield from pieces(g)
def polygon(r):return Polygon(r[0],r[1:])
def base(a):
 return Polygon([(x*.001,z*.001) for x,z in a])
def bake(raw,neighbor,near_source):
 win=box(*raw["bounds"])
 old={}
 for typ in ("site","road","walk","green"):
  old[typ]=unary_union([base(t) for c in neighbor["cells"].values() for t in c.get(typ,[])
   if base(t).is_valid and base(t).intersects(win)])
 houses=unary_union([polygon(k["rings"]) for k in near_source["building"].values() if polygon(k["rings"]).intersects(win)])
 axes={i:LineString(r["axis"]) for i,r in raw["route"].items()}
 keep={"5353623","1138055","9504541"}
 if axes["1138057"].distance(unary_union([axes[k] for k in keep]))<.01:keep.add("1138057")
 for q in raw["junctions"]:assert all(q["at"] in raw["route"][q[k]]["axis"] for k in ("a","b"))
 walkmask=unary_union([axes[i].buffer(raw["route"][i]["widthM"]/2,cap_style="flat",join_style="round",quad_segs=3) for i in keep])
 assert axes["5353623"].distance(Point(raw["nativeStreetContact"]))<.0001
 assert old["road"].covers(Point(raw["nativeStreetContact"]))
 preserved=unary_union([old[k] for k in ("road","walk")]+[houses])
 foot=walkmask.difference(preserved)
 # Test actual retained walk plus earlier street, not the pre-mask intended band.
 assert sum(g.difference(unary_union([foot,old["road"],old["walk"]]).buffer(.004)).length for k,g in axes.items() if k in keep)<.02
 greens={i:polygon(q["rings"]) for i,q in raw["green"].items()}
 past=unary_union([preserved,old["green"],foot])
 green=unary_union(list(greens.values())).difference(past)
 assert green.intersection(unary_union([foot,past])).area<1e-7
 assert foot.intersection(preserved).area<1e-7
 terrain=unary_union([green,foot]).buffer(3,join_style="bevel").intersection(win).difference(old["site"])
 cell={}; bounds={}
 def grow(k,x,z):
  a=bounds.get(k,[x,z,x,z]);bounds[k]=[min(a[0],x),min(a[1],z),max(a[2],x),max(a[3],z)]
 for e in range(floor(raw["bounds"][0]/96),floor(raw["bounds"][2]/96)+1):
  for n in range(floor(raw["bounds"][1]/96),floor(raw["bounds"][3]/96)+1):
   k=f"x{e}-z{n}";q=box(96*e,96*n,96*(e+1),96*(n+1))
   for typ,g in [("walk",foot),("green",green),("terrain",terrain)]:
    ts=[[[round(x*1000),round(z*1000)] for x,z in t.exterior.coords[:3]]
       for p in pieces(g.intersection(q)) for t in constrained_delaunay_triangles(p).geoms if t.area>2e-6]
    ts=[t for t in ts if Polygon(t).area>0]
    if not ts:continue
    cell.setdefault(k,{})[typ]=ts
    for x,z in (p for t in ts for p in t):grow(k,x/1000,z/1000)
 # Tree positions are not known. Use deterministic varied native metre sampling,
 # only well inside the mapped woodland and away from every authored aperture.
 safe=greens["15678974"].intersection(green).buffer(-2.2)
 rng=random.Random(15678974);trees=[]
 x,z,X,Z=safe.bounds
 for _ in range(500):
  if len(trees)>=28:break
  a,b=rng.uniform(x,X),rng.uniform(z,Z)
  if not safe.contains(Point(a,b)) or any((a-t["e"])**2+(b-t["n"])**2<43 for t in trees):continue
  a,b=round(a,3),round(b,3);k=f"x{floor(a/96)}-z{floor(b/96)}"
  trees.append(dict(cell=k,e=a,n=b,h=round(rng.uniform(3.9,8.2),3),r=round(rng.uniform(1.05,2.1),3)))
  grow(k,a-2.1,b-2.1);grow(k,a+2.1,b+2.1)
 out=dict(bounds=bounds,cells=cell,trees=trees,metrics=dict(routes=sorted(keep),routeM=round(sum(axes[k].length for k in keep),3),
  newFootM2=round(foot.area,4),mappedVegetationM2=round(green.area,3),overlapM2=round(foot.intersection(preserved).area,9),trees=len(trees)))
 return out
if __name__=="__main__":
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("--check",action="store_true");args=parser.parse_args()
 neighbor=P.parent/"northeast-mulyanka-east-residential"
 result=bake(read(P/"source.json"),read(neighbor/"generated.json"),read(neighbor/"source.json"))
 payload=(json.dumps(result,sort_keys=True,separators=(",",":"))+"\n").encode()
 out=P/"generated.json"
 if args.check and out.read_text(encoding="utf-8").encode()!=payload:raise SystemExit("West Kufonina bake changed")
 if not args.check:out.write_bytes(payload)
 print(result["metrics"],result["bounds"])
