"""Bake the surveyed Shkolnaya court spine and verges into owner cells."""
import argparse,json,math,runpy
from pathlib import Path
from shapely import unary_union
from shapely.geometry import LineString,Polygon,Point,shape,box

HERE=Path(__file__).resolve().parent
COMMON=runpy.run_path(str(HERE.parent/'yablokova-public-advance'/'compile-public-advance.py'))
ribbon,tris=COMMON['ribbon'],COMMON['tris']
def read(p):
    return json.loads((HERE.parent/p).read_text(encoding='utf-8'))
def baked(name,predicate=lambda k,x:True):
    cells=read(name)['cells']
    polygons=[]
    for key,cell in cells.items():
        if key not in ('x9-z11','x10-z11','x9-z12','x10-z12'):
            continue
        for tag,lot in cell.items():
            if not predicate(tag,lot):
                continue
            faces=lot.get('tris',lot.get('top',[])) if isinstance(lot,dict) else lot
            polygons.extend(Polygon([(p[0]/1000,p[-1]/1000) for p in t]) for t in faces)
    return unary_union(polygons)

def main():
    s=read(HERE/'source.json')
    r=s['road'];axis=LineString(r['points']);clip=box(*s['trimBounds'])
    old=baked('observed-shkolnaya-northwest-lane/generated.json',lambda tag,_:tag.startswith('lane-'))
    old_stubs=baked('observed-shkolnaya-northwest-lane/generated.json',lambda tag,_:not tag.startswith('lane-'))
    peds=baked('observed-shkolnaya-court-connector/generated.json')
    currentNorth=baked('observed-shkolnaya-north-row/generated.json',lambda tag,_:not tag.startswith('verge-'))
    northGrass=baked('observed-shkolnaya-north-row/generated.json',lambda tag,_:tag.startswith('verge-'))
    authored=unary_union([shape(q) for q in s['occupiedBuildings']]+[
        baked(f,lambda _,x:not isinstance(x,dict) or x.get('kind') not in ('turf','dirt'))
        for f in ('shkolnaya-observed-ground/frontage.generated.json',
                  'shkolnaya-inner-passage/passage.generated.json',
                  'shkolnaya-east-exit/east-exit.generated.json',
                  'shkolnaya-public-footway-infill/generated.json')])
    drive=ribbon(r['points'],r['widthM']).intersection(clip).difference(old.union(old_stubs).union(peds).union(authored))
    # Older 18820695 already uses the full surveyed road as a clearance mask.
    # Surfaces then meet at the edges without a raised polygon through the road.
    assert drive.intersection(currentNorth).area<.001
    assert drive.distance(old)<.001 and drive.area>160
    roads={'lane-2295011':drive}
    used=unary_union([drive,old,old_stubs,peds,currentNorth,authored]);metrics={}
    # r[1] belongs to the old lane cap; r[-1] is an independently sourced path node.
    assert r['points'][-1]==s['walks'][0]['points'][5]
    assert int(s['road']['source']['index'])==318
    walkAreas={}
    for q in s['walks']:
        k=q['source']['id'];line=LineString(q['points']);part=ribbon(q['points'],q['widthM']).intersection(clip).difference(used)
        assert not part.is_empty and part.area>8,(k,part.area)
        walkAreas[k]=part;roads['walk-'+k]=part;used=used.union(part)
        metrics[k]={'clippedAxisM':round(line.intersection(clip).length,4),'visibleAreaM2':round(part.area,4)}
    # Joins are evidenced by source points, never nearest-neighbour snapping.
    assert walkAreas['14616863'].distance(peds)<.001
    assert walkAreas['14616863'].distance(drive)<.001
    assert walkAreas['18820796'].distance(peds)<.001
    assert walkAreas['2137910'].distance(walkAreas['18820796'])<.001
    vergeM2={}
    for q in s['verges']:
        k=q['source']['id'];part=shape(q).intersection(clip).difference(used.union(northGrass))
        assert part.area>12,(k,part.area)
        roads['verge-'+k]=part;used=used.union(part);vergeM2[k]=round(part.area,4)

    cells={};bounds={}
    for tag,p in roads.items():
        assert p.is_valid
        W,S,E,N=p.bounds
        for x in range(math.floor(W/96),math.floor(E/96)+1):
            for z in range(math.floor(S/96),math.floor(N/96)+1):
                q=tris(p.intersection(box(96*x,96*z,96*(x+1),96*(z+1))))
                if q:cells.setdefault(f'x{x}-z{z}',{})[tag]=q
    for cell,groups in cells.items():
        pts=[pt for q in groups.values() for tri in q for pt in tri]
        bounds[cell]=[(f(p[j] for p in pts)+d)/1000 for f,d in ((min,-.3),(max,.3)) for j in (0,1)]
    return dict(cells=cells,bounds=bounds,addedRoadAxisM=round(LineString(r['points'][1:]).length,4),
            driveAreaM2=round(drive.area,4),walks=metrics,verges=vergeM2,observedStitch=r['points'][-1],
            attachedToOldRoad=drive.distance(old)<.001,occupiedOverlapM2=round(drive.intersection(currentNorth).area,6))

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__);cli.add_argument('--check',action='store_true')
    result=main();out=json.dumps(result,separators=(',',':'),sort_keys=True)+'\n';dst=HERE/'generated.json'
    if cli.parse_args().check: assert dst.read_text(encoding='utf-8')==out
    else:dst.write_text(out,encoding='utf-8')
    print({k:v for k,v in result.items() if k!='cells'})
