"""Compile two complete, positively identified residential shells from MapToGame's read-only API."""
import json, math, sys
from pathlib import Path
from shapely import constrained_delaunay_triangles, get_parts
from shapely.geometry import LineString, Polygon, shape
from shapely.geometry.polygon import orient
from shapely.ops import transform, unary_union

here=Path(__file__).parent
base=Path(sys.argv[1])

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
def blend(a,b,t=.5):return tuple(x+(y-x)*t for x,y in zip(a,b))
def hip(ring,eave,peak,ratio):
    # For the four-sided roof, hip ends and the sides share the same ridge.
    a,b,c,d=ring
    L,R=blend(a,d),blend(b,c)
    r,s=blend(L,R,ratio),blend(L,R,1-ratio)
    y=lambda p:[*mm(p),eave]
    k=lambda p:[*mm(p),peak]
    a,b,c,d=map(y,(a,b,c,d))
    r,s=map(k,(r,s))
    return [[a,b,s],[a,s,r],[c,d,r],[c,r,s],[b,c,s],[d,a,r]]

def centroid_hip(ring,eave,peak):
    p=Polygon(ring).centroid
    k=[*mm(p.coords[0]),peak]
    v=[[ *mm(q),eave] for q in ring]
    return [[a,b,k] for a,b in zip(v,v[1:]+v[:1])]

plans=[
 ("105881015",1428,"10А",{1759222514,1759222519},[2],4.64),
 ("105877334",1435,"12",{1759222523,1789967525,1759222519},[6,0,4],4.70),
]
out={}
for id,row,label,refs,seen,eave in plans:
    data=json.loads((base/f"kamskaya-stable-{id}.json").read_text(encoding="utf-8-sig"))
    g,views=data["g"],data["j"]["views"]
    assert g["id"]==id and not g["generalized"] and len(g["parts"])==1
    assert {q["number"] for q in g["addresses"]}=={label}
    part=g["parts"][0]
    assert len(part["fragments"])==1 and part["heightM"]==6
    f=part["fragments"][0]
    s=f["source"]
    assert s["index"]==row and s["tile"]=="15/21490/9902"
    accepted=[v for v in views if int(v["referenceId"].split("_")[-1]) in refs]
    assert {int(v["referenceId"].split("_")[-1]) for v in accepted}==refs
    assert {v["sourceWall"]["segment"] for v in accepted}==set(seen)
    raw=transform(metric,shape(f["geometry"]))
    p=orient(raw,sign=1)
    q=list(raw.exterior.coords)[:-1]
    wall=[(mm(a),mm(b)) for a,b in zip(p.exterior.coords,list(p.exterior.coords)[1:])]
    native=[tuple(sorted(tuple(mm(metric(*z))) for z in v)) for v in f["physicalWallEdgesWgs84"]]
    wall_map={str(native.index(tuple(sorted((tuple(a),tuple(b)))))):j for j,(a,b) in enumerate(wall)}
    assert len(wall_map)==len(q)
    canopy=hip([q[0],q[1],q[2],q[3]],eave,6,.45) if id=="105881015" else hip([q[0],q[1],q[6],q[7]],eave,6,.19)+centroid_hip(q[1:7],eave,6)
    patches=[Polygon([(x,z) for x,z,_ in t]) for t in canopy]
    rz=unary_union(patches)
    assert abs(sum(t.area for t in patches)-rz.area)<.008 and rz.symmetric_difference(p).area<.055
    entrants=[]
    for e in g["entrances"]:
        at=transform(metric,shape(e["geometry"]))
        src=e["source"]
        assert id=="105881015" and src["id"]=="2224255"
        i=wall_map["2"]
        a,b=wall[i]
        L=LineString([a,b])
        d=L.distance(at)
        assert .05<d<.16
        entrants.append({"sourceId":src["id"],"row":src["index"],"mapPoint":mm(at.coords[0]),
                         "onWall":mm(L.interpolate(L.project(at)).coords[0]),"wall":i,
                         "fraction":round(L.project(at,normalized=True),6),"wallDistanceM":round(d,3)})
    assert len(entrants)==(1 if id=="105881015" else 0)
    x,z,X,Z=p.bounds
    tops=[[6,*[c for v in list(t.exterior.coords)[:3] for c in mm(v)]] for t in get_parts(constrained_delaunay_triangles(p))]
    out[id]={"bounds":mm(p.bounds),"owner":f"x{math.floor((x+X)/192)}-z{math.floor((z+Z)/192)}",
             "walls":[[0,6,*a,*b] for a,b in wall],"tops":tops,"plans":[],
             "source":[[s["tile"],row,s["partId"],6]],"eave":eave,
             "roofTriangles":canopy,"wallMap":wall_map,"verifiedWalls":[wall_map[str(n)] for n in seen],
             "address":label,"panoramas":[v["referenceId"] for v in accepted],
             "entrances":entrants}
(here/"pair.generated.json").write_text(json.dumps({"frame":"perm-kondratovo-enu-v1","groups":out},ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
for k,v in out.items():print(k,v["address"],v["owner"],v["wallMap"],len(v["roofTriangles"]),v["entrances"])
