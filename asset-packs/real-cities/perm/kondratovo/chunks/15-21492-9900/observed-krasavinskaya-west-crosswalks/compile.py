"""Bake three signed, observed cross-links between two existing west walks."""
import argparse,json,math,runpy
from pathlib import Path
from shapely import unary_union
from shapely.geometry import LineString,Polygon,shape,Point,box

HERE=Path(__file__).resolve().parent
W=HERE.parent.parent/'15-21491-9900'
E=HERE.parent
OLD=HERE.parent.parent/'15-21492-9901'
def read(p):return json.loads(Path(p).read_text(encoding='utf-8'))
ribbon,tris=(lambda q:(q['ribbon'],q['tris']))(runpy.run_path(str(OLD/'yablokova-public-advance'/'compile-public-advance.py')))
def triangles(rows,area,unit=1):
 return unary_union([p for t in rows if (p:=Polygon([(q[0]/unit,q[-1]/unit) for q in t])).is_valid and p.area>1e-8 and p.intersects(area)]).intersection(area)
def select(raw,key):return (t for c in raw['cells'].values() for t in c.get(key,[]))
def main():
 s=read(HERE/'source.json');scope=box(*s['scope'])
 outer=read(E/'northeast-mulyanka-outer/source.json')
 nw=read(W/'northwest-public-branches/network.generated.json')
 sh=read(W/'shosseynaya-public-network/network.generated.json')
 court=read(W/'stroiteley-shared-court/ground.generated.json')
 west=read(E/'observed-krasavinskaya-west-court/generated.json')
 verge=read(E/'north-stroiteley-streetfront/ground.generated.json')
 existing_walks=triangles(select(nw,'walk'),scope)
 existing_walk_axes={p['id']:unary_union([LineString(a) for a in p['axes']]) for p in nw['paths'] if p['kind']=='walk' and p['id'] in ('10372808','14653110')}
 assert len(existing_walk_axes)==2
 misc=unary_union([*(triangles(select(nw,k),scope) for k in ('road',)),*(triangles(select(sh,k),scope) for k in ('road','walk')),
  *(triangles(select(outer,k),scope) for k in ('lane','parking','walk')),
  triangles((t for q in court['cells'].values() for c in q.get('footways',{}).values() for t in c),scope),
  triangles((t for c in west['cells'].values() for k,v in c.items() if not k.startswith('verge-') for t in v),scope,1000)])
 grass=unary_union([triangles(select(outer,'green'),scope),
  triangles((t for c in verge['cells'].values() for t in c.get('lawn',{}).get('top',[])),scope),
  triangles((t for q in court['cells'].values() for c in q.get('lawns',{}).values() for t in c),scope),
  triangles((t for c in west['cells'].values() for k,v in c.items() if k.startswith('verge-') for t in v),scope,1000)])
 blocks=unary_union([shape(p).buffer(0) for p in s['blocks']]).intersection(scope)
 taken=unary_union([existing_walks,misc,grass,blocks]);covered=taken;parts={};joins={};axes={}
 for f in s['walks']:
  k=f['id'];p=ribbon(f['points'],f['widthM']).difference(covered);line=LineString(f['points'])
  assert p.area>4,(k,p.area)
  parts['walk-'+k]=p;covered=covered.union(p);axes[k]=round(line.length,5)
  for label,a in [('start',f['points'][0]),('end',f['points'][-1])]:
   t=Point(a);near=min(existing_walk_axes,key=lambda n:t.distance(existing_walk_axes[n]));d=t.distance(existing_walk_axes[near])
   assert d<.65,(k,label,near,d)
   local=t.buffer(2);g=p.intersection(local).distance(existing_walks.intersection(local))
   assert g<1e-7,(k,label,near,g)
   joins[k+'-'+label]=dict(target=near,surfaceGapM=round(g,6),axisOffsetM=round(d,5))
 assert all(len({joins[id+'-'+e]['target'] for e in ('start','end')})==2 for id in axes)
 joined=unary_union([existing_walks,misc,*parts.values()])
 missing={f['id']:round(LineString(f['points']).difference(joined.buffer(.003)).length,5) for f in s['walks']}
 assert max(missing.values())<.025,missing
 turf=shape(s['lawn']).buffer(0).difference(covered)
 assert turf.area>12,turf.area
 parts['lawn-'+s['lawn']['source']['id']]=turf
 assert max(p.intersection(taken).area for p in parts.values())<1e-7
 cells={};bounds={}
 for k,p in parts.items():
  a,b,A,B=p.bounds
  for x in range(math.floor(a/96),math.floor(A/96)+1):
   for z in range(math.floor(b/96),math.floor(B/96)+1):
    ts=tris(p.intersection(box(96*x,96*z,96*(x+1),96*(z+1))))
    if ts:cells.setdefault(f'x{x}-z{z}',{})[k]=ts
 for cell,ps in cells.items():
  pts=[q for faces in ps.values() for tri in faces for q in tri]
  bounds[cell]=[(f(p[j] for p in pts)+d)/1000 for f,d in ((min,-.3),(max,.3)) for j in (0,1)]
 return dict(cells=cells,bounds=bounds,pathM=axes,joins=joins,uncoveredAxisM=missing,lawnM2=round(turf.area,5),noNewAccess=True)
if __name__=='__main__':
 cli=argparse.ArgumentParser(description=__doc__);cli.add_argument('--check',action='store_true');args=cli.parse_args()
 o=main();out=json.dumps(o,separators=(',',':'),sort_keys=True)+'\n';dst=HERE/'generated.json'
 if args.check:assert dst.read_text(encoding='utf-8')==out
 else:dst.write_text(out,encoding='utf-8')
 print({k:v for k,v in o.items() if k!='cells'})
