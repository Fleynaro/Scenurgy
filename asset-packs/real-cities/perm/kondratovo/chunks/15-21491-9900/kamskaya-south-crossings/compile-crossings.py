"""Derive two photographed zebras and only the clipped west-approach gap."""
import json, math, sys
from pathlib import Path
from shapely import constrained_delaunay_triangles, get_parts
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.ops import substring, transform, unary_union

here=Path(__file__).parent
page=json.loads((Path(sys.argv[1])/"21490-9902.json").read_text(encoding="utf-8-sig"))
main=json.loads((here.parent/"kamskaya-south-gap/link.generated.json").read_text(encoding="utf-8"))
archive=json.loads((here.parents[1]/"15-21490-9902/archive-inventory.json").read_text(encoding="utf-8"))
old_side=next(q for q in archive["streets"] if q["id"]=="3495268" and q["kind"]=="road")
main_asphalt=unary_union([Polygon(t) for tris in main["cells"].values() for t in tris])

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
    assert f["properties"]["class"]==kind and not f["properties"]["z_level"]
    return transform(metric,shape(f["geometry"]))

def mm(p):return [round(float(c),3) for c in p]
def polys(q):return [v for v in get_parts(q) if v.geom_type=="Polygon" and v.area>.000001]
def triangles(q):
    result=[]
    for p in polys(q):
        for t in get_parts(constrained_delaunay_triangles(p)):
            r=[mm(v) for v in list(t.exterior.coords)[:3]]
            if len(set(map(tuple,r)))==3 and Polygon(r).area>.000001:result.append(r)
    return result

def ribbon(line,w):
    """Match archive/draw.ts (flat cap segment quads plus outer bevel)."""
    shapes=[];prev=None
    for a,b in zip(line.coords,list(line.coords)[1:]):
        dx,dz=b[0]-a[0],b[1]-a[1]
        l=math.hypot(dx,dz)
        if l<.035:continue
        n=(-dz/l*w/2,dx/l*w/2)
        def band(p,sign,r=n): return p[0]+sign*r[0],p[1]+sign*r[1]
        shapes.append(Polygon([band(a,1),band(b,1),band(b,-1),band(a,-1)]))
        if prev is not None:
            sign=-1 if prev[0]*n[1]-prev[1]*n[0]>0 else 1
            q=Polygon([band(a,sign,prev),a,band(a,sign)])
            if q.area>.000001:shapes.append(q)
        prev=n
    return unary_union(shapes)

# These ends are on the current Models archive extent (not a literal dead end).
# Restore only the source line's excursion across that edge and its worn cap.
width=6.5
east,west=[LineString([(x/100,z/100) for x,z in l]) for l in old_side["lines"]]
source=exact_route(132,"3495268","7")
a,b=Point(east.coords[-1]),Point(west.coords[0])
assert a.distance(b)>11 and a.distance(source)<.010 and b.distance(source)<.010
A,B=map(source.project,(a,b))
omitted=substring(source,A,B)
candidate=ribbon(substring(source,A-.65,B+.65),width)
old_pavement=unary_union([ribbon(east,width),ribbon(west,width)])
patch=unary_union(polys(candidate.difference(old_pavement)))
assert 72<patch.area<77 and patch.intersection(old_pavement).area<1e-8
patch_support=unary_union([old_pavement,patch])
assert patch_support.buffer(.002).covers(omitted)
assert patch.distance(a)<.003 and patch.distance(b)<.003
walk_ids={"10464404","14616827"}
old_walk=unary_union([ribbon(LineString([(x/100,z/100) for x,z in l]),1.6)
                     for f in archive["streets"] if f["kind"]=="walk" and f["id"] in walk_ids
                     for l in f["lines"]])
assert not old_walk.is_empty

