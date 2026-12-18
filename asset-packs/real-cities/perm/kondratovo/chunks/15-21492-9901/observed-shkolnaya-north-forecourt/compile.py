"""Bake the missing surveyed north Shkolnaya footway and same-ID page seam."""
import argparse,json,math,runpy
from pathlib import Path
from shapely import unary_union
from shapely.geometry import LineString,Polygon,shape,Point,box
from shapely.ops import substring

HERE=Path(__file__).resolve().parent
COMMON=runpy.run_path(str(HERE.parent/'yablokova-public-advance'/'compile-public-advance.py'))
ribbon,tris,extend=COMMON['ribbon'],COMMON['tris'],COMMON['extend']
def read(p):
    return json.loads((HERE.parent/p).read_text(encoding='utf-8'))
def baked(name,predicate=lambda k,x:True):
    cells=read(name)
    polys=[]
    for key,cell in cells['cells'].items():
        if key not in ('x9-z11','x9-z12','x10-z11','x10-z12'):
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
    connector=baked('observed-shkolnaya-court-connector/generated.json')
    oldWest=baked('shkolnaya-public-footway-infill/generated.json')
    previousWalk=read('observed-shkolnaya-court-connector/generated.json')['sourceJoins'][0]
    footprints=unary_union([shape(q) for q in s['occupiedBuildings']])
    other=unary_union([baked(f) for f in ('observed-shkolnaya-court-spine/generated.json',
        'observed-shkolnaya-north-row/generated.json','observed-shkolnaya-northwest-lane/generated.json',
        'shkolnaya-observed-ground/generated.json','shkolnaya-observed-ground/frontage.generated.json',
        'shkolnaya-inner-passage/passage.generated.json','shkolnaya-east-exit/east-exit.generated.json',
        'observed-shkolnaya-west-street-run/generated.json')])
    protected=unary_union([footprints,connector,oldWest,other])
    fore,linkE,linkW=(s[k] for k in ('longForecourt','tileLinkEast','tileLinkWest'))
    assert fore['points'][0]==linkE['points'][0]
    foreLine=LineString(fore['points'])
    fore=substring(foreLine,0,foreLine.project(Point(*previousWalk)))
    east,west,seam,trim=extend(linkE['points'],linkW['points'],linkE['widthM'])
    assert fore.length>78
    receiver=s['westReceiver']
    assert receiver['points'][-1]==linkW['points'][-1]
    receiverLine=LineString(receiver['points'])
    known=[
      ('walk-10464437',ribbon(list(fore.coords),s['longForecourt']['widthM'])),
      ('walk-10072537-east',east),('walk-10072537-west',west),('walk-10072537-seam',seam),
      ('walk-18383616-receiver',ribbon(receiver['points'],receiver['widthM'])),
    ]
    parts={};used=protected
    for tag,raw in known:
      part=raw.intersection(clip).difference(used)
      assert not part.is_empty and part.area>0,tag
      parts[tag]=part;used=used.union(part)
    turfById={}
    for q in s['verges']:
      k=q['source']['id'];part=shape(q).intersection(clip).difference(used)
      if part.area<3:continue
      parts['verge-'+k]=part;used=used.union(part);turfById[k]=round(part.area,4)
    joins={'oldEastPath':parts['walk-10464437'].distance(connector),
           'originalKnee':parts['walk-10464437'].distance(parts['walk-10072537-east']),
           'sameTileSeamEast':parts['walk-10072537-east'].distance(parts['walk-10072537-seam']),
           'sameTileSeamWest':parts['walk-10072537-west'].distance(parts['walk-10072537-seam']),
           'westReceiver':parts['walk-10072537-west'].distance(parts['walk-18383616-receiver']),
           'oldWestPath':parts['walk-18383616-receiver'].distance(oldWest)}
    if audit:
      print('lengths',fore.length,LineString(linkE['points']).length,LineString(linkW['points']).length,trim)
      print('parts',[(k,p.area,p.bounds) for k,p in parts.items()]);print('joins',joins)
      print('fore loss axis',fore.length-fore.intersection(parts['walk-10464437'].union(connector)).length)
      print('receiver added axis',receiverLine.intersection(parts['walk-18383616-receiver']).length)
      return {}
    assert len(turfById)>=2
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
    return dict(cells=cells,bounds=bounds,
        newAxisM=round(fore.length+LineString(linkE['points']).length+LineString(linkW['points']).length+receiverLine.intersection(parts['walk-18383616-receiver']).length,4),
        oldEastJoint=previousWalk,originalKnee=linkE['points'][0],sourceTileGapM=round(trim,6),verges=turfById,
        oldWestJoint=linkW['points'][-1],joins={k:round(v,6) for k,v in joins.items()})

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__);cli.add_argument('--check',action='store_true');cli.add_argument('--audit',action='store_true')
    args=cli.parse_args();result=main(args.audit)
    if not args.audit:
      out=json.dumps(result,separators=(',',':'),sort_keys=True)+'\n';dst=HERE/'generated.json'
      if args.check: assert dst.read_text(encoding='utf-8')==out
      else:dst.write_text(out,encoding='utf-8')
      print({k:v for k,v in result.items() if k!='cells'})
