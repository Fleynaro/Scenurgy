"""Bake confirmed missing Krasavinskaya footway legs and two low curb runs."""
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
def baked(name,predicate=lambda k,x:True,unit=1000):
    cells=read(name)
    polys=[]
    for key,cell in cells['cells'].items():
        if key not in ('x9-z12','x10-z12'):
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
    clip=box(*s['trimBounds'])
    oldKras=baked('observed-shkolnaya-krasavinskaya-walk/generated.json')
    oldKrasPath=baked('observed-shkolnaya-krasavinskaya-walk/generated.json',lambda tag,_:tag.startswith('walk-'))
    oldKrasJoint=read('observed-shkolnaya-krasavinskaya-walk/generated.json')['actualCrossing']
    northRoad=baked('../15-21491-9901/krasavinskaya-west-gap/network.generated.json',unit=1)
    nwW=baked('../15-21491-9900/northwest-public-branches/network.generated.json',unit=1)
    footprints=unary_union([shape(q) for q in s['occupiedBuildings']])
    other=unary_union([baked(f) for f in ('observed-shkolnaya-court-spine/generated.json',
        'observed-shkolnaya-north-forecourt/generated.json','observed-shkolnaya-north-row/generated.json',
        'shkolnaya-observed-ground/generated.json','shkolnaya-observed-ground/frontage.generated.json')])
    protected=unary_union([footprints,oldKras,northRoad,nwW,other])
    main,stem=(s[k] for k in ('main','branch'))
    axis=LineString(main['points']);base=LineString(stem['points'])
    shared=axis.intersection(base)
    assert isinstance(shared,Point)
    roadAxis=base.intersection(LineString(s['street']['points']))
    assert isinstance(roadAxis,Point)
    central=substring(axis,axis.project(Point(*oldKrasJoint)),axis.project(shared))
    roadApproach=substring(base,base.project(shared),base.project(roadAxis))
    assert central.length>50 and roadApproach.length>10
    # Existing northwest package already owns the complete approach to
    # Krasavinskaya. Validate that coverage instead of duplicating a second
    # copy of the same sidewalk.
    assert roadApproach.difference(nwW.union(northRoad)).length<.001
    parts={};used=protected
    for tag,center,w in (('walk-10072537-center',central,main['widthM']),):
      part=ribbon(list(center.coords),w).intersection(clip).difference(used)
      assert not part.is_empty and part.area>1, (tag,part.area)
      parts[tag]=part;used=used.union(part)
    knee=shared.buffer(.70,quad_segs=12).difference(used)
    if knee.area>.001:parts['walk-exact-junction']=knee;used=used.union(knee)
    turfById={}
    for q in s['verges']:
      k=q['source']['id'];part=shape(q).intersection(clip).difference(used)
      if part.area<3:continue
      parts['verge-'+k]=part;used=used.union(part);turfById[k]=round(part.area,4)
    joins={'oldKrasPath':parts['walk-10072537-center'].distance(oldKrasPath),
           'originalCrossing':nwW.distance(parts['walk-10072537-center'].union(knee)),
           'oldDeck':nwW.distance(northRoad)}
    curbs={}
    for edge in s['curbRuns']:
      id=edge['sourceId'];q=next(q for q in s['verges'] if q['source']['id']==id)
      ring=q['coordinates'][0];i=edge['archiveEdge'];a,b=ring[i:i+2]
      original=LineString([a,b])
      dx=(b[0]-a[0])/original.length;dy=(b[1]-a[1])/original.length
      mid=original.interpolate(.5,normalized=True);inside=shape(q)
      n0=(-dy,dx)
      sn=1 if inside.covers(Point(mid.x+.04*n0[0],mid.y+.04*n0[1])) else -1
      n=(n0[0]*sn,n0[1]*sn)
      def p(f):
        q=original.interpolate(f,normalized=True)
        return (q.x+edge['insideM']*n[0],q.y+edge['insideM']*n[1])
      curbLine=LineString([p(f) for f in edge['along']]).intersection(parts['verge-'+id].buffer(-.056))
      if not curbLine.is_empty and curbLine.geom_type=='MultiLineString':
        curbLine=max(curbLine.geoms,key=lambda q:q.length)
      assert curbLine.geom_type=='LineString' and curbLine.length>=6, (id,curbLine)
      curbs[id]=(curbLine,edge['heightM'])
    if audit:
        print('lengths',central.length,roadApproach.length,shared,roadAxis)
        print('parts',[(k,p.area,p.bounds) for k,p in parts.items()]);print('joins',joins)
        print('curbs',[(k,q.length,list(q.coords)) for k,(q,_) in curbs.items()])
        return {}
    assert len(turfById)>=4
    assert max(g.intersection(protected).area for g in parts.values())<1.e-7
    assert all(v<.002 for v in joins.values()), joins
    assert all(ribbon(list(line.coords),.10).intersection(protected).area<1.e-7 for line,_ in curbs.values())
    cells={};bounds={};curbCells={}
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
    # A physical curb has one owner even if the body crosses a game
    # cell; advertise actual padded bounds rather than duplicating the detail.
    for id,(line,h) in curbs.items():
        mid=line.interpolate(.5,normalized=True)
        cell=f'x{math.floor(mid.x/96)}-z{math.floor(mid.y/96)}'
        a,b=line.coords[0],line.coords[-1]
        curbCells.setdefault(cell,[]).append({'sourceId':id,'heightM':h,
            'a':[round(v,4) for v in a],'b':[round(v,4) for v in b]})
        bb=line.bounds
        bounds[cell]=[f(bounds[cell][i],bb[i]+d) for i,(f,d) in enumerate(((min,-.051),(min,-.051),(max,.051),(max,.051)))]
    return dict(cells=cells,bounds=bounds,
        newAxisM=round(central.length,4),
        actualCrossing=[round(c,8) for c in shared.coords[0]],
        publishedRoadAxis=[round(c,8) for c in roadAxis.coords[0]],
        retainedEarlierApproachM=round(roadApproach.length,4),
        verges=turfById,joins={k:round(v,6) for k,v in joins.items()},curbCells=curbCells)

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__);cli.add_argument('--check',action='store_true');cli.add_argument('--audit',action='store_true')
    args=cli.parse_args();result=main(args.audit)
    if not args.audit:
      out=json.dumps(result,separators=(',',':'),sort_keys=True)+'\n';dst=HERE/'generated.json'
      if args.check: assert dst.read_text(encoding='utf-8')==out
      else:dst.write_text(out,encoding='utf-8')
      print({k:v for k,v in result.items() if k!='cells'})