crossings=[]
layers=[("3495268.weld","weld",patch)]
signs=[]
settings=[
 (269,"740563","13565979",main_asphalt,13,3.8,.42,[[146.28,463.621],[160.117,458.776]],156,
  ["1408425032_648949808_23_1759222514","1408426207_648952919_23_1759222508","1408423946_648946922_23_1759222519"]),
 (255,"740830","3495268",patch_support,7,3.15,.42,[[195.993,250.506],[193.272,240.379]],98,
  ["1408427788_648972076_23_1759223451","1408430955_648972346_23_1759223445","1408430884_648972907_23_1691908606"]),
]
for row,id,roadId,support,count,depth,bar,poses,yaw,refs in settings:
    q=exact_route(row,id,"crosswalk")
    a,b=q.coords
    x,z=(a[0]+b[0])/2,(a[1]+b[1])/2
    length=q.length
    nx,nz=(b[0]-a[0])/length,(b[1]-a[1])/length
    # Ground fit the transverse row inside the real asphalt. Markings on the
    # distinct speed tables in the photos are not additional zebra stripes.
    if id=="740830":
        target=q.intersection(source)
        assert target.geom_type=="Point"
        x,z=target.coords[0]
    span=6.62 if count==13 else 5.30
    def vertex(u,v):return x+u*nx-v*nz,z+u*nz+v*nx
    total=0;sidewalk_cut=0
    for j in range(count):
        c=(span-bar)*(j/(count-1)-.5)
        U,V=c-bar/2,c+bar/2
        pg=Polygon([vertex(U,-depth/2),vertex(V,-depth/2),vertex(V,depth/2),vertex(U,depth/2)]).intersection(support.buffer(-.048))
        if id=="740830":
            paved_only=pg.difference(old_walk.buffer(.02))
            sidewalk_cut+=pg.area-paved_only.area
            pg=unary_union(polys(paved_only))
        assert not pg.is_empty and support.covers(pg)
        if id=="740830":assert pg.geom_type=="Polygon" and pg.intersection(old_walk).area<1e-8
        total+=pg.area
        layers.append((id+".stripe"+str(j),"yellow" if count==13 and j%2 else "white",pg))
    crossings.append({"row":row,"id":id,"roadId":roadId,"sourceAxis":[mm(a),mm(b)],"paintCenter":mm((x,z)),
                      "paintBands":count,"estimatedPaintSpanM":span,"estimatedBandWidthM":bar,"estimatedDepthM":depth,"paintAreaM2":round(total,3),"excludedSidewalkM2":round(sidewalk_cut,3),"publicImages":refs})
    for i,at in enumerate(poses):
        assert support.distance(Point(at))>.11
        signs.append({"crossing":id,"at":at,"yaw":yaw,"estimatedHeightM":2.37,
                      "owner":f"x{math.floor(at[0]/96)}-z{math.floor(at[1]/96)}","side":i})

bounds={}
cells={}
for id,ink,p in layers:
    x,z,X,Z=p.bounds
    for i in range(math.floor(x/96),math.floor(X/96)+1):
        for j in range(math.floor(z/96),math.floor(Z/96)+1):
            q=p.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
            if q.area<.000001:continue
            ts=triangles(q)
            if not ts:continue
            key=f"x{i}-z{j}"
            cells.setdefault(key,[]).append({"id":id,"kind":ink,"triangles":ts})
            x0,z0,x1,z1=q.bounds
            p0,p1,p2,p3=bounds.get(key,(x0,z0,x1,z1))
            bounds[key]=mm((min(x0,p0),min(z0,p1),max(x1,p2),max(z1,p3)))
for sign in signs:
    key=sign["owner"]
    x,z=sign["at"];X,Z=x+.5,z+.5;x-=.5;z-=.5
    p0,p1,p2,p3=bounds.get(key,(x,z,X,Z))
    bounds[key]=mm((min(x,p0),min(z,p1),max(X,p2),max(Z,p3)))

e=Point(east.coords[-1]);w=Point(west.coords[0]);
out={"sourceTile":page["tile"],"sourceHash":page["source"]["vectorSha256"],"crossings":crossings,
     "weld":{"roadId":"3495268","row":132,"oldEnds":[mm(e.coords[0]),mm(w.coords[0])],"source":[mm(v) for v in omitted.coords],
             "axisLengthM":round(omitted.length,3),"widthM":width,"addedM2":round(patch.area,3),
             "oldOverlapM2":round(patch.intersection(old_pavement).area,6)},
     "signs":signs,"bounds":bounds,"cells":cells}
(here/"crossings.generated.json").write_text(json.dumps(out,separators=(",",":"))+"\n",encoding="utf-8")
print("audit",out["weld"],[(p["id"],p["paintAreaM2"]) for p in crossings],list(cells))
