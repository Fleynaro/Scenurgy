"""Bake the 532 m of original river access not owned by either cap/corridor."""
import argparse
import json
from pathlib import Path
from math import floor, hypot
from shapely import unary_union, constrained_delaunay_triangles
from shapely.geometry import LineString, Polygon, box

HOME = Path(__file__).parent
NEAR = HOME.parent

def m(p):
    return [v/1000 for v in p]

def normal(a,b):
    e,n=b[0]-a[0],b[1]-a[1]
    d=hypot(e,n)
    return (-n/d,e/d)

def ribbon(points,w,start=None,end=None):
    """Match independently owned cross-sections at the first/last node."""
    inner=[]
    for i,pt in enumerate(points):
        prior=normal(points[i-1],pt) if i else (start or normal(pt,points[1]))
        follow=normal(pt,points[i+1]) if i+1<len(points) else (end or prior)
        if i==0: prior=follow=start or follow
        if i+1==len(points): prior=follow=end or prior
        summed=(prior[0]+follow[0],prior[1]+follow[1])
        factor=w/(summed[0]*follow[0]+summed[1]*follow[1])
        off=(summed[0]*factor,summed[1]*factor)
        inner.append(((pt[0]+off[0],pt[1]+off[1]),(pt[0]-off[0],pt[1]-off[1])))
    return Polygon([a for a,_ in inner]+[b for _,b in inner[::-1]])

def pieces(q):
    if q.is_empty:
        return
    if q.geom_type=="Polygon":
        if q.area > 1e-8:
            yield q
    elif hasattr(q,"geoms"):
        for sub in q.geoms:
            yield from pieces(sub)

def from_bake(obj):
    return unary_union([Polygon([m(p) for p in t]) for t in obj])

def bake(d):
    old=json.loads((NEAR/"river-west-public-track"/"track.source.json").read_text(encoding="utf-8"))
    a,b=old["tie"]["lines"]
    w=d["widthM"]/2
    assert a[-1]==d["loop"][0] and b[0]==d["loop"][-1] and b[-1]==d["tail"][0]
    assert d["endNormalsFrom"]==[a[1:],b[:2],b[1:]]
    side=[normal(*map(m,r)) for r in d["endNormalsFrom"]]
    loop=list(map(m,d["loop"]))
    tail=list(map(m,d["tail"]))
    road=unary_union([ribbon(loop,w,side[0],side[1]),ribbon(tail,w,side[2])])
    tips=unary_union([ribbon(list(map(m,r)),w) for r in old["tie"]["lines"]])
    assert road.intersection(tips).area<1e-7
    assert 12.59<road.intersection(tips).length<12.61
    water=json.loads((NEAR/"river-west-surface"/"surface.generated.json").read_text(encoding="utf-8"))
    footprint=from_bake(t for c in water["cells"].values() for t in c.get("water",[]))
    assert 6.09 < road.distance(footprint) < 6.12
    assert road.intersection(footprint).area==0
    cells,bounds={},{}
    x0,z0,x1,z1=road.bounds
    for x in range(floor(x0/96),floor(x1/96)+1):
        for z in range(floor(z0/96),floor(z1/96)+1):
            q=road.intersection(box(96*x,96*z,96*(x+1),96*(z+1)))
            tris=[]
            for g in pieces(q):
                for t in constrained_delaunay_triangles(g).geoms:
                    ring=[[round(a*1000),round(b*1000)] for a,b in t.exterior.coords[:3]]
                    p,r,s=ring
                    if (r[0]-p[0])*(s[1]-p[1]) != (r[1]-p[1])*(s[0]-p[0]):
                        tris.append(ring)
            if tris:
                id=f"x{x}-z{z}"
                cells[id]=tris
                E,N=zip(*(v for tri in tris for v in tri))
                bounds[id]=[u/1000 for u in [min(E),min(N),max(E),max(N)]]
    return dict(cells=cells,bounds=bounds,metrics=dict(loopM=LineString(loop).length,tailM=LineString(tail).length,
                planAreaM2=road.area,waterClearanceM=road.distance(footprint),capM=road.intersection(tips).length))

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args=parser.parse_args()
    src=json.loads((HOME/"track.source.json").read_text(encoding="utf-8"))
    data=(json.dumps(bake(src),separators=(",",":"),sort_keys=True)+"\n").encode("utf-8")
    out=HOME/"track.generated.json"
    if args.check:
        if data!=out.read_bytes():
            raise SystemExit("West bank loop bake drifted")
    else:
        out.write_bytes(data)

if __name__=="__main__":
    main()
