"""Bake signed inner-court walks and lawns without moving buildings or pads."""
import argparse,json,math,runpy
from pathlib import Path
from shapely import unary_union
from shapely.geometry import LineString,Polygon,shape,Point,box
from shapely.ops import substring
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
 s=read(HERE/'source.json');scope=box(*s['extents'])
 outer=read(E/'northeast-mulyanka-outer/source.json')
 nw=read(W/'northwest-public-branches/network.generated.json')
 sh=read(W/'shosseynaya-public-network/network.generated.json')
 court=read(W/'stroiteley-shared-court/ground.generated.json')
 sf=read(W/'stroiteley-outer-frontage/ground.generated.json')
 south=read(E/'observed-krasavinskaya-walk-lawn/generated.json')
 verge=read(E/'north-stroiteley-streetfront/ground.generated.json')
 old_paving=unary_union([*(triangles(select(v,k),scope) for v in (nw,sh) for k in ('road','walk')),
  *(triangles(select(outer,k),scope) for k in ('lane','parking','walk')),
  triangles((t for q in court['cells'].values() for c in q.get('footways',{}).values() for t in c),scope),
  triangles(sf['walk'],scope),triangles(select(south,'south-walk'),scope,1000)])
 old_turf=unary_union([triangles(select(outer,'green'),scope),
  triangles((t for c in verge['cells'].values() for t in c.get('lawn',{}).get('top',[])),scope),
  triangles((t for q in court['cells'].values() for c in q.get('lawns',{}).values() for t in c),scope),
  triangles((t for c in sf['lawns'].values() for t in c),scope),
  triangles((t for c in south['cells'].values() for k,v in c.items() if k.startswith('lawn-') for t in v),scope,1000)])
 blocks=unary_union([shape(p).buffer(0) for p in s['blocks']]).intersection(scope)
 taken=unary_union([old_paving,old_turf,blocks])
 # The west return is clipped to the two already emitted fragments of
 # the same signed path, not extended along a guessed straight segment.
 retained_return=[q['points'] for q in outer['axes'] if q['src']['id']=='14653108']
 assert len(retained_return)==2
 anchors=[Point(retained_return[0][-1]),Point(retained_return[1][0])]
 raw_return=LineString(s['courtReturn']['points'])
 offsets=[raw_return.project(p) for p in anchors]
 assert max(raw_return.distance(p) for p in anchors)<.001
 whole_return=dict(s['courtReturn'],points=list(substring(raw_return,*offsets).coords))
 axes=[whole_return,*s['walks']]
 paths={}; new_cover=taken
 for f in axes:
  k=f['id'];p=ribbon(f['points'],f['widthM']).difference(new_cover)
  assert p.area>4,(k,p.area)
  paths[k]=p;new_cover=new_cover.union(p)
 joins={
  'court-to-retained':paths['6348440'].distance(old_paving),
  'lower-branch-to-court':paths['10499967'].distance(paths['6348440']),
   'lower-branch-to-return':paths['10499967'].distance(paths['14653108']),
  'short-link-to-return':paths['18811718'].distance(paths['14653108']),
  'west-return-first-cap':paths['14653108'].intersection(anchors[0].buffer(3)).distance(old_paving),
  'west-return-last-cap':paths['14653108'].intersection(anchors[1].buffer(3)).distance(old_paving),
  'short-link-to-court':paths['18811718'].distance(paths['6348440']),
 }
 assert max(joins.values())<.001,joins
 keep=unary_union([old_paving,*paths.values()])
 miss={f['id']:round(LineString(f['points']).difference(keep.buffer(.003)).length,5) for f in axes}
 # If the historical trace reaches grass or a wall the unsupported part
 # cannot be claimed as rebuilt. Keep and report any such residual exactly.
 assert max(miss.values())<1.0,miss
 area={}
 for f in s['lawns']:
  k=f['source']['id'];p=shape(f).buffer(0).difference(new_cover)
  if p.area<=2e-6:continue
  area[k]=p;new_cover=new_cover.union(p)
 parts={**{'walk-'+k:p for k,p in paths.items()},**{'lawn-'+k:p for k,p in area.items()}}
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
 return dict(cells=cells,bounds=bounds,pathsM={f['id']:round(LineString(f['points']).length,5) for f in axes},
  lawnM2={k:round(p.area,4) for k,p in area.items()},returnCaps=[list(p.coords)[0] for p in anchors],joinsM={k:round(v,5) for k,v in joins.items()},uncoveredAxisM=miss,noNewAccess=True)
if __name__=='__main__':
 cli=argparse.ArgumentParser(description=__doc__);cli.add_argument('--check',action='store_true');args=cli.parse_args()
 o=main();out=json.dumps(o,separators=(',',':'),sort_keys=True)+'\n';dst=HERE/'generated.json'
 if args.check:assert dst.read_text(encoding='utf-8')==out
 else:dst.write_text(out,encoding='utf-8')
 print({k:v for k,v in o.items() if k!='cells'})
