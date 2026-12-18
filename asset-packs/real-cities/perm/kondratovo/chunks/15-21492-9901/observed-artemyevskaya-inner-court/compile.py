"""Bake the surveyed inner Artemyevskaya court, respecting older pavement."""
import argparse,json,math,runpy
from pathlib import Path
from shapely import unary_union
from shapely.geometry import LineString,Polygon,shape,box
from shapely.ops import substring

HERE=Path(__file__).resolve().parent
COMMON=runpy.run_path(str(HERE.parent/'yablokova-public-advance'/'compile-public-advance.py'))
ribbon,tris=COMMON['ribbon'],COMMON['tris']
def read(p):
    return json.loads((HERE.parent/p).read_text(encoding='utf-8'))
def baked(name,predicate=lambda k,x:True):
    cells=read(name)
    polys=[]
    for key,cell in cells['cells'].items():
        if key not in ('x10-z10','x11-z10','x10-z11','x11-z11'):
            continue
        if isinstance(cell,list):cell={'road':cell}
        for tag,lot in cell.items():
            if not predicate(tag,lot):continue
            faces=lot.get('tris',lot.get('top',[])) if isinstance(lot,dict) else lot
            polys.extend(Polygon([(p[0]/1000,p[-1]/1000) for p in t]) for t in faces)
    return unary_union(polys)

def main(audit=False):
    s=read(HERE/'source.json')
    r=s['road'];axis=LineString(r['points']);clip=box(*s['trimBounds'])
    oldPath=baked('shkolnaya-public-footway-infill/generated.json')
    recentCourt=baked('observed-yablokova-east-court/generated.json',lambda tag,_:tag.startswith('walk-'))
    publicLink=baked('artemyevskaya-source-link/generated.json')
    oldNorth=s['publishedNorthPath']
    authoredNorth=ribbon(list(substring(LineString(oldNorth['points']),oldNorth['fromM'],oldNorth['toM']).coords),oldNorth['widthM'])
    streetfront=baked('river-west-streetfront/streetfront.generated.json',lambda tag,_:tag!='green')
    laterGrass=baked('river-west-streetfront/streetfront.generated.json',lambda tag,_:tag=='green')
    oldCourt=baked('yablokova-observed-courtyard/courtyard.generated.json',lambda _,lot:lot.get('kind')=='walk')
    oldGrass=baked('yablokova-observed-courtyard/courtyard.generated.json',lambda _,lot:lot.get('kind')!='walk')
    localTurf=unary_union([laterGrass,oldGrass,
        baked('shkolnaya-observed-ground/generated.json'),baked('observed-shkolnaya-verges/generated.json'),
        baked('observed-yablokova-east-court/generated.json',lambda tag,_:tag.startswith('verge-'))])
    footprints=unary_union([shape(q) for q in s['occupiedBuildings']])
    authored=unary_union([footprints,baked('shkolnaya-observed-ground/frontage.generated.json',
        lambda _,x:not isinstance(x,dict) or x.get('kind') not in ('turf','dirt'))])
    guard=unary_union([oldPath,recentCourt,publicLink,streetfront,oldCourt,authored,localTurf,authoredNorth])
    drive=ribbon(r['points'],r['widthM']).intersection(clip).difference(guard)
    parts={'lane-'+r['source']['id']:drive}
    used=guard.union(drive);metrics={}
    walkAreas={}
    for q in s['walks']:
        k=q['source']['id'];line=LineString(q['points'])
        if 'fromExistingM' in q:
            # Back up only 1mm to absorb published millimetre rounding;
            # exact existing cap then owns and cuts the common footprint.
            line=substring(line,q['fromExistingM']-.001,line.length)
        raw=ribbon(list(line.coords),q['widthM']).intersection(clip)
        part=raw.difference(used)
        walkAreas[k]=part;parts['walk-'+k]=part;used=used.union(part)
        metrics[k]={'clippedAxisM':round(line.intersection(clip).length,4),'visibleAreaM2':round(part.area,4),
            'axisInRenderedPathM':round(line.intersection(part).length,4)}
    turfById={}
    for q in s['verges']:
        k=q['source']['id'];part=shape(q).intersection(clip).difference(used)
        if part.area<3:continue
        parts['verge-'+k]=part;used=used.union(part);turfById[k]=round(part.area,4)
    joins={'westPath':walkAreas['1639692'].distance(oldPath),'yablokovaCourt':walkAreas['1639692'].distance(recentCourt),
           'roadShoulder':walkAreas['1639692'].distance(drive),
           'northLink':walkAreas['1639692'].distance(walkAreas['5912672']),
           'knownNorthPath':walkAreas['5912672'].distance(walkAreas['14211994']),
           'knownNorthContinuation':walkAreas['14211994'].distance(authoredNorth),
           'roadAtArtemyevskaya':drive.distance(publicLink),
           'eastLink':walkAreas['1639692'].distance(walkAreas['6472058'])}
    if audit:
        print('road',round(drive.area,4),axis.intersection(drive).length,axis.length)
        print('walk',metrics)
        print('grass',turfById)
        print('joins',joins)
        return {}
    assert axis.intersection(drive.union(publicLink)).length>axis.length-.001
    assert min(len(turfById),len(walkAreas))>=3
    assert all(v<.002 for v in joins.values()), joins
    assert max(g.intersection(guard).area for g in parts.values())<1.e-7
    a,b=s['walks'][0]['points'],s['walks'][1]['points']
    assert a[1]==b[-1]
    assert a[2]==s['walks'][2]['points'][0]
    assert b[0]==s['walks'][3]['points'][-1]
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
            walks=metrics,verges=turfById,joins={k:round(v,6) for k,v in joins.items()})

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__);cli.add_argument('--check',action='store_true');cli.add_argument('--audit',action='store_true')
    args=cli.parse_args();result=main(args.audit)
    if not args.audit:
      out=json.dumps(result,separators=(',',':'),sort_keys=True)+'\n';dst=HERE/'generated.json'
      if args.check: assert dst.read_text(encoding='utf-8')==out
      else:dst.write_text(out,encoding='utf-8')
      print({k:v for k,v in result.items() if k!='cells'})
