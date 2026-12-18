"""Bake connected north Krasavinskaya street, park and approach coverage."""
import argparse,json,math,runpy
from pathlib import Path
from shapely import unary_union
from shapely.geometry import LineString,Polygon,shape,Point,box

HERE=Path(__file__).resolve().parent
W=HERE.parent.parent/'15-21491-9900'
E=HERE.parent
OLD=HERE.parent.parent/'15-21492-9901'
R=runpy.run_path(str(OLD/'yablokova-public-advance'/'compile-public-advance.py'))
ribbon,tris=R['ribbon'],R['tris']
def read(p):return json.loads(Path(p).read_text(encoding='utf-8'))
def triangles(rows,area,unit=1):
 return unary_union([p for t in rows if (p:=Polygon([(q[0]/unit,q[-1]/unit) for q in t])).is_valid and p.area>1e-8 and p.intersects(area)]).intersection(area)
def select(raw,key):return (t for c in raw['cells'].values() for t in c.get(key,[]))
def main():
 s=read(HERE/'source.json');scope=box(*s['extents'])
 nw=read(W/'northwest-public-branches/network.generated.json');sh=read(W/'shosseynaya-public-network/network.generated.json')
 nf=read(E/'northeast-nifantova-connector/source.json')
 oldRoad=unary_union([triangles(select(nw,'road'),scope),triangles(select(sh,'road'),scope),triangles((t for c in nf['cells'].values() for t in c),scope)])
 park=triangles((t for c in read(W/'stroiteley-archived-park-walk/walk.generated.json')['cells'].values() for t in c),scope)
 court=read(W/'stroiteley-shared-court/ground.generated.json')
 oldWalk=unary_union([park,triangles(select(nw,'walk'),scope),triangles(select(sh,'walk'),scope),
   triangles((t for q in court['cells'].values() for c in q.get('footways',{}).values() for t in c),scope)])
 verge=read(E/'north-stroiteley-streetfront/ground.generated.json')
 oldLawn=triangles((t for c in verge['cells'].values() for t in c.get('lawn',{}).get('top',[])),scope)
 oldFence=triangles((t for c in verge['cells'].values() for k,v in c.items() if k!='lawn' for t in v['top']),scope)
 footprints=unary_union([shape(p).buffer(0) for p in s['footprints']]).intersection(scope)
 occupied=unary_union([oldRoad,oldWalk,oldLawn,oldFence,footprints]);used=occupied
 road={};walk={};grass={}
 for c in s['writtenRoads']:
  k=c['id'];g=ribbon(c['points'],c['widthM']).difference(used)
  assert not g.is_empty and g.area>50
  road[k]=g;used=used.union(g)
 for c in s['walks']:
  k=c['id'];g=ribbon(c['points'],c['widthM']).difference(used)
  if g.area>.003:
   walk[k]=g;used=used.union(g)
 for c in s['fieldPatches']:
  k=c['source']['id'];g=shape(c).buffer(0).difference(used)
  assert not g.is_empty and g.area>4
  grass[k]=g;used=used.union(g)
 k='15275246';p=next(x['points'] for x in s['writtenRoads'] if x['id']==k)
 south=Point(p[0]);north=Point(p[-1]);
 joins={'western-drive-cover':oldRoad.distance(road['7055675']),
  'eastern-drive-cover':oldRoad.distance(road['2799948']),
  'park-link':park.distance(road['7055675'].union(walk.get('17825728',Polygon()))),
  'pedestrian-west':walk['9514239'].distance(road['7055675']),
  'pedestrian-east':walk['9514239'].distance(road['2799948']),
  'road-south':oldRoad.intersection(south.buffer(8)).distance(road[k]),
  'road-east':oldRoad.intersection(north.buffer(8)).distance(road[k]),
 }
 assert all(v<.002 for v in joins.values()),joins
 # Verify no part penetrates a real building or existing layer; explicitly
 # report any source centerline covered by retained at-grade grass.
 assert all(g.intersection(occupied).area<1e-7 for g in [*road.values(),*walk.values(),*grass.values()])
 network=unary_union([oldRoad,oldWalk,*road.values(),*walk.values()])
 uncovered={q['id']:round(LineString(q['points']).difference(network.buffer(.003)).length,4) for q in [*s['writtenRoads'],*s['walks']]}
 assert max(uncovered.values())<.025,uncovered
 parts={**{'road-'+k:g for k,g in road.items()},**{'walk-'+k:g for k,g in walk.items()},**{'verge-'+k:g for k,g in grass.items()}}
 cells={};bounds={}
 for k,p in parts.items():
  a,b,A,B=p.bounds
  for x in range(math.floor(a/96),math.floor(A/96)+1):
   for z in range(math.floor(b/96),math.floor(B/96)+1):
    ts=tris(p.intersection(box(96*x,96*z,96*(x+1),96*(z+1))))
    if ts:cells.setdefault(f'x{x}-z{z}',{})[k]=ts
 for cell,ps in cells.items():
  pts=[q for triangles in ps.values() for t in triangles for q in t]
  bounds[cell]=[(f(p[j] for p in pts)+d)/1000 for f,d in ((min,-.3),(max,.3)) for j in (0,1)]
 return dict(cells=cells,bounds=bounds,uncoveredAxisM=uncovered,parkMouthReused='17825728' not in walk,
  pathM={q['id']:round(LineString(q['points']).length,4) for q in s['walks']},
  roadM={q['id']:round(LineString(q['points']).length,4) for q in s['writtenRoads']},
  lawnM2={k:round(p.area,4) for k,p in grass.items()},
  joinsM={k:round(v,5) for k,v in joins.items()},archiveGapM=round(max(math.dist(*p) for p in s['seams']),5))
if __name__=='__main__':
 cli=argparse.ArgumentParser(description=__doc__);cli.add_argument('--check',action='store_true');args=cli.parse_args()
 o=main();out=json.dumps(o,separators=(',',':'),sort_keys=True)+'\n';dst=HERE/'generated.json'
 if args.check:assert dst.read_text(encoding='utf-8')==out
 else:dst.write_text(out,encoding='utf-8')
 print({k:v for k,v in o.items() if k!='cells'})
