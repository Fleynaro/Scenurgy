"""Reproduce the optically estimated Centralnaya apron clipped against surveyed surfaces."""
import json
from pathlib import Path
from shapely import constrained_delaunay_triangles
from shapely.geometry import Polygon
from shapely.ops import unary_union
here=Path(__file__).resolve().parent
def mesh(t):return Polygon([(x/1000,z/1000) for x,z in t])
def many(xs):return [mesh(t) for a in xs for t in a]
block=json.loads((here/"source.json").read_text(encoding="utf-8-sig"))
loop=json.loads((here.parent/"central-garden-walk/layout.json").read_text(encoding="utf-8-sig"))
original=unary_union([*many(block["triangles"].values()),*many(v for g in loop["cells"].values() for v in g.values())])
# The visible asphalt edge on the two public views. Do not assign parking
# capacity or invent the boundary under the overhanging willow.
outline=Polygon([(485.80,-142.78),(502.88,-145.16),(507.13,-143.27),(508.12,-135.71),(506.15,-131.43),(502.81,-128.54),(493.22,-126.29),(487.99,-128.85)])
homes=[]
for id in ("2048243170","2048243420"):
 s=(here/f"g{id}.ts").read_text(encoding="utf-8-sig")
 data=json.loads(s.split("roughOwner(",1)[1].split(" as const",1)[0])
 homes.extend(Polygon([(x/100,z/100) for x,z in p["rings"][0]]) for part in data["parts"] for p in part["polys"])
apron=outline.difference(original.union(unary_union(homes)))
tris=[]
for q in (apron.geoms if hasattr(apron,"geoms") else [apron]):
 if q.area<.10:continue
 for t in constrained_delaunay_triangles(q).geoms:
  row=[[round(v*1000) for v in pt] for pt in list(t.exterior.coords)[:3]]
  if len({tuple(v) for v in row})==3:tris.append(row)
assert len(tris)>2 and apron.distance(original)<.001
assert all(480<x/1000<576 and -192<z/1000<-96 for y in tris for x,z in y)
data={"cell":"x5-z-2","frame":"perm-kondratovo-enu-v1","areaM2":round(apron.area,3),"triangles":tris}
(here/"garden-entry-apron.json").write_text(json.dumps(data,separators=(",",":"),allow_nan=False)+"\n",encoding="utf-8",newline="\n")
