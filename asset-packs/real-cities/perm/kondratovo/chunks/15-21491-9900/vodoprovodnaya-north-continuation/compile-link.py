"""Compile the next real north Vodoprovodnaya segment to its exact public T."""
import json, math, sys
from pathlib import Path
from shapely import constrained_delaunay_triangles, get_parts
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.ops import substring, transform, unary_union

here = Path(__file__).parent
inp = Path(sys.argv[1])
pages = {x:json.loads((inp/f"{x}-9900.json").read_text(encoding="utf-8-sig")) for x in (21490,21491)}

def ecef(lon,lat):
    lo,la=map(math.radians,(lon,lat))
    s,c=math.sin(la),math.cos(la)
    n=6378137/math.sqrt(1-.0066943799901413165*s*s)
    return n*c*math.cos(lo),n*c*math.sin(lo),n*(1-.0066943799901413165)*s

origin=ecef(56.103061,57.977484)
lo,la=map(math.radians,(56.103061,57.977484))
def metric(x,y):
    dx,dy,dz=[v-o for v,o in zip(ecef(x,y),origin)]
    return -math.sin(lo)*dx+math.cos(lo)*dy,-math.sin(la)*(math.cos(lo)*dx+math.sin(lo)*dy)+math.cos(la)*dz

def mm(p): return [round(float(c),3) for c in p]
def f(x,row,id,layer):
    q=next(q for q in pages[x]["features"] if q["source"]["index"]==row)
    assert q["source"]["layer"]==layer and str(q["source"]["id"])==id
    assert q["properties"]["class"]=="7" and q["properties"]["z_level"]==0
    return q
def g(x,row,id,layer="road"): return transform(metric,shape(f(x,row,id,layer)["geometry"]))

east=g(21491,83,"11853544")
west=next(s for s in g(21490,31,"11853544").geoms if s.distance(Point(east.coords[0]))<.05)
junction=g(21490,23,"16102506")
end=west.intersection(junction)
assert end.geom_type=="Point" and end.distance(Point(182.804,1699.859))<.001

old=json.loads((here.parent/"west-detstva-loop/loop.generated.json").read_text(encoding="utf-8"))
old_start=Point(old["connections"]["north"])
assert east.distance(old_start)<.005
new_east=substring(east,east.project(old_start),0)
seamA,seamB=Point(new_east.coords[-1]),Point(west.coords[-1])
gap=seamA.distance(seamB)
assert .039<gap<.041
new_west=substring(west,west.length,west.project(end))
assert g(21490,12,"899469","road_label").buffer(.003).covers(new_west)
metric_path=LineString([*new_east.coords,*new_west.coords])

# Native archived carve with the existing 6.7 m default. A one-sided cap cannot
# bridge a quantized source-tile gap, so only the matching caps get a seam fill;
# there is no new traced path, endpoint relocation or connection to class-8 drives.
width=6.7
ribbon=lambda p:p.buffer(width/2,cap_style="flat",join_style="mitre",mitre_limit=2)
a,b=ribbon(new_east),ribbon(new_west)
local=seamA.buffer(.3)
seam=a.intersection(local).union(b.intersection(local)).convex_hull
footprint=unary_union([a,b,seam])
assert footprint.geom_type=="Polygon" and footprint.buffer(.002).covers(metric_path)
neighbors=[]
for doc_name in ("west-detstva-loop/loop.generated.json","northwest-public-branches/network.generated.json",
                 "shosseynaya-public-network/network.generated.json"):
    doc=json.loads((here.parent/doc_name).read_text(encoding="utf-8"))
    for parts in doc["cells"].values():
        for k,rings in parts.items():
            if k in {"road","gravel","gravelShoulder","walk"}:
                for t in rings:
                    q=Polygon(t)
                    if footprint.distance(q)<.001: neighbors.append(q)
prior=unary_union(neighbors)
contact=footprint.intersection(prior)
assert 28<contact.area<29 and contact.distance(old_start)<.003
# Drop the sub-square-decimetre rounding sliver outside the existing clip.
new=unary_union([q for q in get_parts(footprint.difference(prior)) if q.area>.001])
assert new.geom_type=="Polygon" and new.intersection(prior).area<1e-7
assert new.union(prior).buffer(.003).covers(metric_path)
# Guard against overlaying the available building and hydro polygons of either page.
for page in pages.values():
    for q in page["features"]:
        if q["source"]["layer"] in {"building","hydro_a","water"} and q["geometry"]["type"] in {"Polygon","MultiPolygon"}:
            assert not new.intersects(transform(metric,shape(q["geometry"])))

def triangles(q):
    out=[]
    for p in get_parts(q):
        if p.geom_type!="Polygon":continue
        for t in get_parts(constrained_delaunay_triangles(p)):
            r=[mm(v) for v in list(t.exterior.coords)[:3]]
            if len(set(map(tuple,r)))==3:out.append(r)
    return out

cells,bounds={},{}
x,z,X,Z=new.bounds
for i in range(math.floor(x/96),math.floor(X/96)+1):
    for j in range(math.floor(z/96),math.floor(Z/96)+1):
        p=new.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
        if p.area<=.001:continue
        owner=f"x{i}-z{j}"
        cells[owner],bounds[owner]=triangles(p),mm(p.bounds)

pack={"source":{q["tile"]:q["source"]["vectorSha256"] for q in pages.values()},
      "paths":[{"tile":f"15/{x}/9900","row":row,"id":"11853544","axis":[mm(p) for p in r.coords],"lengthM":round(r.length,3)}
               for x,row,r in [(21491,83,new_east),(21490,31,new_west)]],
      "connection":{"priorAxis":mm(old_start.coords[0]),"westSeam":mm(seamB.coords[0]),"eastSeam":mm(seamA.coords[0]),
                    "gapM":round(gap,6),"oldSurfaceReusedM2":round(contact.area,3),
                    "northT":mm(end.coords[0]),"northConnectingId":"16102506","northConnectingRow":23},
      "label":{"tile":"15/21490/9900","row":12,"id":"899469","name":f(21490,12,"899469","road_label")["properties"]["name_no_street"]},
      "widthMNominal":width,"sourceLengthM":round(new_east.length+new_west.length,3),
      "netNewAreaM2":round(new.area,3),"bounds":bounds,"cells":cells}
(here/"link.generated.json").write_text(json.dumps(pack,separators=(",",":"))+"\n",encoding="utf8")
print("audit",pack["sourceLengthM"],pack["netNewAreaM2"],pack["connection"],list(cells),sum(map(len,cells.values())))
