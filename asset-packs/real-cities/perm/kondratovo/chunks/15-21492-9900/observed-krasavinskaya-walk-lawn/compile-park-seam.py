"""Compile the two signed paths between already painted Krasavinskaya walks."""
import argparse, json, runpy
from pathlib import Path
from shapely import unary_union
from shapely.geometry import LineString, Point, box

P=Path(__file__).resolve().parent
OLD=P.parent.parent
read=lambda p: json.loads(p.read_text(encoding="utf-8-sig"))
bits=read(P/"park-seam.source.json")
tools=runpy.run_path(str(P/"compile.py"))
geometry=lambda rows,unit=1: tools["triangles"](rows,box(970,1254,988,1269),unit)
nw=read(OLD/"15-21491-9900/northwest-public-branches/network.generated.json")
outer=read(P.parent/"northeast-mulyanka-outer/source.json")
first,second=bits["archive"]
start,mid=first["enu"]
mid2,end=second["enu"]
assert mid==mid2
# Assert both actual endpoint receipts; the patch is not a straight guessed
# join between two survey paths that merely happen to look close.
west_axis=next(p for p in nw["paths"] if p["id"]==bits["existing"][0])["axes"]
assert min(LineString(p).distance(Point(start)) for p in west_axis)<.003
old=read(P/"generated.json")
assert Point(end).distance(Point(old["sourceCap"]))<.00001
west=geometry(t for c in nw["cells"].values() for t in c.get("walk",[]))
east=geometry((t for c in old["cells"].values() for t in c.get("south-walk",[])),1000)
already=unary_union([west,east,
 *(geometry(t for c in nw["cells"].values() for t in c.get(k,[])) for k in ("road",)),
 *(geometry(t for c in outer["cells"].values() for t in c.get(k,[])) for k in ("lane","parking","walk"))])
L=LineString([start,mid,end])
piece=tools["ribbon"](list(L.coords),bits["nominalWidthM"]).difference(already)
gaps=[piece.distance(west),piece.distance(east)]
assert max(gaps)<1e-8,gaps
assert piece.intersection(already).area<1e-8
assert L.difference(already.union(piece).buffer(.003)).length<.003
ts=tools["tris"](piece)
a,b,c,d=piece.bounds
assert 960<a<c<1056 and 1248<b<d<1344
doc={"cell":"x10-z13","bounds":[round(v,5) for v in (a,b,c,d)],"triangles":ts,"axisM":round(L.length,5),
 "addedM2":round(piece.area,5),"gapsM":[round(v,7) for v in gaps]}
out=json.dumps(doc,separators=(",",":"),sort_keys=True)+"\n"
dest=P/"park-seam.generated.json"
cli=argparse.ArgumentParser(description=__doc__);cli.add_argument("--check",action="store_true")
if cli.parse_args().check: assert dest.read_text(encoding="utf-8")==out
else: dest.write_text(out,encoding="utf-8")
print({k:v for k,v in doc.items() if k!="triangles"})
