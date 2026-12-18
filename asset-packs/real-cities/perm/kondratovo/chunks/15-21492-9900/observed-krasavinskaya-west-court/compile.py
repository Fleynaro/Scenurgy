"""Bake an original source loop, seven public exterior approaches and complete polygons."""
import argparse,json,math,runpy
from pathlib import Path
from shapely import unary_union
from shapely.geometry import LineString,Polygon,shape,Point,box

HERE=Path(__file__).resolve().parent
RECIPE=HERE.parent.parent/'15-21492-9901'
R=runpy.run_path(str(RECIPE/'yablokova-public-advance'/'compile-public-advance.py'))
ribbon,tris=R['ribbon'],R['tris']
def read(p):return json.loads(Path(p).read_text(encoding='utf-8'))
def baked(name,window,unit=1000,prefix=None):
    raw=read(RECIPE/name)
    patches=[]
    for cell,groups in raw['cells'].items():
        if isinstance(groups,list):groups={'road':groups}
        for tag,group in groups.items():
            if prefix is not None and not tag.startswith(prefix):continue
            entries=group.get('tris',group.get('top',[])) if isinstance(group,dict) else group
            for tri in entries:
                p=Polygon([(q[0]/unit,q[-1]/unit) for q in tri])
                if p.intersects(window):patches.append(p)
    return unary_union(patches).intersection(window)
def paint(r):return unary_union([ribbon(a,r['widthM']) for a in r['axes']])

def main():
    s=read(HERE/'source.json');scope=box(*s['extents'])
    nw='../15-21491-9900/northwest-public-branches/network.generated.json'
    west='../15-21491-9901/krasavinskaya-west-gap/network.generated.json'
    knownRoad=unary_union([baked(nw,scope,1,'road'),baked(west,scope,1,'road')])
    olderRoad=baked('observed-shkolnaya-north-forecourt/generated.json',scope,prefix='road')
    knownWalk=baked(nw,scope,1,'walk')
    oldWest=ribbon([s['westWalkSeam'],[869.519,1303.809]],1.55)
    other=unary_union([baked(n,scope) for n in ('observed-shkolnaya-north-forecourt/generated.json',
        'observed-shkolnaya-krasavinskaya-walk/generated.json','observed-krasavinskaya-central-court/generated.json',
        'shkolnaya-observed-ground/generated.json','shkolnaya-observed-ground/frontage.generated.json')])
    buildings=unary_union([shape(q).buffer(0) for q in s['footprints']]).intersection(scope)
    occupied=unary_union([knownRoad,olderRoad,knownWalk,oldWest,other,buildings])
    roadSources={l['id']:l for l in s['roads']}
    nominal={k:paint(l).intersection(scope) for k,l in roadSources.items()}
    seam={'loopToEntry':nominal['6504086'].distance(nominal['11102254']),
      'entryToPublished8718334':nominal['11102254'].distance(knownRoad),
      'publishedSidewalkAtJunction':nominal['11102254'].distance(knownWalk)}
    # Preserve the already rendered pedestrian strip across the minor mouth
    # at grade. No overlaid pavement, crossing stripes or invented centerline.
    patches={};used=occupied
    for k in ('11102254','6504086'):
        pavement=nominal[k].difference(used)
        assert not pavement.is_empty and pavement.area>20
        patches['road-'+k]=pavement;used=used.union(pavement)
    seam["renderedLoopToEntry"]=patches["road-6504086"].distance(patches["road-11102254"])
    seam["renderedEntryToRoad"]=patches["road-11102254"].distance(knownRoad)
    walkLengths={};vergeAreas={}
    for q in s['paths']:
        pairs=q['coordinates']
        if q['id']=='14212001':
            # 3.97cm geodetic page seam, same source ID and exact corner.
            pairs=[*pairs,s['westWalkSeam']]
            assert math.dist(pairs[-1],pairs[-2])<.04
        g=ribbon(pairs,q['widthM']).intersection(scope).difference(used)
        assert not g.is_empty and g.area>1
        receiver=oldWest if q['id']=='14212001' else knownWalk
        seam['approach-'+q['id']]=g.distance(receiver)
        patches['walk-'+q['id']]=g;used=used.union(g)
        walkLengths[q['id']]=round(LineString(pairs).length,4)
    for q in s['verges']:
        f=shape(q);g=f.intersection(scope).difference(used)
        assert not g.is_empty and g.area>6
        k=q['source']['id']
        patches['verge-'+k]=g;used=used.union(g)
        vergeAreas[k]=round(g.area,4)
    assert all(v<.002 for v in seam.values()),seam
    assert all(g.intersection(occupied).area<1e-6 for g in patches.values())
    assert all(a.intersection(b).area<1e-6 for i,a in enumerate(patches.values()) for b in list(patches.values())[i+1:])
    cells={};bounds={}
    for k,g in patches.items():
        w,south,e,n=g.bounds
        for x in range(math.floor(w/96),math.floor(e/96)+1):
            for z in range(math.floor(south/96),math.floor(n/96)+1):
                faces=tris(g.intersection(box(96*x,96*z,96*(x+1),96*(z+1))))
                if faces:cells.setdefault(f'x{x}-z{z}',{})[k]=faces
    for cell,groups in cells.items():
        pts=[p for faces in groups.values() for tri in faces for p in tri]
        bounds[cell]=[(f(p[j] for p in pts)+d)/1000 for f,d in ((min,-.3),(max,.3)) for j in (0,1)]
    return dict(cells=cells,bounds=bounds,pathsM=walkLengths,vergesM2=vergeAreas,
        joinsM={k:round(v,5) for k,v in seam.items()},
        roadLengthM={k:round(sum(LineString(a).length for a in row['axes']),4) for k,row in roadSources.items()},
        roadAreaM2={k:round(patches['road-'+k].area,4) for k in roadSources},
        archiveSeamMaxM=round(max(math.dist(*p) for p in s['seamPairs']),5))
if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__);cli.add_argument('--check',action='store_true');args=cli.parse_args()
    o=main();out=json.dumps(o,separators=(',',':'),sort_keys=True)+'\n';dst=HERE/'generated.json'
    if args.check:assert dst.read_text(encoding='utf-8')==out
    else:dst.write_text(out,encoding='utf-8')
    print({k:v for k,v in o.items() if k!='cells'})
