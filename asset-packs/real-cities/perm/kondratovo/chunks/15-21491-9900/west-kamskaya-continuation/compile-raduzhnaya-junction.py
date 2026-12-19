"""Clip the source Raduzhnaya junction and its two local connections to the real map.

python compile-raduzhnaya-junction.py <folder containing MapToGame HTTP page 21490-9901.json>
The projected axes and source page digest are published; the source page is not.
Requires Shapely >= 2.1.
"""
import json
import math
import sys
from collections import defaultdict
from pathlib import Path

from shapely import constrained_delaunay_triangles, get_parts, make_valid
from shapely.geometry import Point, Polygon, box, shape
from shapely.ops import substring, transform, unary_union
from shapely.geometry.polygon import orient

here = Path(__file__).parent
chunk = here.parent
read = lambda p: json.loads(p.read_text(encoding="utf-8-sig"))
page = read(Path(sys.argv[1]) / "21490-9901.json")
assert page["tile"] == "15/21490/9901"
features = {f["source"]["index"]: f for f in page["features"]}

def ecef(lon, lat):
    lo, la = map(math.radians, (lon, lat))
    sin, cos = math.sin(la), math.cos(la)
    n = 6378137 / math.sqrt(1 - .0066943799901413165 * sin * sin)
    return n*cos*math.cos(lo), n*cos*math.sin(lo), n*(1-.0066943799901413165)*sin

origin = ecef(56.103061, 57.977484)
lo, la = map(math.radians, (56.103061, 57.977484))

def metric(x, y):
    dx, dy, dz = [v-o for v, o in zip(ecef(x, y), origin)]
    return -math.sin(lo)*dx+math.cos(lo)*dy, -math.sin(la)*(math.cos(lo)*dx+math.sin(lo)*dy)+math.cos(la)*dz

def mm(p):
    return [round(float(v), 3) for v in p]

def valid(g):
    return g if g.is_valid else make_valid(g)

def axis(index, road_id, cls):
    f = features[index]
    assert f["source"]["layer"] == "road" and f["source"]["id"] == road_id
    assert f["properties"]["class"] == cls and f["properties"]["z_level"] == 0
    return transform(metric, shape(f["geometry"]))

rows = [(76,"12000256",6.5),(74,"3642972",5.5),(78,"3642970",5.5)]
roads = [axis(row,id,"7") for row,id,_ in rows]
kama = axis(79,"13565979","6")
rad,side,lower = roads
mouth = Point(rad.coords[-1])
join = kama.interpolate(kama.project(mouth))
assert .001 < mouth.distance(join) < .003
secondary = [rad.intersection(side),rad.intersection(lower)]
assert all(q.geom_type=="Point" for q in secondary)

# Independently signed road ribbons. Local class-7 widths use the editor's
# preview convention, not a lane survey. The merest 2 mm source end drift
# occurs deep inside the existing 8.5 m main-road ribbon, so no kink is added.
want = unary_union([l.buffer(width/2,cap_style="flat",join_style="mitre",mitre_limit=2)
                  for l,(_,_,width) in zip(roads,rows)])
prev = read(here/"link.generated.json")
occupied = [Polygon(t) for ts in prev["cells"].values() for t in ts]
for name in ("garazhnaya-kamskaya-link","west-kamskaya-eastern-public-mouth","west-kamskaya-vetvistaya-loop",
             "vodoprovodnaya-north-continuation","izumrudnaya-source-lane","vesenniy-source-lane",
             "polevaya-southwest-loop","zelyonaya-source-continuation","zemlyanichnaya-source-link"):
    d = read(chunk/name/("link.generated.json"))
    for data in d["cells"].values():
        ts = data if isinstance(data,list) else [t for k,v in data.items() if k in {"road","walk","gravel","gravelShoulder"} for t in v]
        occupied.extend(Polygon(t) for t in ts)
for name in ("northwest-public-branches","shosseynaya-public-network"):
    d=read(chunk/name/"network.generated.json")
    occupied.extend(Polygon(t) for data in d["cells"].values() for k,v in data.items()
                    if k in {"road","walk","gravel","gravelShoulder"} for t in v)
