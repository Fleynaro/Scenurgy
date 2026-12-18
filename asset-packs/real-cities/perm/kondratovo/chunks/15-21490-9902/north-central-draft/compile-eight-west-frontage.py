"""Compile the two public flanks of the original north-south road by #8A.
Street views supply ground character; the existing cm map decides where a
lawn/road/house is. The raw archived district and graph are never modified.
Run with no option to regenerate or --check to verify the mm cache.
"""
import argparse
import json
import runpy
from pathlib import Path
from shapely import make_valid
from shapely.geometry import Polygon, box, LineString
from shapely.ops import unary_union
HERE=Path(__file__).resolve().parent
TILE=HERE.parent
LINK=runpy.run_path(str(TILE.parent/"sadovoe-ring-corridor"/"compile-connector.py"))
LIB=LINK["LIB"]
OUT=HERE/"eight-west-frontage.generated.json"
# Saved public-road positions on 2025-09-15. Each was inspected looking east
# and west, including views over the real source islands and unpainted bays.
STATIONS=("1408409850_648990065_23_1759223876","1408410017_648986932_23_1759223872",
 "1408410214_648983698_23_1759223867","1408410399_648980599_23_1759223863",
 "1408410584_648977455_23_1759223858","1408410817_648974322_23_1759223477")

