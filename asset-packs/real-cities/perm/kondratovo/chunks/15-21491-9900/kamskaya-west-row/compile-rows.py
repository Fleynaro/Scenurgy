"""Rebuild two whole native shells with only publicly documented facade evidence."""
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
    # Rotate to a long eave, then share a ridge between the long faces and both hips.
    a,b,c,d=ring
    L,R=blend(a,d),blend(b,c)
    r,s=blend(L,R,ratio),blend(L,R,1-ratio)
    y=lambda p:[*mm(p),eave]
    k=lambda p:[*mm(p),peak]
    a,b,c,d=map(y,(a,b,c,d))
    r,s=map(k,(r,s))
    return [[a,b,s],[a,s,r],[c,d,r],[c,r,s],[b,c,s],[d,a,r]]

plans=[
 ("105885324",1431,"19",{1759222519,1759222523,1759222514},0,7.88,{"732145","732146"}),
 ("105857809",1451,"21",{1759222526,1759222530,1759222523},3,7.74,{"732165","732166","732167"}),
]
out={}
for id,row,label,refs,street,eave,entry_ids in plans:
    data=json.loads((base/f"kamskaya-stable-{id}.json").read_text(encoding="utf-8-sig"))
    g,views=data["g"],data["j"]["views"]
    assert g["id"]==id and not g["generalized"] and len(g["parts"])==1
    assert {q["number"] for q in g["addresses"]}=={label}
    part=g["parts"][0]
    assert len(part["fragments"])==1 and part["heightM"]==9
    f=part["fragments"][0]
    s=f["source"]
    assert s["index"]==row and s["tile"]=="15/21490/9902"
    accepted=[v for v in views if int(v["referenceId"].split("_")[-1]) in refs]
    assert {int(v["referenceId"].split("_")[-1]) for v in accepted}==refs
    assert {v["sourceWall"]["segment"] for v in accepted}=={street}
    raw=transform(metric,shape(f["geometry"]))
    p=orient(raw,sign=1)
    q=list(raw.exterior.coords)[:-1]
    wall=[(mm(a),mm(b)) for a,b in zip(p.exterior.coords,list(p.exterior.coords)[1:])]
    native=[tuple(sorted(tuple(mm(metric(*z))) for z in v)) for v in f["physicalWallEdgesWgs84"]]
    wall_map={str(native.index(tuple(sorted((tuple(a),tuple(b)))))):j for j,(a,b) in enumerate(wall)}
    assert len(wall_map)==len(q)==4 and math.dist(q[street],q[(street+1)%4])>math.dist(q[(street+1)%4],q[(street+2)%4])
    roof=hip(q[street:]+q[:street],eave,9,.18 if id=="105885324" else .13)
    patches=[Polygon([(x,z) for x,z,_ in t]) for t in roof]
    rz=unary_union(patches)
    assert abs(sum(t.area for t in patches)-rz.area)<.008 and rz.symmetric_difference(p).area<.07
    entrants=[]
    for e in g["entrances"]:
        at=transform(metric,shape(e["geometry"]))
        src=e["source"]
        i,L=min(((i,LineString(line)) for i,line in enumerate(wall)),key=lambda item:item[1].distance(at))
        d=L.distance(at)
        assert .02<d<.20 and i!=wall_map[str(street)]
        entrants.append({"sourceId":src["id"],"row":src["index"],"mapPoint":mm(at.coords[0]),
                         "onWall":mm(L.interpolate(L.project(at)).coords[0]),"wall":i,
                         "fraction":round(L.project(at,normalized=True),6),"wallDistanceM":round(d,3)})
    assert {e["sourceId"] for e in entrants}==entry_ids
    x,z,X,Z=p.bounds
    tops=[[9,*[c for v in list(t.exterior.coords)[:3] for c in mm(v)]] for t in get_parts(constrained_delaunay_triangles(p))]
    out[id]={"bounds":mm(p.bounds),"owner":f"x{math.floor((x+X)/192)}-z{math.floor((z+Z)/192)}",
             "walls":[[0,9,*a,*b] for a,b in wall],"tops":tops,"plans":[],
             "source":[[s["tile"],row,s["partId"],9]],"eave":eave,"roofTriangles":roof,
             "wallMap":wall_map,"streetWall":wall_map[str(street)],"address":label,
             "panoramas":[v["referenceId"] for v in accepted],"entrances":entrants}
(here/"rows.generated.json").write_text(json.dumps({"frame":"perm-kondratovo-enu-v1","groups":out},separators=(",",":"))+"\n",encoding="utf-8")
for k,v in out.items():print(k,v["address"],v["owner"],v["walls"],v["wallMap"],v["streetWall"],v["entrances"])