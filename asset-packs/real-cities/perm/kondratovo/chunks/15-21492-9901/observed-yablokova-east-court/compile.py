"""Bake the surveyed Yablokova east court into independent owner cells."""
import argparse,json,math,runpy
from pathlib import Path
from shapely import unary_union
from shapely.geometry import LineString,Polygon,shape,box

HERE=Path(__file__).resolve().parent
COMMON=runpy.run_path(str(HERE.parent/'yablokova-public-advance'/'compile-public-advance.py'))
ribbon,tris=COMMON['ribbon'],COMMON['tris']
def read(p):
    return json.loads((HERE.parent/p).read_text(encoding='utf-8'))
def baked(name,predicate=lambda k,x:True,unit=1000):
    cells=read(name)
    polys=[]
    for key,cell in cells.get('cells',{'x10-z9':cells.get('triangles',{})}).items():
        if key not in ('x10-z9','x10-z10','x11-z9','x11-z10'):
            continue
        if isinstance(cell,list):
            cell={'road':cell}
        for tag,lot in cell.items():
            if not predicate(tag,lot):
                continue
            faces=lot.get('tris',lot.get('top',[])) if isinstance(lot,dict) else lot
            polys.extend(Polygon([(p[0]/unit,p[-1]/unit) for p in t]) for t in faces)
    return unary_union(polys)

def main(audit=False):
    s=read(HERE/'source.json')
    r=s['road'];axis=LineString(r['points']);clip=box(*s['trimBounds'])
    arterial=baked('yablokova-middle-link/generated.json',unit=1)
    later=baked('river-west-streetfront/streetfront.generated.json',lambda tag,_:tag!='green')
    laterGrass=baked('river-west-streetfront/streetfront.generated.json',lambda tag,_:tag=='green')
    userCourt=baked('yablokova-observed-courtyard/courtyard.generated.json',lambda _,lot:lot.get('kind')=='walk')
    userGrass=baked('yablokova-observed-courtyard/courtyard.generated.json',lambda _,lot:lot.get('kind')!='walk')
    localTurf=unary_union([laterGrass,userGrass,
        baked('observed-shkolnaya-verges/generated.json'),baked('shkolnaya-observed-ground/generated.json')])
    zebraApproach=baked('observed-shkolnaya-crossing/generated.json',lambda tag,_:not tag.startswith('stripe-'))
    authored=unary_union([shape(q) for q in s['occupiedBuildings']]+[
        baked(f,lambda _,x:not isinstance(x,dict) or x.get('kind') not in ('turf','dirt'))
        for f in ('shkolnaya-observed-ground/frontage.generated.json',
                  'shkolnaya-inner-passage/passage.generated.json',
                  'artemyevskaya-source-link/generated.json',
                  'shkolnaya-public-footway-infill/generated.json',
                  'river-west-streetfront/transit.generated.json')])
    protected=unary_union([arterial,later,userCourt,zebraApproach,authored])
    # Old native grass boundaries are already visible. Keep them as the
    # irregular outer edge where they nibble the proposed nominal shoulder.
    # The source axis must stay exactly as supplied and visibly contiguous.
    occupied=protected.union(localTurf)
    drive=ribbon(r['points'],r['widthM']).intersection(clip).difference(occupied)
    print('road for audit',axis.length,drive.area,drive.distance(arterial),drive.distance(userCourt),drive.intersection(localTurf).area) if audit else None
    assert drive.distance(arterial)<.001 and drive.area>265
    assert drive.distance(userCourt)<.001
    driveCheck=axis.intersection(drive.union(arterial)).length
    assert driveCheck>axis.length-1.25, (driveCheck,axis.length)
    a,b=r['points']
    dx,dn=b[0]-a[0],b[1]-a[1]
    minWidth=min(LineString([(k.x+sg*3*dn/axis.length,k.y-sg*3*dx/axis.length) for sg in (-1,1)]).intersection(drive).length
                 for k in (axis.interpolate(i/32,normalized=True) for i in range(2,30)))
    assert minWidth>3.9,minWidth
    parts={'lane-'+r['source']['id']:drive}
    used=occupied.union(drive);metrics={}
    walkAreas={}
    for q in s['walks']:
        k=q['source']['id'];line=LineString(q['points']);part=ribbon(q['points'],q['widthM']).intersection(clip).difference(used)
        if audit:
            print('walk for audit',k,part.area,part.distance(drive),part.intersection(localTurf).area,part.distance(later))
        assert not part.is_empty and part.area>5,(k,part.area)
        walkAreas[k]=part;parts['walk-'+k]=part;used=used.union(part)
        metrics[k]={'clippedAxisM':round(line.intersection(clip).length,4),'visibleAreaM2':round(part.area,4)}
    turfById={}
    for q in s['verges']:
        k=q['source']['id'];part=shape(q).intersection(clip).difference(used.union(localTurf))
        if audit:
            print('grass for audit',k,part.area)
        if part.area<3:
            continue
        parts['verge-'+k]=part;used=used.union(part);turfById[k]=round(part.area,4)
    if audit:
        return {}
    assert len(turfById)==3
    assert walkAreas['10008861'].distance(drive)<.001
    assert walkAreas['10008861'].distance(zebraApproach)<.001
    assert all(walkAreas[k].distance(walkAreas['10008861'])<.001 for k in ('1705034','6013002','14465064'))
    assert max(g.intersection(occupied).area for g in parts.values())<1.e-7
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
    return dict(cells=cells,bounds=bounds,roadAxisM=round(axis.length,4),roadAreaM2=round(drive.area,4),
            walks=metrics,verges=turfById,connectsMainRoad=drive.distance(arterial)<.001,
            touchesOriginalCourtPath=drive.distance(userCourt)<.001,
            pavedAxisM=round(driveCheck,4),minPavedWidthM=round(minWidth,4))

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__);cli.add_argument('--check',action='store_true');cli.add_argument('--audit',action='store_true')
    args=cli.parse_args();result=main(args.audit)
    if not args.audit:
      out=json.dumps(result,separators=(',',':'),sort_keys=True)+'\n';dst=HERE/'generated.json'
      if args.check: assert dst.read_text(encoding='utf-8')==out
      else:dst.write_text(out,encoding='utf-8')
      print({k:v for k,v in result.items() if k!='cells'})
