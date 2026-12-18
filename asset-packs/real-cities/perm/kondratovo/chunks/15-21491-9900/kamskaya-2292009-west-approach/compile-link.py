"""First visible public reach of archived lane 2292009 and its street-facing house."""
import json, math, sys
from pathlib import Path
from shapely import constrained_delaunay_triangles, get_parts
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.geometry.polygon import orien
from shapely.ops import substring, transform, unary_union

here=Path(__file__).paren
page=json.loads((Path(sys.argv[1])/"21490-9902.json").read_text(encoding="utf-8-sig"))
main=json.loads((here.parent/"kamskaya-south-gap/link.generated.json").read_text(encoding="utf-8"))
by_row={f["source"]["index"]:f for f in page["features"]}

def ecef(lon,lat):
    lo,la=map(math.radians,(lon,lat));s,c=math.sin(la),math.cos(la)
    n=6378137/math.sqrt(1-.0066943799901413165*s*s)
    return n*c*math.cos(lo),n*c*math.sin(lo),n*(1-.0066943799901413165)*s

origin=ecef(56.103061,57.977484)
lo,la=map(math.radians,(56.103061,57.977484))
def metric(x,y):
    dx,dy,dz=[v-o for v,o in zip(ecef(x,y),origin)]
    return -math.sin(lo)*dx+math.cos(lo)*dy,-math.sin(la)*(math.cos(lo)*dx+math.sin(lo)*dy)+math.cos(la)*dz

def exact(row,id,kind):
    f=by_row[row]
    assert f["source"]["layer"]==kind and f["source"]["id"]==id
    return transform(metric,shape(f["geometry"]))

def mm(p):return [round(float(c),3) for c in p]
def polys(q):return [p for p in get_parts(q) if p.geom_type=="Polygon" and p.area>.000001]
def triangles(q):
    out=[]
    for p in polys(q):
        for t in get_parts(constrained_delaunay_triangles(p)):
            r=[mm(v) for v in list(t.exterior.coords)[:3]]
            if len(set(map(tuple,r)))==3 and Polygon(r).area>.000001:out.append(r)
    return ou

asphalt=unary_union([Polygon(t) for tris in main["cells"].values() for t in tris])
other=exact(165,"13565979","road")
source=exact(146,"2292009","road")
tip=other.intersection(source)
assert tip.geom_type=="Point" and tip.distance(Point(source.coords[-1]))<.10
first=Point(source.coords[-3])
line=substring(source,source.project(first),source.project(tip))
assert 29<line.length<35
full=line.buffer(2.1,cap_style="flat",join_style="mitre")
road=unary_union(polys(full.difference(asphalt)))
assert road.intersection(asphalt).area<1e-8 and road.distance(asphalt)<.001
assert road.union(asphalt).buffer(.003).covers(line)
for f in by_row.values():
    if f["source"]["layer"] not in {"building","hydro_a","water"}:continue
    q=transform(metric,shape(f["geometry"]))
    assert not q.intersects(road)

# These are the two adjacent mapped green contours. Limit the receipt to the
# photographed apron rather than asserting the state of the whole parcels.
frame=Point(185.1,339.7).buffer(19,quad_segs=7)
green={}
for row,id in [(67,"3873099"),(69,"4708158")]:
    p=exact(row,id,"vegetation")
    q=unary_union(polys(p.intersection(frame).difference(unary_union([asphalt,road]))))
    assert q.area>50 and q.intersection(road).area<.001
    green[id]={"row":row,"geometry":q}

# One complete measured adjacent owner; the photographed hip and two facades
# are built separately, never used to change the imported extent or cap.
p=orient(exact(1419,"105866823","building"),sign=1)
assert len(p.exterior.coords)==5 and not p.interiors
x,z,X,Z=p.bounds
s=by_row[1419]["source"]
h=by_row[1419]["properties"]["height"]
assert h==12 and p.distance(road)>2.7
groups={"105866823":{"bounds":mm(p.bounds),"owner":f"x{math.floor((x+X)/192)}-z{math.floor((z+Z)/192)}",
                     "walls":[[0,h,*mm(a),*mm(b)] for a,b in zip(p.exterior.coords,list(p.exterior.coords)[1:])],
                     "tops":[[h,*sum(t,[])] for t in triangles(p)],"plans":[],
                     "source":[[s["tile"],s["index"],s["partId"],h]]}}

# Signed source keeps routing and chainage. The short photographic foreground
# ends before the first obscured bend; no new parking poses or fenced access.
layers=[("2292009","entry",road)]+[(id,"green",v["geometry"]) for id,v in green.items()]
bounds={}
cells={}
for id,kind,p in layers:
    x,z,X,Z=p.bounds
    for i in range(math.floor(x/96),math.floor(X/96)+1):
        for j in range(math.floor(z/96),math.floor(Z/96)+1):
            q=p.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
            t=triangles(q)
            if not t:continue
            key=f"x{i}-z{j}"
            cells.setdefault(key,[]).append({"id":id,"kind":kind,"triangles":t})
            x0,z0,x1,z1=q.bounds
            p0,p1,p2,p3=bounds.get(key,(x0,z0,x1,z1))
            bounds[key]=mm((min(x0,p0),min(z0,p1),max(x1,p2),max(z1,p3)))

out={"sourceTile":page["tile"],"sourceHash":page["source"]["vectorSha256"],
      "paths":[{"row":146,"id":"2292009","mainRoad":"13565979","axis":[mm(p) for p in line.coords],
       "lengthM":round(line.length,3),"sourceLengthM":round(source.length,3),"junction":mm(tip.coords[0]),"widthM":4.2,
       "maskRemovedM2":round(full.intersection(asphalt).area,3),"pavementM2":round(road.area,3),
       "witnesses":[1759222495,1759222499,1691908153]}],
      "green":[{"id":id,"row":v["row"],"areaM2":round(v["geometry"].area,3)} for id,v in green.items()],
      "bounds":bounds,"cells":cells,"groups":groups}
(here/"link.generated.json").write_text(json.dumps(out,separators=(",",":"))+"\n",encoding="utf-8")
print("audit",out["paths"],out["green"],bounds,list(groups))
