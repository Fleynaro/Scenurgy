"""Derive the witnessed nested house roofs without altering any MapToGame polygon."""
import json, math
from pathlib import Path
from shapely import constrained_delaunay_triangles
from shapely.geometry import Polygon
from shapely.ops import unary_union

here=Path(__file__).resolve().parent
cell=json.loads((here.parents[2]/"stream-data/cells/x4-z1.json").read_text(encoding="utf-8"))
house=next(b for t in cell["tiles"] for b in t["buildings"] if b["id"]=="1580384364")
ids=["1580394884","6985987590","6985987730","6985987830","6985987900"]
parts={p["id"]:p for p in house["parts"]}
assert set(parts)==set(ids) and all(len(p["polys"])==1 for p in parts.values())
rings={k:[[(e/100,n/100) for e,n in r] for r in p["polys"][0]["rings"]] for k,p in parts.items()}
foot={k:Polygon(r[0],r[1:]) for k,r in rings.items()}
origin,b=rings[ids[0]][0][5:7]
l=math.dist(origin,b); u=((b[0]-origin[0])/l,(b[1]-origin[1])/l); v=(-u[1],u[0])
def local(q):return ((q[0]-origin[0])*u[0]+(q[1]-origin[1])*u[1],(q[0]-origin[0])*v[0]+(q[1]-origin[1])*v[1])
def world(q):return (origin[0]+q[0]*u[0]+q[1]*v[0],origin[1]+q[0]*u[1]+q[1]*v[1])
def bounds(k):return Polygon([local(q) for q in rings[k][0]]).bounds
x0,_,x1,_=bounds(ids[0]); ridge=(x0+x1)/2
def lower(q):
    x=local(q)[0]
    return 6.10+max(0,.44*min(x-x0,x1-x))
def upper(q):return lower(q)+1.37
outer,_,inner,_=bounds(ids[2])
def porch(q):return 3.25+.23*(local(q)[0]-outer)
lx,_,rx,_=bounds(ids[3]);short=(lx+rx)/2
def wing(q):
    x=local(q)[0]
    return 3.04+max(0,.38*min(x-lx,rx-x))
def plain(q):return 3
fn=dict(zip(ids,[lower,upper,porch,wing,plain]))
cuts=dict(zip(ids,[ridge,ridge,None,short,None]))
# The opaque main cap ends where the raised portion starts, while the
# documented low side and south parts keep only their visible roof patches.
over={ids[0]:[ids[1]],ids[1]:[],ids[2]:[ids[0],ids[1]],ids[3]:[ids[0]],ids[4]:[]}
def vertex(q,y):return [round(float(q[0]),6),round(float(y),6),round(float(q[1]),6)]
def triangulate(g,fn):
    pieces=[g] if g.geom_type=="Polygon" else g.geoms
    return [[vertex(q,fn(q)) for q in list(t.exterior.coords)[:3]]
            for p in pieces if p.geom_type=="Polygon" and not p.is_empty
            for t in constrained_delaunay_triangles(p).geoms if t.area>1e-8]
def split(g,k):
    cut=cuts[k]
    if cut is None:return [g]
    q=[]
    for lo,hi in [(-50,cut),(cut,50)]:
        q.append(g.intersection(Polygon([world(p) for p in [(lo,-50),(hi,-50),(hi,50),(lo,50)]])))
    return q
scenes=[]
for k in ids:
    poly=foot[k].difference(unary_union([foot[b] for b in over[k]]))
    roof=[t for g in split(poly,k) for t in triangulate(g,fn[k])]
    assert abs(sum(Polygon([(x[0],x[2]) for x in t]).area for t in roof)-poly.area)<.00025
    walls=[]
    for a,b in zip(rings[k][0],rings[k][0][1:]+rings[k][0][:1]):
        t0=local(a)[0];t1=local(b)[0]; q=[a]
        if cuts[k] is not None and (t0-cuts[k])*(t1-cuts[k])<0:
            s=(cuts[k]-t0)/(t1-t0);q.append((a[0]+s*(b[0]-a[0]),a[1]+s*(b[1]-a[1])))
        q.append(b)
        walls.append([vertex(p,fn[k](p)) for p in q])
    scenes.append({"id":k,"roof":roof,"areaM2":round(poly.area,6),"walls":walls,
      "soffit":triangulate(poly,lambda q:porch(q)-.15) if k==ids[2] else []})
out={"schema":"scenurgy.slobodskaya-house-30-31.v1","id":"1580384364","parts":scenes,
     "chimneys":[vertex(q,upper(q)) for q in [(450.72,187.31),(450.95,192.34)]]}
assert len(out["parts"])==5
(here/"1580384364.exterior.json").write_text(json.dumps(out,separators=(",",":"),allow_nan=False)+"\n",encoding="utf-8",newline="\n")
