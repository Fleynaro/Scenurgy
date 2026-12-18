"""Bake the surveyed, photographed market-side Krasavinskaya courtyard."""

import argparse,json,math,runpy
from pathlib import Path
from shapely import unary_union
from shapely.geometry import LineString,Polygon,shape,Point,box

HERE=Path(__file__).resolve().parent
S=HERE.parent
W=S.parent/'15-21491-9900'
SW=S.parent/'15-21491-9901'
def read(p):return json.loads(Path(p).read_text(encoding='utf-8'))
ribbon,tris=(lambda q:(q['ribbon'],q['tris']))(runpy.run_path(str(S/'yablokova-public-advance'/'compile-public-advance.py')))

def ground(path,scope,units=1000):
    """Read only explicitly named rendered surfaces, not archival centerline suggestions."""
    src=read(path)['cells']
    squares=set(f'x{x}-z{z}' for x in range(math.floor(scope.bounds[0]/96),math.floor(scope.bounds[2]/96)+1)
                for z in range(math.floor(scope.bounds[1]/96),math.floor(scope.bounds[3]/96)+1))
    out=[]
    def visit(a):
        if isinstance(a,dict):
            for k,v in a.items():
                if k not in ('bottom','sides'):visit(v)
        elif isinstance(a,list):
            if (len(a)==3 and all(isinstance(p,list) and len(p) in (2,3) and all(isinstance(c,(int,float)) for c in p) for p in a)):
                tri=Polygon([(p[0]/units,p[-1]/units) for p in a])
                if tri.is_valid and tri.area>1e-8 and tri.intersects(scope):out.append(tri)
            else:
                for p in a:visit(p)
    for k,c in src.items():
        if k in squares: visit(c)
    return unary_union(out).intersection(scope)

def main(audit=False):
    s=read(HERE/'source.json');scope=box(*s['scope'])
    previous=unary_union([ground(S/f,scope) for f in (
      'observed-shkolnaya-court-connector/generated.json',
      'observed-shkolnaya-court-spine/generated.json',
      'observed-shkolnaya-north-forecourt/generated.json',
      'observed-shkolnaya-north-row/generated.json',
      'shkolnaya-observed-ground/generated.json',
      'shkolnaya-observed-ground/frontage.generated.json',
      'shkolnaya-inner-passage/passage.generated.json',
      'shkolnaya-east-exit/east-exit.generated.json',
      'shkolnaya-public-footway-infill/generated.json',
      'observed-krasavinskaya-central-court/generated.json',
      'observed-krasavinskaya-south-hedge/generated.json',
      'observed-shkolnaya-krasavinskaya-walk/generated.json')]+[
        ground(SW/'krasavinskaya-west-gap/network.generated.json',scope,1),
        ground(W/'northwest-public-branches/network.generated.json',scope,1)])
    blocks=unary_union([shape(q).buffer(0) for q in s['blocks']])
    excluded=previous.union(blocks)
    area={};axis={};walkCover={}
    used=excluded
    paths=[s['spine'],*s['walks']]
    for q in paths:
        k=q['source']['id'];line=LineString(q['coordinates']).intersection(scope);axis[k]=line
        whole=ribbon(q['coordinates'],q['widthM']).intersection(scope)
        geom=whole.difference(used)
        walkCover[k]=whole.intersection(used.union(geom))
        if geom.area>1:
          area['walk-'+k]=geom
          used=used.union(geom)
    for q in s['lawns']:
        k=q['source']['id'];g=shape(q).buffer(0).intersection(scope).difference(used)
        if g.area>.50:area['lawn-'+k]=g;used=used.union(g)
    targets={'14616861':['10464437','10509143','2137828','2137844'],
             '10509143':['10464437','2137844'],'2137828':['10464437','2137844']}
    # On a few source junctions the centreline endpoints are centimetres
    # apart. Testing the joined path surface, not altering its source
    # points, avoids inventing new connections.
    gaps={a+'-'+b:round(walkCover[a].distance(walkCover[b]),6) for a,items in targets.items() for b in items}
    surfaces=unary_union([p for k,p in area.items() if k.startswith('walk-')])
    full=previous.union(surfaces)
    missing={k:round(p.difference(full.buffer(.003)).length,5) for k,p in axis.items()}
    new={k:round(p.length-p.intersection(previous).length,5) for k,p in axis.items()}
    added={k:round(p.area,5) for k,p in area.items()}
    if audit:
        print('old',previous.area,'walk',new,'gaps',gaps,'missing',missing,'surfaces',added)
        return
    assert max(gaps.values())<.002,gaps
    assert max(missing.values())<.05,missing
    assert all(not k.startswith('walk-') for k in area),added  # The sidewalks were already correctly drawn.
    assert 145<sum(added.values())<175,added
    assert all(p.intersection(excluded).area<1e-7 for p in area.values())
    cells={};bounds={}
    for k,p in area.items():
        a,b,A,B=p.bounds
        for x in range(math.floor(a/96),math.floor(A/96)+1):
          for z in range(math.floor(b/96),math.floor(B/96)+1):
            ts=tris(p.intersection(box(96*x,96*z,96*(x+1),96*(z+1))))
            if ts:cells.setdefault(f'x{x}-z{z}',{})[k]=ts
    for cell,ps in cells.items():
      pts=[q for faces in ps.values() for tri in faces for q in tri]
      bounds[cell]=[(f(p[j] for p in pts)+d)/1000 for f,d in ((min,-.3),(max,.3)) for j in (0,1)]
    paved=unary_union([ground(S/f,scope) for f in (
      'observed-shkolnaya-court-connector/generated.json',
      'shkolnaya-inner-passage/passage.generated.json',
      'shkolnaya-east-exit/east-exit.generated.json')])
    support={q['source']['id']:shape(q).buffer(0) for q in s['lawns']}
    fixtures={}
    for k,q in s['fixtures'].items():
      x,z=q['at'];r=q['reach'];foot=Point(x,z).buffer(r)
      assert support[q['sourceLawn']].covers(foot),(k,support[q['sourceLawn']].boundary.distance(Point(x,z)))
      assert foot.intersection(paved.union(blocks)).area<1e-7,(k,foot.intersection(paved.union(blocks)).area)
      assert all(foot.distance(Point(a['at']).buffer(a['reach']))>.1 for a in fixtures.values()),k
      owner=f'x{math.floor(x/96)}-z{math.floor(z/96)}'
      fixtures[k]=dict(**q,owner=owner)
      a,b,A,B=bounds.get(owner,[x-r,z-r,x+r,z+r]);bounds[owner]=[min(a,x-r),min(b,z-r),max(A,x+r),max(B,z+r)]
    return dict(cells=cells,bounds=bounds,retainedWalks=[q['source']['id'] for q in paths],lawnM2=added,fixtures=fixtures,
                surfaceGapsM=gaps,uncoveredAxisM=missing,noNewAccess=True)

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--check',action='store_true');cli.add_argument('--audit',action='store_true');args=cli.parse_args()
    o=main(args.audit)
    if not args.audit:
      out=json.dumps(o,separators=(',',':'),sort_keys=True)+'\n';dst=HERE/'generated.json'
      if args.check:assert dst.read_text(encoding='utf-8')==out
      else:dst.write_text(out,encoding='utf-8')
      print({k:v for k,v in o.items() if k!='cells'})
