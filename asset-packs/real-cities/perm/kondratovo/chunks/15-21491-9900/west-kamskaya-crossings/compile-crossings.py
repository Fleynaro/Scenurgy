"""Compile the two signed southern west-Kamskaya zebras onto existing asphalt."""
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

# Six ochre bands between seven light ones. Depth, bar width and poles are
# estimates from registered road photos; the archive determines the crossing axis.
settings=[
 (85,"740555",4.0,.48,.12,[[73.62,659.08],[61.99,658.44]],155,
  ["1408416346_648929672_23_1759222541","1408416036_648929010_23_1759222542","1408417677_648932469_23_1759222537"]),
 (86,"17414789",3.55,.40,.10,[[102.83,599.95],[89.48,596.81]],154,
  ["1408418995_648935265_23_1759222534","1408420361_648938185_23_1759222530"]),
]
crossings=[]
layers=[]
signs=[]
for row,id,depth,bar,inset,poses,yaw,refs in settings:
    q=exact_route(row,id,"crosswalk")
    a,b=q.coords
    x,z=(a[0]+b[0])/2,(a[1]+b[1])/2
    length=q.length
    nx,nz=(b[0]-a[0])/length,(b[1]-a[1])/length
    width=length-2*inset
    def vertex(u,v):return x+u*nx-v*nz,z+u*nz+v*nx
    total=0
    for i in range(13):
        bcentre=(width-bar)*(i/12-.5)
        U,V=bcentre-bar/2,bcentre+bar/2
        qpoly=Polygon([vertex(U,-depth/2),vertex(V,-depth/2),
                       vertex(V,depth/2),vertex(U,depth/2)]).intersection(road.buffer(-.048))
        assert not qpoly.is_empty and road.covers(qpoly)
        total+=qpoly.area
        layers.append((id+".band"+str(i),"yellow" if i%2 else "white",qpoly))
    crossings.append({"row":row,"id":id,"axis":[mm(a),mm(b)],"paintBands":13,
                      "estimatedBandWidthM":bar,"estimatedDepthM":depth,"paintAreaM2":round(total,3),"publicImages":refs})
    for i,at in enumerate(poses):
        assert road.distance(Point(at))>.65
        signs.append({"crossing":id,"at":at,"yaw":yaw,"estimatedHeightM":2.40,
                      "owner":f"x{math.floor(at[0]/96)}-z{math.floor(at[1]/96)}","side":"east" if i==0 else "west"})

# This is the short coherent mapped western pedestrian chain ending exactly at #85.
# Network arms such as #82, parking and kerb returns are deliberately not inferred.
walks=[(84,"5975473","10_pedestrian"),(50,"1389964","10_park"),(83,"1756448","10_pedestrian")]
trace=[(row,id,exact_route(row,id,kind)) for row,id,kind in walks]
assert trace[0][2].coords[-1]==trace[1][2].coords[0]
assert trace[1][2].coords[-1]==trace[2][2].coords[0]
assert trace[2][2].coords[-1]==exact_route(85,"740555","crosswalk").coords[0]
pavement=unary_union([q.buffer(.70,cap_style="flat",join_style="mitre") for _,_,q in trace]).difference(road)
assert pavement.area>5 and pavement.intersection(road).area<1e-8
assert pavement.distance(road)<.001
layers.append(("740555.approach","walk",pavement))
x,z,X,Z=unary_union([p for _,_,p in layers]).bounds
cells,bounds={},{}
for i in range(math.floor(x/96),math.floor(X/96)+1):
    for j in range(math.floor(z/96),math.floor(Z/96)+1):
        window=box(96*i,96*j,96*(i+1),96*(j+1))
        out=[]
        selected=[]
        for id,ink,p in layers:
            q=p.intersection(window)
            tt=tris(q)
            if tt:out.append({"id":id,"kind":ink,"triangles":tt});selected.append(q)
        if out:
            key=f"x{i}-z{j}"
            cells[key],bounds[key]=out,mm(unary_union(selected).bounds)
for sign in signs:
    key=sign["owner"];sign_box=Point(sign["at"]).buffer(.5).bounds
    q=bounds.get(key,sign_box)
    bounds[key]=mm((min(q[0],sign_box[0]),min(q[1],sign_box[1]),max(q[2],sign_box[2]),max(q[3],sign_box[3])))
info={"sourceTile":page["tile"],"sourceHash":page["source"]["vectorSha256"],"roadId":"13565979",
      "crossings":crossings,"approach":{"id":"740555.approach","paths":[{"row":row,"id":id,"axis":[mm(p) for p in q.coords]} for row,id,q in trace],
      "nominalWidthM":1.40,"areaM2":round(pavement.area,3)},"signs":signs,"bounds":bounds,"cells":cells}
(here/"crossings.generated.json").write_text(json.dumps(info,separators=(",",":"))+"\n",encoding="utf-8")
print("audit",crossings,info["approach"],list(cells),sum(len(t["triangles"]) for c in cells.values() for t in c))
