"""Checked ground along the west side of source road 6504970 at public hall 1A.
Rebuilds a metre-scale render complement to the archive, not the road graph.
No texture, cars, people, site access or target position records are imported.
"""
import argparse
import json
import math
import runpy
from pathlib import Path
from shapely import make_valid
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

HERE=Path(__file__).resolve().parent
TILE=HERE.parent
LINK=runpy.run_path(str(TILE.parent/"sadovoe-ring-corridor"/"compile-connector.py"))
LIB=LINK["LIB"]
OUT=HERE/"hall-street.generated.json"
STATIONS=("1408430239_648994062_23_1691911023","1408430054_648993602_23_1691911025",
 "1408429983_648992457_23_1691911028","1408429947_648991996_23_1691911029",
 "1408429798_648990952_23_1691911032","1408429708_648990413_23_1691911034",
 "1408429637_648989896_23_1691911036","1408429631_648988740_23_1691911039",
 "1408429631_648988156_23_1691911040","1408429649_648987056_23_1691911043",
 "1408429673_648985955_23_1691911046","1408429703_648985405_23_1691911048","1408429720_648984933_23_1691911049",
 "1408430514_648990671_23_1691911170")
# Ordered observed west curb noses; gaps deliberately retain the existing
# branch at about n58 m and the original source paths at n73/n89/n101/n113.
EDGES={
 "southPocket":[(199.05,22.),(196.56,24.1),(195.80,27.0),(195.69,30.1),
  (195.62,33.16),(194.45,36.64),(195.25,39.12),(196.84,42.1),(198.25,44.23)],
 "southShoulder":[(198.25,44.23),(198.21,46.94),(197.86,50.2),(197.57,53.35),(197.44,56.78)],
 "midPocket":[(197.64,55.55),(196.82,57.4),(195.03,59.42),(192.03,60.82),
  (191.87,62.12),(193.43,64.42),(195.51,65.27),(195.96,68.12)],
 "vergeShoulder":[(195.96,68.12),(195.76,71.8),(195.68,74.62),(195.83,79.8),
  (195.95,84.82),(196.07,89.23),(196.03,93.93),(196.21,97.10),(196.05,100.16)],
 "northPocket":[(196.05,100.16),(194.18,101.26),(191.42,103.17),(185.3,103.68),
  (183.41,105.49),(181.88,108.10),(181.64,111.73),(183.16,113.75),(186.84,115.10),
  (190.92,116.39),(196.64,116.80)]
}
COURT=[(181.76,79.78),(192.58,79.79),(193.18,80.14),(193.27,89.22),
 (192.82,92.88),(191.10,93.24),(183.86,92.96),(181.61,92.79)]
FENCE=[(194.86,43.56),(195.14,46.18),(195.30,49.57),(195.09,53.23),
 (194.52,56.69),(193.21,58.74),(191.85,59.58)]
BENCHES=[(181.67,83.5,4.0),(181.77,89.20,4.0)]
MARKS=[(191.38,83.22,0.42),(191.29,86.03,0.42),(191.16,88.78,0.39),
 (189.03,82.47,0.37),(188.90,89.67,0.34),(184.91,85.16,0.32)]