for f in page["features"]:
    if f["source"]["layer"] not in {"building","hydro_a","water"} or f["geometry"]["type"] not in {"Polygon","MultiPolygon"}:
        continue
    g=valid(transform(metric,shape(f["geometry"])))
    if box(*want.bounds).intersects(g):
        occupied.append(g)
occupied=unary_union(occupied)
reconstruction=valid(want.difference(occupied))
assert reconstruction.area>4000
# Conservative quantization keeps vertices off a previously authored surface,
# while avoiding crack-sized offsets along ownership-only, invisible cell lines.
reconstruction = valid(reconstruction.intersection(want.difference(occupied.buffer(.002))))
cells = {}
bounds = {}
x,z,X,Z = reconstruction.bounds
for i in range(math.floor(x/96),math.floor(X/96)+1):
    for j in range(math.floor(z/96),math.floor(Z/96)+1):
        polygons=get_parts(valid(reconstruction.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))))
        ts=[]
        for g in polygons:
            if g.geom_type!="Polygon":continue
            for t in get_parts(constrained_delaunay_triangles(g)):
                vs=[mm(v) for v in list(t.exterior.coords)[:3]]
                if len(set(map(tuple,vs)))==3 and Polygon(vs).area>1e-6:
                    ts.append(vs)
        if ts:
            k=f"x{i}-z{j}"
            points=[p for t in ts for p in t]
            cells[k]=ts
            bounds[k]=[min(p[0] for p in points),min(p[1] for p in points),max(p[0] for p in points),max(p[1] for p in points)]
assert cells
packed=unary_union([Polygon(t) for ts in cells.values() for t in ts])
# Millimetre quantization plus the 2 mm protective margin allowed a natural
# seam thinner than a pixel but excludes any overlap from a cooked polygon.
assert packed.intersection(occupied).area<1e-5
# Source-only block around the entrance: complete footprints and source
# heights travel together. Missing heights remain plans, never guessed boxes.
building_ids=set()
for doc in sorted(chunk.glob("*/*.generated.json")):
    if doc.name=="raduzhnaya-junction.generated.json":continue
    existing=read(doc).get("groups")
    if isinstance(existing,dict):building_ids.update(existing)
sw_registry=chunk.parent/"15-21491-9901"/"southwest-mid-archive"/"cells.ts"
if sw_registry.exists():
    sw=json.loads(sw_registry.read_text(encoding="utf-8-sig").split("export const southwestMidOwnerCells",1)[1].split("=",1)[1].split(";",1)[0])
    building_ids.update(id for ids in sw.values() for id in ids)
group_parts=defaultdict(list)
for f in page["features"]:
    if f["source"]["layer"]!="building" or f["geometry"]["type"] not in {"Polygon","MultiPolygon"}:continue
    s=f["source"];attrs=f["properties"]
    if s.get("id") not in building_ids and attrs.get("ft_type_name") in {"urban-residential","urban-structure"}:
        group_parts[s["id"]].append(((page["tile"],s["index"],s["partId"],attrs.get("height",0)),valid(transform(metric,shape(f["geometry"])))))
def triangles(g):
    return [vs for part in get_parts(g) if part.geom_type=="Polygon" for t in get_parts(constrained_delaunay_triangles(part))
            if len(set(map(tuple,vs:=[mm(v) for v in list(t.exterior.coords)[:3]])))==3 and Polygon(vs).area>1e-6]
