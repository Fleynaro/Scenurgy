"""Compile one signed courtyard cross-link without fabricating a splice."""
import argparse, json, runpy
from pathlib import Path
from shapely import unary_union
from shapely.geometry import LineString, Point, Polygon, box

P=Path(__file__).resolve().parent
W=P.parent.parent/"15-21491-9900"
O=P.parent/"northeast-mulyanka-outer"
read=lambda p: json.loads(p.read_text(encoding="utf-8-sig"))
bits=read(P/"source.json")
tools=runpy.run_path(str(P.parent/"observed-krasavinskaya-walk-lawn/compile.py"))
nw=read(W/"northwest-public-branches/network.generated.json")
west=read(W/"stroiteley-outer-frontage/ground.generated.json")
south=read(W/"stroiteley-shared-court/ground.generated.json")
housing=read(W/"northwest-source-housing/housing.generated.json")
outer=read(O/"source.json")
first,second=bits["archive"]
start,mid=first["enu"]
mid2,end=second["enu"]
assert mid==mid2
area=box(989,1388,1000,1404)
G=lambda rows: tools["triangles"](rows,area)
one=G(west["walk"])
two=G(south["cells"]["x10-z14"]["footways"]["10509435"])
assert Point(start).distance(one)<.001 and Point(end).distance(two)<.001
already=unary_union([one,two,
 *(G(t for c in nw["cells"].values() for t in c.get(k,[])) for k in ("road","walk")),
 *(G(t for c in outer["cells"].values() for t in c.get(k,[])) for k in ("lane","parking","walk"))])
L=LineString([start,mid,end])
piece=tools["ribbon"](list(L.coords),bits["nominalWidthM"]).difference(already)
joins=[piece.distance(one),piece.distance(two)]
assert max(joins)<.00001 and piece.intersection(already).area<1e-8
assert L.difference(already.union(piece).buffer(.003)).length<.003
# The closest archived high-rise part is represented by its signed roof tris.
occupied=G([[(r[i],r[i+1]) for i in [1,3,5]] for r in housing["groups"]["3549781745"]["tops"]])
assert piece.intersection(occupied).area==0
a,b,c,d=piece.bounds
assert 960<a<c<1056 and 1344<b<d<1440
doc={"cell":"x10-z14","bounds":[round(v,5) for v in (a,b,c,d)],"triangles":tools["tris"](piece),
 "axisM":round(L.length,5),"addedM2":round(piece.area,5),"joinsM":[round(v,7) for v in joins]}
out=json.dumps(doc,separators=(",",":"),sort_keys=True)+"\n"
dest=P/"generated.json"
cli=argparse.ArgumentParser(description=__doc__);cli.add_argument("--check",action="store_true")
if cli.parse_args().check: assert dest.read_text(encoding="utf-8")==out
else: dest.write_text(out,encoding="utf-8")
print({k:v for k,v in doc.items() if k!="triangles"})
