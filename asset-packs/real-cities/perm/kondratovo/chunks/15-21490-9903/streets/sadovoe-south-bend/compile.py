"""Fit a reviewed Sadovoe lawn rim and gravel throat onto existing map geometry."""
import argparse
import json
import runpy
from pathlib import Path
from shapely import constrained_delaunay_triangles, make_valid
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

HERE = Path(__file__).resolve().parent
TILE = HERE.parent.parent
LIB = runpy.run_path(str(TILE.parent / 'south-pedestrian-crossings' / 'compile-aprons.py'))
OUT = HERE / 'surfaces.generated.json'
CELL = box(-192,-288,-96,-192)
LAWN = '3689585'
LANE = '14913098'


def receipt(g, y):
    """Emit rounded centre-independent vertices and a stable ordering."""
    faces = []
    for p in LIB['polys'](make_valid(g)):
        if p.area < .004:
            continue
        for t in constrained_delaunay_triangles(p).geoms:
            points = sorted((round(e*1000),round(n*1000),round(y(e,n)*1000))
                            for e,n in list(t.exterior.coords)[:3])
            if len(set(points)) != 3:
                continue
            a,b,c=points
            if abs((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])) > 15:
                faces.append(points)
    return dict(areaM2=round(g.area,3),triangles=sorted(faces))


def compile_data():
    raw=json.loads((TILE / 'archive-inventory.json').read_text(encoding="utf-8"))
    data=raw['streets']
    survey=next(f for f in data if f['kind']=='green' and f['id']==LAWN)
    src=survey['polys'][0]['rings'][0]
    assert len(src)==9 and src[0]==[-16640,-23505] and src[4]==[-16164,-22331]
    lawn=Polygon(LIB['metres'](src))
    assert CELL.covers(lawn)
    near=lawn.envelope.buffer(3)
    road=LIB['archive_cover']([f for f in data if f['kind']=='road'],near)
    walks=LIB['archive_cover']([f for f in data if f['kind']=='walk'],near)
    # The low lawn is rendered underneath the generic 6.5 m road strip on
    # one side. Lift only the actually mapped overlap back to visible grade.
    overlap=lawn.intersection(road).difference(walks)
    skirt=lawn.intersection(overlap.buffer(.31)).difference(overlap.union(walks))
    y_rim=lambda e,n:.034
    y_skirt=lambda e,n:.004+.030*max(0,1-Point(e,n).distance(overlap)/.31)
    # Clearly visible turn around the tip; leave the long northern footway open.
    edges=[src[i] for i in [3,2,1,0,8,7,6,5,4]]
    curb_m=LineString(LIB['metres'](edges)).length
    pts=LIB['metres'](src)
    # Opposite views show asphalt right to the rounded tip. The uncovered
    # shape is between the mapped bend and the actual lawn boundary. Do not
    # move either; keep only residual pieces touching the main bend.
    env=Polygon([(-180.41,-223.31),(-165.13,-241.4),(-161.1,-238.8),(-160.0,-231.5),
                 *reversed([pts[i] for i in [3,2,1,0,8,7,6,5]])]).buffer(0).intersection(CELL)
    measured=env.intersection(LineString([pts[i] for i in [2,1,0,8,7,6,5]]).buffer(4))
    archived=LIB['archive_cover'](data,env.envelope.buffer(3))
    bend=LIB['archive_cover']([f for f in data if f['kind']=='road' and f['id']=='3495268'],env.envelope.buffer(3))
    cap=unary_union([p for p in LIB['polys'](measured.difference(archived)) if p.distance(bend)<.025])
    assert 8 < cap.area < 16
    f=next(f for f in data if f['kind']=='road' and f['id']==LANE)
    a=LIB['metres'](f['lines'][0])
    axis=LineString(a)
    assert axis.coords[0][1] < -260 and axis.coords[-1]==(-164.18,-242.99)
    axis=LineString(list(axis.coords)[::-1])
    viewed=[
        (0.65,.29,.45), (1.55,.97,1.31), (2.90,1.51,1.56),
        (4.38,1.58,1.66), (6.70,1.47,1.36), (9.17,1.29,1.58),
        (10.94,.69,1.24), (12.50,.43,.70),
    ]
    mouth=LIB['survey_envelope'](axis,axis.coords[0],viewed).intersection(CELL)
    lane_only=LIB['archive_cover']([f],mouth.envelope.buffer(1))
    other_roads=LIB['archive_cover']([f for f in data if f['kind']=='road' and f['id']!=LANE],mouth.envelope.buffer(1))
    gravel=mouth.intersection(lane_only).difference(other_roads)
    assert 20 < curb_m < 40 and 6 < overlap.area < 25 and 17 < gravel.area < 40
    assert gravel.intersection(other_roads).area < 1e-10
    return dict(tile=raw['key'],cell='x-2-z-3',park=LAWN,lane=LANE,curb=edges,curbM=round(curb_m,3),
                lawnMask=receipt(overlap,y_rim),lawnTransition=receipt(skirt,y_skirt),
                asphaltCap=receipt(cap,lambda e,n:.025),gravel=receipt(gravel,lambda e,n:.031))


if __name__ == '__main__':
    args=argparse.ArgumentParser(description=__doc__)
    args.add_argument('--check',action='store_true')
    encoded=json.dumps(compile_data(),separators=(',',':'))+'\n'
    if args.parse_args().check:
        if OUT.read_text(encoding="utf-8")!=encoded:
            raise SystemExit('The south bend receipt no longer matches the original map')
    else:
        OUT.write_text(encoded,encoding="utf-8")
