"""Recover the western Shkolnaya frontage from its original surveyed axes."""
import argparse,json,math,runpy
from pathlib import Path
from shapely import unary_union
from shapely.geometry import LineString,Polygon,shape,box

HERE=Path(__file__).resolve().parent
COMMON=runpy.run_path(str(HERE.parent/'yablokova-public-advance'/'compile-public-advance.py'))
ribbon,tris=COMMON['ribbon'],COMMON['tris']
def read(p):
    return json.loads((HERE.parent/p).read_text(encoding='utf-8'))
def baked(name,predicate=lambda k,x:True):
    cells=read(name)
    polys=[]
    for key,cell in cells['cells'].items():
        if key not in ('x9-z10','x9-z11','x10-z10','x10-z11'):
            continue
        if isinstance(cell,list):cell={'road':cell}
        for tag,lot in cell.items():
            if not predicate(tag,lot):continue
            faces=lot.get('tris',lot.get('top',[])) if isinstance(lot,dict) else lot
            polys.extend(Polygon([(p[0]/1000,p[-1]/1000) for p in t]) for t in faces)
    return unary_union(polys)

def main():
    s=read(HERE/'source.json')
    clip=box(*s['trimBounds'])
    arterial=baked('yablokova-school-link/school-link.generated.json',lambda tag,_:tag=='352128')
    carrier=baked('yablokova-school-link/school-link.generated.json',lambda tag,_:tag!='352128')
    east=baked('shkolnaya-east-exit/east-exit.generated.json')
    connector=baked('observed-shkolnaya-court-connector/generated.json')
    oldTurf=baked('shkolnaya-observed-ground/generated.json')
    publicLink=baked('artemyevskaya-source-link/generated.json')
    oldPassage=baked('shkolnaya-inner-passage/passage.generated.json')
    oldStreetWalk=baked('shkolnaya-public-footway-infill/generated.json')
    oldFrontage=baked('shkolnaya-observed-ground/frontage.generated.json')
    footprints=unary_union([shape(q) for q in s['occupiedBuildings']])
    guard=unary_union([arterial,carrier,east,connector,oldTurf,publicLink,oldPassage,oldStreetWalk,oldFrontage,footprints])
    parts={};metrics={};used=guard
    axes=[LineString(r['points']) for r in s['roads']]
    a,b=axes
    # The source branch stops about 9 cm off the original centreline.
    # This is not a new snap or extrapolation; nominal road surfaces themselves meet.
    assert .08<a.distance(b)<.10
    for i,r in enumerate(s['roads']):
        k=r['source']['id'];line=axes[i]
        drive=ribbon(r['points'],r['widthM']).intersection(clip).difference(used)
        assert drive.area>60 and drive.intersection(used).area<1.e-8
        parts['lane-'+k]=drive
        used=used.union(drive)
        metrics[k]={'axisM':round(line.length,4),'visibleAreaM2':round(drive.area,4)}
    main,spur=parts['lane-10800055'],parts['lane-15231057']
    joins=dict(shkolnaya=main.distance(arterial),sideArm=main.distance(spur),
               innerCourtWalk=spur.distance(oldPassage),crossCourtWalk=main.distance(connector))
    assert all(v<.002 for v in joins.values()), joins
    turfById={}
    for q in s['verges']:
        k=q['source']['id'];part=shape(q).intersection(clip).difference(used)
        if part.area<3:continue
        parts['verge-'+k]=part;used=used.union(part);turfById[k]=round(part.area,4)
    assert len(turfById)==2,turfById
    assert max(g.intersection(guard).area for g in parts.values())<1.e-7
    cells={};bounds={}
    for tag,p in parts.items():
        assert p.is_valid
        W,S,E,N=p.bounds
        for x in range(math.floor(W/96),math.floor(E/96)+1):
            for z in range(math.floor(S/96),math.floor(N/96)+1):
                q=tris(p.intersection(box(96*x,96*z,96*(x+1),96*(z+1))))
                if q:cells.setdefault(f'x{x}-z{z}',{})[tag]=q
    for cell,groups in cells.items():
        pts=[pt for q in groups.values() for tri in q for pt in tri]
        bounds[cell]=[(f(p[j] for p in pts)+d)/1000 for f,d in ((min,-.3),(max,.3)) for j in (0,1)]
    return dict(cells=cells,bounds=bounds,roads=metrics,verges=turfById,joins={k:round(v,6) for k,v in joins.items()},
               sourceAxisOffsetM=round(a.distance(b),6))

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__);cli.add_argument('--check',action='store_true')
    args=cli.parse_args();result=main()
    out=json.dumps(result,separators=(',',':'),sort_keys=True)+'\n';dst=HERE/'generated.json'
    if args.check: assert dst.read_text(encoding='utf-8')==out
    else:dst.write_text(out,encoding='utf-8')
    print({k:v for k,v in result.items() if k!='cells'})