groups={}
for id,parts in sorted(group_parts.items(),key=lambda z:int(z[0])):
    hull=unary_union([poly for _,poly in parts]);x,z,X,Z=hull.bounds
    key=Point((x+X)/2,(z+Z)/2)
    if hull.area<18 or key.distance(mouth)>175 or rad.distance(key)>34:continue
    heights=defaultdict(list)
    for source,poly in parts:heights[source[3]].append(poly)
    walls,tops,plans=[],[],[]
    h0=0
    for h in sorted(i for i in heights if i>0):
        solid=unary_union([q for i,r in heights.items() if i>=h for q in r])
        upper=unary_union([q for i,r in heights.items() if i>h for q in r])
        for a in get_parts(solid):
            if a.geom_type!="Polygon":continue
            v=orient(a,sign=1)
            for ring in [v.exterior,*v.interiors]:
                for a,b in zip(ring.coords,list(ring.coords)[1:]):
                    if mm(a)!=mm(b):walls.append([h0,h,*mm(a),*mm(b)])
        tops.extend([h,*sum(t,[])] for t in triangles(solid.difference(upper)))
        h0=h
    unknown=unary_union(heights.get(0,[])).difference(unary_union([q for i,r in heights.items() if i>0 for q in r]))
    plans=[sum(t,[]) for t in triangles(unknown)]
    owner=f"x{math.floor(key.x/96)}-z{math.floor(key.y/96)}"
    groups[id]={"bounds":mm(hull.bounds),"owner":owner,"walls":walls,"tops":tops,"plans":plans,"source":[src for src,_ in parts]}
# Two field edges with visible scrub. Ground-plane projections are approximate
# outline observations from station 2604, not a reconstruction of private plots.
green_inputs=[
 Polygon([(-250.9,1076.4),(-254.4,1076.1),(-258.1,1073.0),(-267.5,1063.7),(-273.2,1065.8),(-264.3,1077.9),(-257.6,1075.6)]).buffer(0),
 Polygon([(-256.8,1081.25),(-260.5,1086.38),(-261.7,1089.97),(-276.7,1099.3),(-289.8,1097.5),(-293.8,1084.1),(-282.2,1077.7),(-263.8,1081.0)]).buffer(0)
]
verges=unary_union(green_inputs).difference(unary_union([occupied,packed]).buffer(.004))
green={}
x,z,X,Z=verges.bounds
for i in range(math.floor(x/96),math.floor(X/96)+1):
    for j in range(math.floor(z/96),math.floor(Z/96)+1):
        if not (ts:=triangles(valid(verges.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))))):continue
        k=f"x{i}-z{j}";green[k]=ts
        pts=[p for t in ts for p in t];a=[min(p[0] for p in pts),min(p[1] for p in pts),max(p[0] for p in pts),max(p[1] for p in pts)]
        if k in bounds:
            b=bounds[k];a=[min(a[0],b[0]),min(a[1],b[1]),max(a[2],b[2]),max(a[3],b[3])]
        bounds[k]=a
# Join the already drawn navigation spine between Tayozhnaya and Raduzhnaya
# on the far side of the tiling seam. All six continuations are the same road
# IDs in adjacent native pages. The bridging pieces cover only the quantized
# ~40 mm source gaps, never relocate a road endpoint or create another turn.
other_pages={key:read(Path(sys.argv[1])/f"{key}.json") for key in ("21489-9901","21489-9902","21490-9902")}
def side_axis(key,row,id):
    f=next(f for f in other_pages[key]["features"] if f["source"]["index"]==row)
    assert f["source"]["id"]==id and f["source"]["layer"]=="road"
    assert f["properties"]["class"]=="7" and f["properties"]["z_level"]==0
    return transform(metric,shape(f["geometry"]))
west=[("21489-9901",16,"12000256",6.5),("21489-9902",28,"12000256",6.5),
      ("21489-9901",14,"3642972",5.5),("21489-9902",26,"3642972",5.5),
      ("21490-9902",163,"3642970",5.5),("21489-9902",30,"3642970",5.5)]
westlines=[side_axis(key,row,id) for key,row,id,_ in west]
def ribbon(l,w):
    return l.buffer(w/2,cap_style="flat",join_style="mitre",mitre_limit=2)
def endcap(l,at,gap,width):
    return ribbon(substring(l,0,gap) if at==0 else substring(l,l.length-gap,l.length),width)
joins = [(rad,0,westlines[0],-1,6.5),(westlines[0],0,westlines[1],-1,6.5),
         (side,0,westlines[2],-1,5.5),(westlines[2],0,westlines[3],-1,5.5),
         (lower,0,westlines[4],-1,5.5),(westlines[4],0,westlines[5],-1,5.5)]
