"""Import mapped lawns around Shkolnaya and keep coarse observed dressing off paving."""
import argparse
import json
import math
import runpy
from pathlib import Path
from shapely import unary_union,make_valid
from shapely.geometry import LineString,Polygon,Point,box
HERE=Path(__file__).resolve().parent
SCHOOL=HERE.parent/"yablokova-school-link"
COMMON=runpy.run_path(str(SCHOOL/"compile.py"))
tris=COMMON["tris"]

def read(p):
    return json.loads(p.read_text(encoding="utf-8"))

def main():
    s=read(HERE/"source.json")
    limits=Polygon(s["corners"]).buffer(-.001)
    busy=[]
    for name in ("yablokova-school-link/school-link.generated.json","artemyevskaya-source-link/generated.json",
                 "shkolnaya-public-footway-infill/generated.json","observed-shkolnaya-court-connector/generated.json","observed-shkolnaya-north-row/generated.json","observed-shkolnaya-court-spine/generated.json"):
        for cell in read(HERE.parent/name)["cells"].values():
            busy.extend(Polygon([(x/1000,z/1000) for x,z in t]) for ts in cell.values() for t in ts)
    for f in [*(HERE.parent/"yablokova-housing-strip").glob("*.source.json"),HERE.parent/"artemyevskaya-public-shell"/"source.json"]:
        doc=read(f)
        for p in (doc if "parts" in doc else doc["source"])["parts"]:
            busy.extend(Polygon(g["ring"]) for fragment in p["fragments"] for g in fragment["polygons"])
    occupied=unary_union(busy).buffer(.018)
    before=occupied
    patches={}
    for rec in sorted(s["patch"],key=lambda a:a["id"]):
        p=make_valid(Polygon(rec["ring"])).intersection(limits).difference(occupied)
        if p.area<.3:
            continue
        patches[rec["id"]]=p
        occupied=occupied.union(p)
    cells={}
    for id,p in patches.items():
        w,a,e,b=p.bounds
        for x in range(math.floor(w/96),math.floor(e/96)+1):
            for z in range(math.floor(a/96),math.floor(b/96)+1):
                ts=tris(p.intersection(box(96*x,96*z,(x+1)*96,(z+1)*96)))
                if ts:
                    cells.setdefault(f"x{x}-z{z}",{})[id]=ts
    props=[]
    def record(id,key,location,profile=None):
        x,z=location
        props.append({"tag":id,"kind":key,"at":[round(x,4),round(z,4)],
                      "cell":f"x{math.floor(x/96)}-z{math.floor(z/96)}",**(profile or {})})
    # Coarse placement only within a mapped strip where the panorama supports
    # a strip of small trees, not a purported surveyed trunk coordinate.
    for id,count in (("3497144",3),("2761980",2),("2834626",1)):
        patch=patches[id].buffer(-.9)
        for k in range(count):
            if patch.is_empty:
                break
            if patch.geom_type=="MultiPolygon":
                patch=max(patch.geoms,key=lambda q:q.area)
            p=patch.representative_point()
            record(id+".tree"+str(k),"tree",(p.x,p.y),{"height":3.55+k*.43,"radius":1.12+k*.17})
            patch=patch.difference(p.buffer(6.6))
    # One low yellow frontage railing along an interior longitudinal section;
    # do not invent a perimeter fence or close either side of the footway.
    f=patches["2834626"].buffer(-.25)
    if f.geom_type=="MultiPolygon":
        f=max(f.geoms,key=lambda x:x.area)
    # Choose the longest edge in this visible green strip and keep its centre half.
    line=max((LineString([a,b]) for a,b in zip(f.exterior.coords,list(f.exterior.coords)[1:])),key=lambda l:l.length)
    a,b=[line.interpolate(fr,normalized=True) for fr in (.23,.77)]
    line=LineString([a,b])
    mid=line.interpolate(.5,normalized=True)
    record("2834626.railing","rail",(mid.x,mid.y),{"ends":[[round(u.x,4),round(u.y,4)] for u in (a,b)]})
    area=patches["3497144"].buffer(-.55)
    for p in props:
        if p["kind"]=="tree":
            area=area.difference(Point(*p["at"]).buffer(2))
    p=area.representative_point()
    record("3497144.lamp","lamp",(p.x,p.y),{"height":5.7})
    by_bounds={}
    prop_clear=[]
    for p in props:
        pos=Point(*p["at"])
        buffer=.13 if p["kind"]=="lamp" else .19
        section=LineString(p["ends"]) if p["kind"]=="rail" else pos
        safe=section.distance(before)
        prop_clear.append(safe)
        if safe<buffer:
            raise ValueError(f"{p['tag']} touches paving or building")
    for cell in set(cells)|{p["cell"] for p in props}:
        points=[(x/1000,z/1000) for tris in cells.get(cell,{}).values() for t in tris for x,z in t]
        for p in props:
            if p["cell"]!=cell:continue
            add=p.get("ends",[p["at"]]); margin=p.get("radius",.9)+.15
            points.extend((x+dx*margin,z+dz*margin) for x,z in add for dx,dz in ((-1,-1),(1,1)))
        by_bounds[cell]=[f(p[j] for p in points)+d for f,d in ((min,-.0002),(max,.0002)) for j in (0,1)]
    ground=unary_union(list(patches.values()))
    return dict(cells=cells,bounds=by_bounds,props=props,metrics={"sourcePatches":len(patches),"groundM2":round(ground.area,4),
      "pavementOverlapM2":round(ground.intersection(before).area,9),"minimumPropClearM":round(min(prop_clear),4)})

if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--check",action="store_true")
    path=HERE/"generated.json"
    output=json.dumps(main(),separators=(",",":"),sort_keys=True)+"\n"
    if cli.parse_args().check:
        assert path.read_text(encoding="utf-8")==output, "Source or generated output changed"
    else:
        path.write_text(output,encoding="utf-8")
