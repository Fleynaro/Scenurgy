"""Join the two archive fragments of pedestrian axis 18380984 at the native tile seam."""
import json, math, sys
from pathlib import Path
from shapely import constrained_delaunay_triangles, get_parts
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.ops import transform, unary_union

here=Path(__file__).parent
base=Path(sys.argv[1])
load=lambda p:json.loads(p.read_text(encoding="utf-8-sig"))
pages={y:load(base/f"21490-{y}.json") for y in (9901,9902)}

def ecef(lon,lat):
    lo,la=map(math.radians,(lon,lat));s,c=math.sin(la),math.cos(la)
    n=6378137/math.sqrt(1-.0066943799901413165*s*s)
    return n*c*math.cos(lo),n*c*math.sin(lo),n*(1-.0066943799901413165)*s

origin=ecef(56.103061,57.977484)
lo,la=map(math.radians,(56.103061,57.977484))
def metric(x,y):
    dx,dy,dz=[v-o for v,o in zip(ecef(x,y),origin)]
    return -math.sin(lo)*dx+math.cos(lo)*dy,-math.sin(la)*(math.cos(lo)*dx+math.sin(lo)*dy)+math.cos(la)*dz

def mm(p):return [round(float(c),3) for c in p]
def feature(page,row,id,layer,kind):
    f=next(f for f in pages[page]["features"] if f["source"]["index"]==row)
    assert f["source"]["layer"]==layer and f["source"]["id"]==id
    assert f["properties"]["class" if layer=="road" else "ft_type_name"]==kind
    if layer=="road":assert f["properties"]["z_level"]==0
    return transform(metric,shape(f["geometry"]))

def prior_from(folder,key=None):
    f=load(here.parent/folder)["cells"]
    for rec in f.values():
        for q in rec:
            if key is None:yield Polygon(q)
            elif q["kind"] in key:
                yield from [Polygon(t) for t in q["triangles"]]

old=unary_union(list(prior_from("west-kamskaya-sidewalk/sidewalk.generated.json",{"walk","lawn"})))
north=feature(9901,82,"18380984","road","10_pedestrian")
south=feature(9902,166,"18380984","road","10_pedestrian")
park=feature(9902,150,"9629903","road","10_park")
previous=load(here/"sidewalk.generated.json")
assert Point(north.coords[4]).distance(Point(previous["walk"]["axis"][-1]))<.001
assert Point(south.coords[-1]).equals(Point(park.coords[0]))
gap=Point(north.coords[-1]).distance(Point(south.coords[0]))
assert .039<gap<.041
chain=LineString([*north.coords[4:],*south.coords])
# 39mm is archive tile coordinate quantization, not a new unmapped route.
width=1.35
ribbon=chain.buffer(width/2,cap_style="flat",join_style="mitre",mitre_limit=2)
kirova=unary_union(list(prior_from("kamskaya-kirova-mouth/link.generated.json")))
# At the real street crossing the existing shared asphalt is the walkable surface.
# No raised pavement, marking, or change to the original road footprint.
existing=unary_union([old,kirova,
    *prior_from("west-kamskaya-continuation/link.generated.json"),
    *prior_from("kamskaya-south-gap/link.generated.json"),
    *prior_from("west-kamskaya-crossings/crossings.generated.json",{"walk"}),
    *prior_from("kamskaya-south-crossings/crossings.generated.json",{"walk","road"})])
walk=ribbon.difference(existing)
assert walk.is_valid and walk.intersection(existing).area<1e-8
assert walk.union(existing).buffer(.001).covers(chain)
intersection=ribbon.intersection(kirova)
assert 6 < intersection.area < 15 and len([p for p in get_parts(walk) if p.area>1])==2
known=load(here.parent/"kamskaya-west-row/rows.generated.json")["groups"]
houses=unary_union([Polygon([(t[1],t[2]),(t[3],t[4]),(t[5],t[6])]) for b in known.values() for t in b["tops"]])
assert walk.distance(houses)>1
turf=feature(9902,70,"4708160","vegetation","vegetation-residential")
# Only the public grass verge along the same observed station run.
# Cut the source ground at the documented southern sidewalk endpoint, not over
# the unverified continuation. This is a material plan, not a planting survey.
in_scope=turf.intersection(box(0,south.bounds[1],220,south.bounds[3]))
grass=in_scope.difference(unary_union([ribbon,existing,houses]))
assert grass.is_valid and grass.intersection(walk).area<1e-8 and turf.buffer(.002).covers(grass)

def compile_faces(g):
    out=[]
    for p in get_parts(g):
        if p.geom_type!="Polygon":continue
        for t in get_parts(constrained_delaunay_triangles(p)):
            r=[mm(v) for v in list(t.exterior.coords)[:3]]
            if Polygon(r).area>1e-7:out.append(r)
    return out

layers=[("18380984","walk",walk),("4708160","lawn",grass)]
all_bounds=walk.union(grass).bounds
x,z,X,Z=all_bounds
cells,bounds={},{}
for i in range(math.floor(x/96),math.floor(X/96)+1):
    for j in range(math.floor(z/96),math.floor(Z/96)+1):
        window=box(96*i,96*j,96*(i+1),96*(j+1))
        records=[]
        for id,kind,p in layers:
            tt=compile_faces(p.intersection(window))
            if tt:records.append({"id":id,"kind":kind,"triangles":tt})
        if records:
            key=f"x{i}-z{j}"
            points=[p for record in records for t in record["triangles"] for p in t]
            cells[key]=records
            bounds[key]=[min(p[0] for p in points),min(p[1] for p in points),max(p[0] for p in points),max(p[1] for p in points)]

out={"frame":"perm-kondratovo-enu-v1",
     "sources":[{"tile":f"15/21490/{y}","row":row,"id":"18380984","sha256":pages[y]["source"]["vectorSha256"]}
                for y,row in [(9901,82),(9902,166)]],
     "axis":[mm(p) for p in chain.coords],
     "lengthM":round(north.length-LineString(north.coords[:5]).length+south.length,3),
     "widthMNominal":width,"surfaceM2":round(walk.area,3),"tileCapGapM":round(gap,6),
     "road":{"sourceId":"11853992","sharedExistingAsphaltM2":round(intersection.area,3)},
     "ground":{"sourceId":"4708160","row":70,"drawnM2":round(grass.area,3)},
     "unmodeled":[{"id":"9629903","reason":"continuation beyond visible corridor"},{"id":"14223168","reason":"branch hidden behind shrubs"}],
     "observed":[1759222514,1759222519,1759222523,1759222526,1759222530,1759222534,1759222537],
     "bounds":bounds,"cells":cells}
(here/"house-front.generated.json").write_text(json.dumps(out,separators=(",",":"))+"\n",encoding="utf-8")
print({k:v for k,v in out.items() if k not in ("cells","sources")},sum(len(q["triangles"]) for qs in cells.values() for q in qs))