def generate():
 data=json.loads((TILE/"archive-inventory.json").read_text(encoding="utf-8"))
 street=data["streets"]; land=lambda id:next(f for f in street if f["kind"]=="green" and f["id"]==id and f["ref"]==0)
 road=next(f for f in street if f["kind"]=="road" and f["id"]=="11852634" and f["ref"]==0)
 assert road["lines"][0]==[[1176,22131],[791,13620],[89,1200]] and road["cls"]=="7"
 axis=LIB["metres"](road["lines"][0])
 def road_e(n):
  a,b=(axis[0],axis[1]) if n>=136.2 else (axis[1],axis[2])
  return a[0]+(b[0]-a[0])*(n-a[1])/(b[1]-a[1])
 def strip(z,w,x):
  a,b=z
  return Polygon([(w[0],a),(w[1],b),(x[1],b),(x[0],a)])
 pieces={}
 def add(kind,shape):pieces.setdefault(kind,[]).append(make_valid(shape))
 def panel(kind,z,w,x):
  if min(a-b for a,b in zip(x,w))>=-.00001:add(kind,strip(z,w,x))
 def rows(r,z0,z1):
  # Every original knot is retained. The crossing edges at the interval midpoint
  # are evaluated at its endpoints to avoid interpolating across a rounded nose.
  cuts=sorted({z0,z1,*[p[1] for p in r if z0<p[1]<z1]})
  for a,b in zip(cuts,cuts[1:]):
   m=(a+b)/2; ed=[]
   for p,q in zip(r,r[1:]+r[:1]):
    if min(p[1],q[1])<m<max(p[1],q[1]):
     at=lambda n:p[0]+(q[0]-p[0])*(n-p[1])/(q[1]-p[1])
     ed.append((at(m),at(a),at(b)))
   if not ed:continue
   ed.sort();yield (a,b),ed[0][1:],ed[-1][1:]
 def shift(a,dx):return tuple(x+dx for x in a)
 # No east-side road junction lies between n73 and n210; the two pedestrian
 # crossings get lowered openings. Three differently shaped parking pockets
 # are the negative space beside the actual source lawn noses, not a generic
 # parking rectangle. Only their surface is asserted; no inferred stall paint.
 for ident,lo,hi,pocketRange in [("2073059",73.,134.30,(87.32,116.21)),("3873101",138.9,164.80,(138.9,161.28)),("4708161",167.45,209.60,(171.79,189.25))]:
  ring=LIB["metres"](land(ident)["polys"][0]["rings"][0])
  for z,front,back in rows(ring,lo,hi):
   a,b=z;mid=(a+b)/2
   shoulder="pocket."+ident if pocketRange[0]<mid<pocketRange[1] else "eastShoulder"
   start=(road_e(a)+3.19,road_e(b)+3.19)
   panel(shoulder,z,start,shift(front,-.123))
   panel("islandLips",z,shift(front,-.123),shift(front,-.006))
   # The shop side is a continuous hard-surfaced sidewalk from facade to the
   # rear of the lawn (as distinct from the separate parking apron in front).
   panel("shopWalk",z,shift(back,.01),shift(back,3.55))
 for a,b,lo0,lo1 in [(134.30,138.9,20.78,21.14),(164.8,167.45,22.58,22.64)]:
  panel("shopWalk",(a,b),(lo0,lo1),(lo0+3.55,lo1+3.55))
 # Unlike the shop row, the western public walkway sits behind the near lawn;
 # west of it is not reconstructed. Both arms of source side road 14816747 and
 # the public pedestrian axis at n136 retain open throats.
 for ident,lo,hi in [("4708162",90.65,132.45),("3689225",138.25,180.95)]:
  ring=LIB["metres"](land(ident)["polys"][0]["rings"][0])
  for z,back,front in rows(ring,lo,hi):
   stop=tuple(road_e(n)-3.19 for n in z)
   panel("parkWalk",z,shift(back,-2.36),shift(back,-.012))
   panel("westLips",z,shift(front,.007),shift(front,.105))
   panel("westShoulder",z,shift(front,.105),stop)
 # The final short public lawn is in the two final panoramas but absent from
 # the supplied vegetation layer. Fit only the visible public verge between
 # the sidewalk and the curb. Broad corner at the actual side-road mouth.
 # These are source-station ground-ray estimates, not another road centreline.
 northRows=[(185.97,1.05,3.22),(186.84,.87,5.48),(187.84,.78,6.41),(189.19,.67,7.04),
  (191.48,.65,7.16),(194.41,.84,7.19),(196.50,.95,7.33),(202.45,1.31,7.71),(207.74,1.56,7.88),
  (209.95,1.61,7.90),(211.00,1.70,7.27)]
 for (a,l,r),(b,l2,r2) in zip(northRows,northRows[1:]):
  lo=(l,l2);hi=(r,r2);q=(a,b)
  panel("parkWalk",q,shift(lo,-2.27),lo);panel("northVerge",q,lo,shift(hi,-.118))
  panel("westLips",q,shift(hi,-.118),hi);panel("westShoulder",q,hi,(road_e(a)-3.12,road_e(b)-3.12))
 interest=box(-16,66,38,215)
 occupied=LIB["archive_cover"](street,interest)
 buildings=[]
 for g in data["buildings"]:
  for p in g["parts"]:
   for poly in p["polys"]:
    rings=[LIB["metres"](v) for v in poly["rings"]];shape=Polygon(rings[0],rings[1:])
    if shape.intersects(interest):buildings.append(shape)
 footprints=unary_union(buildings)
 limit=occupied.union(footprints.buffer(.035))
 # Clip overlaps in a stable priority order, including rounding at narrow lips.
 shapes={};emitted=limit
 for k in ("islandLips","westLips","shopWalk","parkWalk","northVerge","pocket.2073059","pocket.3873101","pocket.4708161","eastShoulder","westShoulder"):
  result=unary_union(pieces[k]).difference(emitted)
  assert result.intersection(limit).area<.000001,(k,"source overlap")
  shapes[k]=result;emitted=emitted.union(result)
 # Slice the exact same triangles by 96m gameplay cells, not by panorama tile;
 # do not require a cell-clipped source road in a cell which only contains path.
 cells={}
 for x in (-1,0):
  for z in (0,1,2):
   mask=box(x*96,z*96,(x+1)*96,(z+1)*96)
   patch={k:LINK["triangle_data"](v.intersection(mask)) for k,v in shapes.items() if v.intersection(mask).area>.002}
   # Boundary faces come from the physical caps before cell clipping. A native
   # cell cut is not a real vertical wall; do not generate walls along it.
   def collect_lines(geom):
    if geom.geom_type=="LineString":yield geom
    else:
     for sub in getattr(geom,"geoms",()):yield from collect_lines(sub)
   for k in ("westLips","islandLips"):
    if k not in patch:continue
    sides=[]
    for line in collect_lines(shapes[k].boundary.intersection(mask)):
     q=[(round(a*1000),round(b*1000)) for a,b in line.coords]
     for u,v in zip(q,q[1:]):
      if u!=v and (not (u[0]==v[0]==(x+1)*96000) and not (u[1]==v[1]==(z+1)*96000)):sides.append((u,v))
    patch[k]["sides"]=sorted(sides)
   if patch:cells[f"x{x}-z{z}"]=patch
 size={k:round(sum(cell.get(k,{}).get("areaM2",0) for cell in cells.values()),3) for k in shapes}
 assert all(size["pocket."+i]>22 for i in ("2073059","3873101","4708161")) and size["shopWalk"]>300 and size["parkWalk"]>175
 return {"schema":1,"stations":STATIONS,"lengthM":138.0,"areaM2":size,"cells":cells}

if __name__=="__main__":
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("--check",action="store_true")
 result=generate();out=json.dumps(result,separators=(",",":"))+"\n"
 if parser.parse_args().check:
  if OUT.read_text(encoding="utf8")!=out:raise SystemExit("Eight west frontage cache differs")
 else:OUT.write_text(out,encoding="utf8")
 print(result["areaM2"])
