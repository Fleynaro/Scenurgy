"""Bake public curved turnaround and its archived road crossings into game cells.

Vector axes and island are fixed. Lane width and the boarding curb/pad are a
coarse street-level interpretation, validated against the fixed shelter base.
No original vector pages or panorama media required.
"""
from pathlib import Path
import argparse
import json
from math import floor
from shapely import unary_union, constrained_delaunay_triangles
from shapely.geometry import LineString, Point, Polygon, box

P=Path(__file__).parent

def pieces(g):
    if g.geom_type=="Polygon" and not g.is_empty:
        if g.area>1e-8: yield g
    elif hasattr(g,"geoms"):
        for child in g.geoms: yield from pieces(child)

def faces(data,key,scale):
    return unary_union([Polygon([(x/scale,z/scale) for x,z in t])
        for c in data.values() for t in (c.get(key,[]) if key else c)])

def quad_strip(a,b,width):
    return LineString([a,b]).buffer(width/2, cap_style="flat",join_style="mitre")

def build(s, original, arterial, shelter):
    features=s["features"]
    axis=lambda k:LineString(features[k]["geometry"])
    island=Polygon(features["2296069"]["geometry"])
    curb=LineString(s["visibleCurb"])
    canopy=Polygon([(x/100,z/100) for x,z in shelter["parts"][0]["polys"][0]["rings"][0]])
    window=box(*s["window"])
    walk_base=faces(original,"walk",1000)
    grass_base=faces(original,"green",1000)
    artery=faces(arterial,None,1)
    turnaround=axis("13014616").buffer(s["turnWidthM"]/2,cap_style="flat",join_style="round",quad_segs=3)
    # The outer edge is not a new road axis. It is the visible asphalt apron
    # contiguous with the turnaround. Road lies to its north-west; waiting
    # pavement lies behind the curb, under the original canopy.
    apron=curb.buffer(s["apronWidthM"],single_sided=True,cap_style="flat",join_style="mitre")
    platform=curb.buffer(-s["platformDepthM"],single_sided=True,cap_style="flat",join_style="mitre")
    assert platform.intersection(canopy).area>1.0 and turnaround.intersection(apron).area>15
    curb_platform=curb.buffer(.12,cap_style="flat",join_style="mitre")
    protected_lawn=grass_base.union(island)
    # Panoramas show asphalt right to the protected island, not a gravel gap.
    # Clamp the fill to the loop interior formed by the original curved axis.
    inside=Polygon(axis("13014616").coords)
    drive=unary_union([turnaround,apron,inside]).difference(unary_union([protected_lawn,walk_base,artery,platform,canopy])).intersection(window)
    platform=platform.difference(unary_union([artery,walk_base])).intersection(window)
    # Keep both existing source paths. Mark their exact crossings over the
    # new pavement and drop the island curb only at those endpoint openings.
    stripes=[];gaps=[]
    for k in ("731967","4945797"):
        way=axis(k);a,b=way.boundary.geoms
        gap=way.buffer(1.05,cap_style="square")
        gaps.append(gap)
        d=.45
        while d+.25<way.length:
            p,q=way.interpolate(d-.24),way.interpolate(d+.24)
            stripe=quad_strip(p,q,2.4).intersection(drive)
            if stripe.area>.12: stripes.append(stripe)
            d+=.86
    assert len(stripes)>=9
    island_curb=island.difference(island.buffer(-.14,join_style="mitre")).difference(unary_union(gaps))
    # Bound replacement landscape to the new boarding-edge strip. Actual
    # archived grass polygons receive no geometry, colour or coverage edits.
    phases={"road":drive,"platform":platform,"curb":curb_platform.union(island_curb).intersection(window),
            "stripe":unary_union(stripes)}
    patch={};areas={};bounds={}
    for key,g in phases.items():
        areas[key]=round(g.area,4)
        for e in range(floor(s["window"][0]/96),floor(s["window"][2]/96)+1):
            for n in range(floor(s["window"][1]/96),floor(s["window"][3]/96)+1):
                cell=box(e*96,n*96,(e+1)*96,(n+1)*96)
                tris=[[[round(x*1000),round(z*1000)] for x,z in t.exterior.coords[:3]]
                       for p in pieces(g.intersection(cell))
                       for t in constrained_delaunay_triangles(p).geoms if t.area>1e-6]
                if not tris: continue
                tag=f"x{e}-z{n}"
                patch.setdefault(tag,{})[key]=tris
    for tag,ps in patch.items():
        x,z=zip(*(p for ts in ps.values() for t in ts for p in t))
        bounds[tag]=[min(x)/1000,min(z)/1000,max(x)/1000,max(z)/1000]
    assert drive.intersection(island).area<1e-7
    # Published turf triangles are already rounded to one millimetre.
    island_contact=island.boundary.intersection(drive.buffer(.002)).length
    assert island_contact>20
    assert {"x11-z10","x12-z10"}<=set(patch)
    return dict(cells=patch,bounds=bounds,metrics=dict(axisM=round(axis("13014616").length,3),
        stripes=len(stripes),roadIslandContactM=round(island_contact,3),roadIslandOverlapM2=round(drive.intersection(island).area,8),
        roadParkOverlapM2=round(drive.intersection(protected_lawn).area,4),
        roadArterialOverlapM2=round(drive.intersection(artery).area,8),areas=areas))

def read(p):return json.loads(p.read_text(encoding="utf-8"))
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("--check",action="store_true");args=p.parse_args()
    s=build(read(P/"transit.source.json"),read(P/"streetfront.generated.json")["cells"],
            read(P.parent/"yablokova-middle-link/generated.json")["cells"],
            read(P.parent/"east-mid-archive/g6984818400.json"))
    output=P/"transit.generated.json";data=(json.dumps(s,separators=(",",":"),sort_keys=True)+"\n").encode()
    if args.check and output.read_bytes()!=data: raise SystemExit("Transit bake drifted")
    if not args.check: output.write_bytes(data)
    print(s["metrics"],s["bounds"])

if __name__=="__main__":main()
