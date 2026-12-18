"""Bake exact signed footprints and the two real north-edge public approach courses."""
import argparse,json,math,runpy
from pathlib import Path
from shapely import unary_union
from shapely.geometry import LineString,Polygon,shape,Point,box
from shapely.geometry.polygon import orient

HERE=Path(__file__).resolve().parent
RECIPE=HERE.parent.parent/'15-21492-9901'
R=runpy.run_path(str(RECIPE/'yablokova-public-advance'/'compile-public-advance.py'))
ribbon,tris=R['ribbon'],R['tris']
def read(p):return json.loads(Path(p).read_text(encoding='utf-8'))
def baked(rows,region,unit=1):
 return unary_union([p for t in rows if (p:=Polygon([(q[0]/unit,q[-1]/unit) for q in t])).is_valid and p.intersects(region)]).intersection(region)
def flatten(m):return (t for ts in m.values() for t in ts)
def main():
 s=read(HERE/'source.json');r=box(*s['extents'])
 old=read(HERE.parent/'northeast-mulyanka-outer/source.json')
 registry=read(HERE.parent/'../15-21491-9900/northwest-source-housing/housing.generated.json')['groups']
 fork=read(HERE.parent/'../15-21492-9899/northeast-yablokova-north-fork/generated.json')
 boundary=HERE.parent/'northeast-mulyanka-boundary-extension'
 oldRoad=unary_union([baked((t for c in old['cells'].values() for t in c.get('lane',[])),r),
  *[baked(flatten(read(boundary/name)['road']),r,1000) for name in ('generated.json','corridor.generated.json')],
  baked(flatten(read(HERE.parent/'northeast-nifantova-connector/source.json')['cells']),r),
  baked((t for c in fork['cells'].values() for t in c.get('road',[])),r,1000)])
 oldWalk=unary_union([baked((t for c in old['cells'].values() for t in c.get('walk',[])),r),
  baked((t for c in fork['cells'].values() for t in c.get('walk',[])),r,1000)])
 oldOther=baked((t for c in old['cells'].values() for n in ('parking','green') for t in c.get(n,[])),r)
 houseMask=unary_union([shape(p).buffer(0) for p in s['neighborFootprints']]).intersection(r)
 groups={};chosen=[]
 # Each of these eight source owners is an uncut, complete archive part.
 # Orient polygon rings, triangulate original top, and never extrude a plan-only record.
 for p in s['groupSource']:
  src=p['source'];k=src['id'];g=shape(p);height=p['height']
  assert k not in old['groups'] and k not in registry and k not in fork['houses']
  assert g.geom_type=='Polygon' and g.is_valid and g.area>2 and r.contains(g) and 2<height<=6
  assert not any(a.intersection(g).area>1e-7 for a in chosen);chosen.append(g)
  e,n,E,N=g.bounds;q=orient(g,1);walls=[]
  for ring in [q.exterior,*q.interiors]:
   for a,b in zip(ring.coords,list(ring.coords)[1:]):
    if math.dist(a,b)>.001:walls.append([0,height,*a,*b])
  ts=tris(g)
  area=sum(Polygon([(a/1000,b/1000) for a,b in t]).area for t in ts)
  assert abs(area-g.area)<.035,(k,g.area,area)
  groups[k]={'bounds':[e,n,E,N],'owner':f'x{math.floor((e+E)/192)}-z{math.floor((n+N)/192)}','walls':walls,
    'tops':[[height,*[v/1000 for p in t for v in p]] for t in ts],'plans':[],
    'source':[[src['tile'],src['index'],src['partId'],height]]}
 axis={q['id']:LineString(q['points']) for q in s['axes']}
 occupied=unary_union([oldRoad,oldWalk,oldOther,houseMask])
 used=occupied;walks={}
 for q in s['axes']:
  k=q['id'];w=ribbon(q['points'],q['widthM']).difference(used)
  assert w.area>12,(k,w.area)
  walks[k]=w;used=used.union(w)
 contacts={
  'new-main-at-existing-5382617':walks['5382617'].distance(oldWalk),
  '9560139-at-published-road':walks['9560139'].distance(oldRoad),
  '1192180-west':walks['1192180'].distance(walks['9560139']),
  '1192180-east':walks['1192180'].distance(walks['5382617']),
  '17871306-north':walks['17871306'].intersection(Point(axis['17871306'].coords[0]).buffer(3)).distance(walks['9560139']),
  '17871306-south':walks['17871306'].intersection(Point(axis['17871306'].coords[-1]).buffer(3)).distance(walks['9560139']),
 }
 assert all(v<.002 for v in contacts.values()),contacts
 assert math.dist(*s['archiveSeam'])<.04
 assert all(a.intersection(occupied).area<1e-6 for a in walks.values())
 area=unary_union(list(walks.values()))
 assert all(a.difference(area.union(oldWalk).union(oldRoad).buffer(.003)).length<.022 for a in axis.values())
 cells={};bounds={}
 for k,p in walks.items():
  e,n,E,N=p.bounds
  for x in range(math.floor(e/96),math.floor(E/96)+1):
   for z in range(math.floor(n/96),math.floor(N/96)+1):
    ts=tris(p.intersection(box(96*x,96*z,96*(x+1),96*(z+1))))
    if ts:cells.setdefault(f'x{x}-z{z}',{})[k]=ts
 for cell,ps in cells.items():
  pts=[q for triangles in ps.values() for t in triangles for q in t]
  bounds[cell]=[(f(p[j] for p in pts)+d)/1000 for f,d in ((min,-.3),(max,.3)) for j in (0,1)]
 return dict(cells=cells,bounds=bounds,groups=groups,
  pathMeters={k:round(p.length,4) for k,p in axis.items()},routeM2=round(area.area,4),
  archiveSeamM=round(math.dist(*s['archiveSeam']),5),contactsM={k:round(v,5) for k,v in contacts.items()})
if __name__=='__main__':
 cli=argparse.ArgumentParser(description=__doc__);cli.add_argument('--check',action='store_true');args=cli.parse_args()
 o=main();out=json.dumps(o,separators=(',',':'),sort_keys=True)+'\n';dst=HERE/'generated.json'
 if args.check:assert dst.read_text(encoding='utf-8')==out
 else:dst.write_text(out,encoding='utf-8')
 print({k:v for k,v in o.items() if k not in ('groups','cells')},list(o['groups']))