def generate():
 data=json.loads((TILE/"archive-inventory.json").read_text(encoding="utf-8"))
 street=data["streets"]
 target=next(f for f in street if (f["kind"],f["id"],f["ref"])==("road","6504970",0))
 assert target["cls"]=="8" and [19720,6475] in target["lines"][1] and [19783,11780] in target["lines"][1]
 route=LIB["metres"](target["lines"][1])
 def e_at(n):
  for a,b in zip(route,route[1:]):
   if a[1]<=n<=b[1] and b[1]-a[1]>.005:return a[0]+(b[0]-a[0])*(n-a[1])/(b[1]-a[1])
  raise ValueError(f"{n} is outside the preserved drive")
 def strip_to_road(p):
  knots=sorted({*[n for _,n in p],*[n for _,n in route if p[0][1]<n<p[-1][1]]})
  # Extend under the existing strip first, then clip to exact archive widths.
  return make_valid(Polygon(p+[(e_at(n)+.014,n) for n in reversed(knots)]))
 def ribbon(points,w):
  return LineString(points).buffer(w/2,quad_segs=4,cap_style="flat",join_style="round")
 scope=box(170.9,22.0,200.20,116.81)
 hard=LIB["archive_cover"]([f for f in street if f["kind"]!="green"],scope)
 planted=LIB["archive_cover"]([f for f in street if f["kind"]=="green"],scope)
 # Plane evidence overrides ONLY the photo-bounded segment of this green record;
 # stock ground pixels are not transferred. Other registered green stays intact.
 localLawn=LIB["archive_cover"]([f for f in street if f["kind"]=="green" and f["id"]!="4708159"],scope)
 building=unary_union([Polygon(r[0],r[1:]) for g in data["buildings"] for p in g["parts"]
  for q in p["polys"] for r in [[LIB["metres"](v) for v in q["rings"]]]
  if Polygon(r[0],r[1:]).intersects(scope)]).buffer(.085)
 clear=hard.union(building)
 paths=unary_union([
  ribbon([(173.9,29.7),(174.68,41.08),(175.38,54.49),(176.16,67.17),(176.75,84.82),(176.96,94.82)],4.12),
  ribbon([(174.6,56.16),(181.14,56.01),(186.62,56.68),(189.54,57.16)],2.14)])
 links=unary_union([
  ribbon([(190.09,78.97),(192.91,79.39),(195.90,79.10)],1.50),
  ribbon([(187.03,93.28),(191.86,93.58),(195.87,95.03)],1.47),
  ribbon([(185.58,65.33),(190.85,65.83),(193.80,65.82)],1.44)])
 curbs=[]
 for name,p in EDGES.items():
  g=ribbon(p,.18)
  # Do not place a curb across documented traversable inbound links.
  if name=="vergeShoulder":
   for a,b in [(72.13,73.94),(78.24,79.90),(88.32,89.65),(94.02,95.95)]:
    g=g.difference(box(194.9,a,197.05,b))
  curbs.append(g)
 shapes={
  "curbs":unary_union(curbs),
  "playCourt":make_valid(Polygon(COURT)),
  "courtWalks":links,
  "hallWalk":paths,
  **{k:strip_to_road(p) for k,p in EDGES.items()},
 }
 result={};forbidden=clear
 for k,raw in shapes.items():
  limit=forbidden.union(localLawn if k=="playCourt" else planted)
  v=raw.intersection(scope).difference(limit)
  assert v.intersection(clear).area<1e-7,(k,"archived drive, access axis or building")
  result[k]=v
  forbidden=forbidden.union(v)
 # Markings are restricted to the verified surface, hence no faux zebra or
 # lines over source routes. Five pale repetitions and one smaller faded one.
 ink=[]
 for x,n,r in MARKS:
  centre=Point(x,n)
  if not result["playCourt"].contains(centre.buffer(r+.015)):continue
  ink.append(centre.buffer(r*.19,quad_segs=3))
  for j in range(6):
   a=j*math.tau/6;base=(x+math.cos(a)*r*.62,n+math.sin(a)*r*.62)
   ink.append(Point(*base).buffer(r*.198,quad_segs=3))
 result["courtMarkings"]=unary_union(ink)
 def lines(shape):
  if shape.geom_type=="LineString":yield shape
  else:
   for s in getattr(shape,"geoms",()):yield from lines(s)
 cells={}
 for x in (1,2):
  for z in (0,1):
   mask=box(x*96,z*96,(x+1)*96,(z+1)*96)
   f={k:LINK["triangle_data"](v.intersection(mask)) for k,v in result.items() if v.intersection(mask).area>.002}
   if "curbs" in f:
    wall=[]
    for line in lines(result["curbs"].boundary.intersection(mask)):
     c=[(round(v[0]*1000),round(v[1]*1000)) for v in line.coords]
     for a,b in zip(c,c[1:]):
      if a!=b and not (a[0]==b[0] and a[0]%96000==0) and not (a[1]==b[1] and a[1]%96000==0):wall.append((a,b))
    f["curbs"]["sides"]=sorted(wall)
   if f:cells[f"x{x}-z{z}"]=f
 area={k:round(sum(cell.get(k,{}).get("areaM2",0) for cell in cells.values()),3) for k in result}
 assert len(cells)==4 and all(area[k]>2 for k in ("curbs","playCourt","southPocket","midPocket","northPocket","hallWalk","courtWalks")) and area["courtMarkings"]>.17,area
 return {"schema":1,"stations":STATIONS,"lengthM":94.8,"areaM2":area,"cells":cells,"divider":FENCE,"benches":BENCHES}

if __name__=="__main__":
 cli=argparse.ArgumentParser(description=__doc__);cli.add_argument("--check",action="store_true")
 result=generate();out=json.dumps(result,separators=(",",":"))+"\n"
 if cli.parse_args().check:
  if OUT.read_text(encoding="utf8")!=out:raise SystemExit("Surveyed hall street cache differs")
 else:OUT.write_text(out,encoding="utf8")
 print(result["areaM2"])
