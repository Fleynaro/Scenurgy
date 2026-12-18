"""Retain the witnessed south footway arm; no mapped line through a fence implies access."""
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
 same=next(q for q in outer['axes'] if q['src']==s['source'] and q['kind']=='walk')
 oldWalk=triangles(select(outer,'walk'),scope)
 nw=read(W/'northwest-public-branches/network.generated.json')
 sh=read(W/'shosseynaya-public-network/network.generated.json')
 court=read(W/'stroiteley-shared-court/ground.generated.json')
 sf=read(W/'stroiteley-outer-frontage/ground.generated.json')
 near_paving=unary_union([*(triangles(select(v,k),scope) for v in (nw,sh) for k in ('road','walk')),
  *(triangles(select(outer,k),scope) for k in ('lane','parking')),
  triangles((t for q in court['cells'].values() for c in q.get('footways',{}).values() for t in c),scope),
  triangles((t for c in sf['walk'].values() for t in c) if isinstance(sf['walk'],dict) else sf['walk'],scope)])
 verge=read(E/'north-stroiteley-streetfront/ground.generated.json')
 old_turf=unary_union([triangles(select(outer,'green'),scope),
  triangles((t for c in verge['cells'].values() for t in c.get('lawn',{}).get('top',[])),scope),
  triangles((t for q in court['cells'].values() for c in q.get('lawns',{}).values() for t in c),scope),
  triangles((t for c in sf['lawns'].values() for t in c) if isinstance(sf['lawns'],dict) else sf['lawns'],scope)])
 blocks=unary_union([shape(p).buffer(0) for p in s['footprints']]).intersection(scope)
 taken=unary_union([near_paving,oldWalk,old_turf,blocks])
 p0,p1=s['originalTrace']
 raw=LineString([p0,p1])
 boundary=Point(same['points'][0])
 end_gap=raw.distance(boundary)
 assert end_gap<.001,end_gap
 line=substring(raw,0,raw.project(boundary));assert 59<line.length<62
 path=ribbon(list(line.coords),1.65).difference(taken)
 assert path.geom_type=="Polygon" and path.area>96, (path.geom_type,path.area)
 joined=path.distance(oldWalk); assert joined<1e-7,joined
 # This opposite archive cap is not connected to the nearest other
 # courtyard edge. The distance is documented; no short guessed tie.
 south_gap=Point(p0).distance(near_paving)
 assert south_gap>.5,south_gap
 missing=line.difference(path.union(oldWalk).buffer(.003)).length
 assert missing<.003,missing
 parts={'south-walk':path};reserved=taken.union(path)
 for f in s['grass']:
  k=f['source']['id'];p=shape(f).buffer(0).difference(reserved)
  assert p.area>2,(k,p.area)
  parts['lawn-'+k]=p;reserved=reserved.union(p)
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
 return dict(cells=cells,bounds=bounds,stripM=round(line.length,4),lawnM2={k[5:]:round(p.area,4) for k,p in parts.items() if k.startswith('lawn-')},
  nativeReceiverGapM=round(joined,6),axisClipDiscrepancyM=round(end_gap,6),southGapM=round(south_gap,5),noNewAccess=True,uncoveredAxisM=round(missing,6),
  sourceCap=p0,receiver=list(line.coords)[-1])
if __name__=='__main__':
 cli=argparse.ArgumentParser(description=__doc__);cli.add_argument('--check',action='store_true');args=cli.parse_args()
 o=main();out=json.dumps(o,separators=(',',':'),sort_keys=True)+'\n';dst=HERE/'generated.json'
 if args.check:assert dst.read_text(encoding='utf-8')==out
 else:dst.write_text(out,encoding='utf-8')
 print({k:v for k,v in o.items() if k!='cells'})