seams=[]
bridges=[]
for a,i,b,j,w in joins:
    L,R=Point(a.coords[i]),Point(b.coords[j]);dist=L.distance(R)
    assert .0393<dist<.0400
    bridges.append(endcap(a,i,.09,w).union(endcap(b,j,.09,w)).convex_hull)
    seams.append({"ends":[mm(L.coords[0]),mm(R.coords[0])],"gapM":round(dist,6)})
wwant=unary_union([ribbon(l,w) for l,(_,_,_,w) in zip(westlines,west)]+bridges)
twodocs=[read(chunk.parent/"15-21489-9902"/d/"source.json") for d in ("taezhnaya-raduzhnaya","raduzhnaya-northwest")]
outer_road=unary_union([Polygon([(x/1000,z/1000) for x,z in t]) for d in twodocs for ts in d["triangles"].values() for t in ts])
junctions=[]
for i in [1,3,5]:
    p=Point(westlines[i].coords[0])
    assert outer_road.buffer(.004).covers(p)
    junctions.append({"sideId":west[i][2],"spineId":"11852078","point":mm(p.coords[0])})
other_block=[occupied,packed,outer_road]
for d in other_pages.values():
    for f in d["features"]:
        if f["source"]["layer"] not in {"building","hydro_a","water"} or f["geometry"]["type"] not in {"Polygon","MultiPolygon"}:continue
        g=valid(transform(metric,shape(f["geometry"])))
        if box(*wwant.bounds).intersects(g):other_block.append(g)
prior=unary_union(other_block)
wonly=valid(wwant.difference(prior.buffer(.002)))
wcells={}
x,z,X,Z=wonly.bounds
for i in range(math.floor(x/96),math.floor(X/96)+1):
    for j in range(math.floor(z/96),math.floor(Z/96)+1):
        if not (ts:=triangles(valid(wonly.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))))):continue
        k=f"x{i}-z{j}";wcells[k]=ts
        pts=[p for t in ts for p in t];a=[min(p[0] for p in pts),min(p[1] for p in pts),max(p[0] for p in pts),max(p[1] for p in pts)]
        if k in bounds:
            b=bounds[k];a=[min(a[0],b[0]),min(a[1],b[1]),max(a[2],b[2]),max(a[3],b[3])]
        bounds[k]=a
wp=unary_union([Polygon(t) for ts in wcells.values() for t in ts])
assert wp.intersection(prior).area<1e-5
assert wp.area>7500
through={
 "pageDigests":{d["tile"]:d["source"]["vectorSha256"] for d in other_pages.values()},
 "paths":[{"tile":other_pages[key]["tile"],"row":row,"id":id,"lengthM":round(l.length,3),"previewWidthM":width,"axis":[mm(p) for p in l.coords]}
          for l,(key,row,id,width) in zip(westlines,west)],
 "seams":seams,"outerJunctions":junctions,"cells":wcells,"areaM2":round(wp.area,3),
}
result={
  "frame":"perm-kondratovo-enu-v1",
  "source":{"tile":page["tile"],"digest":page["source"]["vectorSha256"]},
  "paths":[{"row":row,"id":id,"lengthM":round(l.length,3),"previewWidthM":width,"axis":[mm(p) for p in l.coords]}
           for l,(row,id,width) in zip(roads,rows)],
  "junctions":{"main":{"mainId":"13565979","point":mm(join.coords[0]),"branchCap":mm(mouth.coords[0]),"gapM":round(mouth.distance(join),6)},
               "nativeT":[{"ids":["12000256",id],"point":mm(q.coords[0])} for (_,id,_),q in zip(rows[1:],secondary)]},
  "builtAreaM2":round(packed.area,3),"bounds":bounds,"cells":cells,"groups":groups,"verge":green,"through":through,
}
(here/"raduzhnaya-junction.generated.json").write_text(json.dumps(result,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
print("MapToGame",result["source"],"roads",len(roads),"area",result["builtAreaM2"],"cells",len(cells))
print("Western stitch",len(seams),"seams",len(junctions),"road joins",len(wcells),"cells",through["areaM2"],"m2")
