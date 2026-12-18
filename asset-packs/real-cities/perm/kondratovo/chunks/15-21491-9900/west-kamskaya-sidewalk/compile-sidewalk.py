"""Compile the signed west Kamskaya sidewalk and observed roadside turf."""
import json, math, sys
from pathlib import Path
from shapely import constrained_delaunay_triangles, get_parts
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.ops import transform, unary_union

here=Path(__file__).parent
page=json.loads((Path(sys.argv[1])/"21490-9901.json").read_text(encoding="utf-8-sig"))
main=json.loads((here.parent/"west-kamskaya-continuation/link.generated.json").read_text(encoding="utf-8"))
road=unary_union([Polygon(t) for ts in main["cells"].values() for t in ts])

def ecef(lon,lat):
    lo,la=map(math.radians,(lon,lat));s,c=math.sin(la),math.cos(la)
    n=6378137/math.sqrt(1-.0066943799901413165*s*s)
    return n*c*math.cos(lo),n*c*math.sin(lo),n*(1-.0066943799901413165)*s

origin=ecef(56.103061,57.977484)
lo,la=map(math.radians,(56.103061,57.977484))
def metric(x,y):
    dx,dy,dz=[v-o for v,o in zip(ecef(x,y),origin)]
    return -math.sin(lo)*dx+math.cos(lo)*dy,-math.sin(la)*(math.cos(lo)*dx+math.sin(lo)*dy)+math.cos(la)*dz

def exact_route(row,id,kind):
    f=next(f for f in page["features"] if f["source"]["index"]==row)
    assert f["source"]["layer"]=="road" and f["source"]["id"]==id
    assert f["properties"]["class"]==kind and f["properties"]["z_level"]==0
    return transform(metric,shape(f["geometry"]))

def mm(p):return [round(float(c),3) for c in p]
def tris(q):
    result=[]
    for p in get_parts(q):
        if p.geom_type!="Polygon":continue
        for t in get_parts(constrained_delaunay_triangles(p)):
            r=[mm(v) for v in list(t.exterior.coords)[:3]]
            if len(set(map(tuple,r)))==3:result.append(r)
    return result

cross=json.loads((here.parent/"west-kamskaya-crossings/crossings.generated.json").read_text(encoding="utf-8"))
approach=unary_union([Polygon(t) for fs in cross["cells"].values() for q in fs if q["kind"]=="walk" for t in q["triangles"]])
p=exact_route(82,"18380984","10_pedestrian")
south_island=Point(p.coords[4])
axis=LineString(p.coords[:5])
# Coordinates behind the plaza/part of the next intersection are not proof
# of a continuous raised walking surface beyond this observed vertex.
assert south_island.distance(Point(69.198,618.864))<.001
other=exact_route(84,"5975473","10_pedestrian")
join=axis.distance(other)
assert .038<join<.040
width=1.35 # approximate width seen in the panorama, not a lane survey
full=axis.buffer(width/2,cap_style="flat",join_style="mitre")
assert full.distance(road)>1.5 and full.intersection(approach).area>.1, (full.distance(road),full.intersection(approach).area)
walk=full.difference(approach)
assert walk.intersection(road).area<1e-8 and walk.intersection(approach).area<1e-8
assert walk.union(approach).buffer(.001).covers(axis)
layers=[("18380984","walk",walk)]
grass=[]
for row,id in [(2,"2261436"),(3,"1099670")]:
    f=next(f for f in page["features"] if f["source"]["index"]==row)
    assert f["source"]["layer"]=="vegetation" and f["source"]["id"]==id
    assert f["properties"]["ft_type_name"]=="vegetation-lawn"
    source=transform(metric,shape(f["geometry"])).buffer(0)
    visible=source.difference(unary_union([full,road,approach]))
    assert visible.area>1 and source.buffer(.001).covers(visible)
    layers.append((id,"lawn",visible))
    grass.append({"id":id,"row":row,"sourceM2":round(source.area,3),"drawnM2":round(visible.area,3)})
x,z,X,Z=unary_union([p for _,_,p in layers]).bounds
cells,bounds={},{}

for i in range(math.floor(x/96),math.floor(X/96)+1):
    for j in range(math.floor(z/96),math.floor(Z/96)+1):
        window=box(96*i,96*j,96*(i+1),96*(j+1))
        out=[]
        for id,kind,p in layers:
            q=p.intersection(window)
            tt=tris(q)
            if tt:out.append({"id":id,"kind":kind,"triangles":tt})
        if out:
            key=f"x{i}-z{j}"
            points=[p for record in out for t in record["triangles"] for p in t]
            cells[key]=out
            bounds[key]=[min(p[0] for p in points),min(p[1] for p in points),max(p[0] for p in points),max(p[1] for p in points)]
out={"source":{"tile":"15/21490/9901","sha256":page["source"]["vectorSha256"]},
 "walk":{"id":"18380984","row":82,"axis":[mm(p) for p in axis.coords],"lengthM":round(axis.length,3),"widthMNominal":width,"areaM2":round(walk.area,3)},
 "joinTo85":{"id":"5975473","axisGapM":round(join,6),"sameSurfaceOverlapRemovedM2":round(full.intersection(approach).area,3)},
 "grass":grass,"observed":[1759222549,1759222545,1759222541,1759222537],"bounds":bounds,"cells":cells}
(here/"sidewalk.generated.json").write_text(json.dumps(out,separators=(",",":"))+"\n",encoding="utf-8")
print("audit",out["walk"],out["joinTo85"],grass,bounds,sum(len(q["triangles"]) for fs in cells.values() for q in fs))
