"""Bake the surveyed Shkolnaya--Krasavinskaya pedestrian link and four verges."""
import argparse,json,math,runpy
from pathlib import Path
from shapely import unary_union
from shapely.geometry import LineString,Polygon,shape,Point,box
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
        if key not in ('x9-z12','x10-z12'):
            continue
        if isinstance(cell,list):cell={'road':cell}
        for tag,lot in cell.items():
            if not predicate(tag,lot):continue
            faces=lot.get('tris',lot.get('top',[])) if isinstance(lot,dict) else lot
            polys.extend(Polygon([(p[0]/1000,p[-1]/1000) for p in t]) for t in faces)
    return unary_union(polys)

def main(audit=False):
    s=read(HERE/'source.json')
    clip=box(*s['trimBounds'])
    oldCourt=baked('observed-shkolnaya-north-forecourt/generated.json')
    oldLane=baked('observed-shkolnaya-northwest-lane/generated.json')
    oldForecourtPath=baked('observed-shkolnaya-north-forecourt/generated.json',lambda tag,_:tag=='walk-10072537-east')
    oldAnchor=baked('observed-shkolnaya-northwest-lane/generated.json',lambda tag,_:tag=='walk-5921488')
    footprints=unary_union([shape(q) for q in s['occupiedBuildings']])
    other=unary_union([baked(f) for f in ('observed-shkolnaya-court-spine/generated.json',
        'observed-shkolnaya-north-row/generated.json','shkolnaya-observed-ground/generated.json',
        'shkolnaya-observed-ground/frontage.generated.json','shkolnaya-east-exit/east-exit.generated.json')])
    protected=unary_union([footprints,oldCourt,oldLane,other])
    main,stem=(s[k] for k in ('walk','onlyMissingLeg'))
    assert main['points'][1]==s['existingWestAnchor']['points'][0]
    axis=LineString(main['points']);base=LineString(stem['points'])
    shared=axis.intersection(base)
    assert isinstance(shared,Point)
    # End at the original surveyed crossing; the older portion south of
    # the stock parcel has a separate owner and remains untouched.
    missing=substring(base,0,base.project(shared))
    corridor=substring(axis,axis.project(Point(*main['points'][1])),axis.project(shared))
    assert missing.length>25 and corridor.length>25
    parts={};used=protected
    for tag,center,w in (('walk-10072537-new-leg',missing,stem['widthM']),('walk-5921487',corridor,main['widthM'])):
      part=ribbon(list(center.coords),w).intersection(clip).difference(used)
      assert not part.is_empty and part.area>30,tag
      parts[tag]=part;used=used.union(part)
    # The known crossing is angled. Close only the actual shared
    # vertex inside the two pavement halves; do not extend either axis.
    knee=shared.buffer(.70,quad_segs=12).difference(used)
    if knee.area>.001:parts['walk-exact-junction']=knee;used=used.union(knee)
    turfById={}
    for q in s['verges']:
      k=q['source']['id'];part=shape(q).intersection(clip).difference(used)
      if part.area<3:continue
      parts['verge-'+k]=part;used=used.union(part);turfById[k]=round(part.area,4)
    joins={'oldCourtPath':parts['walk-10072537-new-leg'].distance(oldForecourtPath),
           'originalCrossing':parts['walk-5921487'].distance(parts['walk-10072537-new-leg'].union(knee)),
           'oldLaneAnchor':parts['walk-5921487'].distance(oldAnchor)}
    if audit:
        print('lengths',missing.length,corridor.length,'wholeArchive',axis.length)
        print('parts',[(k,p.area,p.bounds) for k,p in parts.items()]);print('joins',joins)
        return {}
    assert len(turfById)>=3
    assert max(g.intersection(protected).area for g in parts.values())<1.e-7
    assert all(v<.002 for v in joins.values()), joins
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
    return dict(cells=cells,bounds=bounds,newAxisM=round(missing.length+corridor.length,4),
        actualCrossing=[round(c,8) for c in shared.coords[0]],
        verges=turfById,joins={k:round(v,6) for k,v in joins.items()})

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__);cli.add_argument('--check',action='store_true');cli.add_argument('--audit',action='store_true')
    args=cli.parse_args();result=main(args.audit)
    if not args.audit:
      out=json.dumps(result,separators=(',',':'),sort_keys=True)+'\n';dst=HERE/'generated.json'
      if args.check: assert dst.read_text(encoding='utf-8')==out
      else:dst.write_text(out,encoding='utf-8')
      print({k:v for k,v in result.items() if k!='cells'})
