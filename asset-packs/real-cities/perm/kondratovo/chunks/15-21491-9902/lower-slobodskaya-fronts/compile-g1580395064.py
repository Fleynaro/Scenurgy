"""Compile the untouched MapToGame outline of house 885 and its observed shallow roof."""
import argparse, json, math, runpy
from pathlib import Path
from shapely import constrained_delaunay_triangles
from shapely.geometry import Polygon, shape
from shapely.ops import transform

here = Path(__file__).resolve().parent
geom = runpy.run_path(str(here.parents[2] / "area/capture-area.py"))
ap = argparse.ArgumentParser(description=__doc__)
ap.add_argument("page", type=Path)
page = json.loads(ap.parse_args().page.read_text(encoding="utf-8-sig"))
assert page["tile"] == "15/21491/9902"
f = next(f for f in page["features"] if f["source"]["index"] == 885)
assert f["source"]["partId"] == f["source"]["id"] == "1580395064"
p = transform(geom["enu"], shape(f["geometry"]))
ring = list(p.exterior.coords)[:-1]
a, b = ring[4:6]  # Street-facing western wall: south corner to north corner.
d = math.dist(a, b)
tz = ((b[0]-a[0])/d, (b[1]-a[1])/d)
tx = (tz[1], -tz[0])

def local(q):
    u, v = q[0]-a[0], q[1]-a[1]
    return (u*tx[0]+v*tx[1], u*tz[0]+v*tz[1])

def world(q):
    return (a[0]+tx[0]*q[0]+tz[0]*q[1], a[1]+tx[1]*q[0]+tz[1]*q[1])

# A low two-fall roof rises from the south eave toward the north side.
# This is an exterior estimate; strict archive uses the unmodified 6 m cap.
crease = 4.35
def top(q):
    x,z = local(q)
    return 8.62 + 0.238*z + min(.145*x, .145*crease-.169*(x-crease))

def rounded(q):
    return [round(float(x), 6) for x in q]

def vtx(q, fn=top):
    return rounded((q[0], fn(q), q[1]))

def tris(poly, fn):
    return [[vtx(q, fn) for q in list(t.exterior.coords)[:3]]
            for v in geom["geoms"](poly, "Polygon")
            for t in geom["geoms"](constrained_delaunay_triangles(v), "Polygon") if t.area > 1e-8]

height = f["properties"]["height"]
assert height == 6 and p.is_valid
regions = [(-40,crease),(crease,40)]
roof = []
for low,high in regions:
    roi = Polygon([world(q) for q in [(low,-40),(high,-40),(high,40),(low,40)]])
    roof += tris(p.intersection(roi), top)
borders=[]
for a0,b0 in zip(ring, ring[1:]+ring[:1]):
    x,y=local(a0)[0],local(b0)[0]
    points=[a0]
    if (x-crease)*(y-crease)<-1e-12:
        t=(crease-x)/(y-x)
        points.append(tuple(v+(w-v)*t for v,w in zip(a0,b0)))
    points.append(b0)
    borders.append([vtx(q) for q in points])
assert abs(sum(Polygon([(x[0],x[2]) for x in t]).area for t in roof)-p.area)<.00025
out={
    "schema":"scenurgy.slobodskaya-house-885.v1","sourceTile":page["tile"],
    "index":885,"id":f["source"]["id"],"partId":f["source"]["partId"],
    "sourceHash":page["source"]["vectorSha256"],"height":height,"areaM2":round(p.area,6),
    "ring":[rounded(q) for q in ring],"rawRoof":tris(p,lambda q:height),
    "roof":roof,"borders":borders,
    "review":{"visibleFaceIndices":[3,4],"heightBasis":"Estimated low roof from public south and west rays; no rear facade evidence.",
        "observations":["1408456803_648973817_23_1759224846","1408456045_648970650_23_1759224838","1408457435_648976714_23_1759224852"]},
}
(here/"g1580395064.source.json").write_text(json.dumps(out,separators=(",",":"),allow_nan=False)+"\n",encoding="utf-8",newline="\n")
