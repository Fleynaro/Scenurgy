"""Bring in genuine courtyard sidewalk arms without inventing access or routes."""
import argparse,json,math,runpy
from pathlib import Path
from shapely import unary_union
from shapely.geometry import LineString,Polygon,Point,shape,box
from shapely.ops import substring
HERE=Path(__file__).resolve().parent
COMMON=runpy.run_path(str(HERE.parent/'yablokova-public-advance'/'compile-public-advance.py'))
read=lambda p: json.loads(Path(p).read_text(encoding='utf-8'))
ribbon,tris=COMMON['ribbon'],COMMON['tris']
def main():
 s=read(HERE/'source.json')
 long,east,inner=s['sourceWalks']
 main=LineString(long['points']);short=LineString(east['points']);thru=LineString(inner['points'])
 first=main.intersection(thru);second=main.intersection(short)
 assert isinstance(first,Point) and isinstance(second,Point)
 assert list(second.coords)[0]==tuple(long['points'][1])==tuple(east['points'][2])
 # Begin at the actual crossing of the two source centre lines. The rest of
 # the long northwest arm is not inferred or required by this group.
 core=substring(main,main.project(first),main.length)
 keep=[(long['source']['id'],core,long['widthM']),(east['source']['id'],short,east['widthM']),(inner['source']['id'],thru,inner['widthM'])]
 occupied=unary_union([*[shape(q) for q in s['existingBuildings']],*[ribbon(q['points'],q['widthM']) for q in s['existingRoads']]])
 for f in ['artemyevskaya-source-link/generated.json','yablokova-school-link/school-link.generated.json','yablokova-middle-link/generated.json','shkolnaya-public-footway-infill/generated.json','shkolnaya-inner-passage/passage.generated.json','shkolnaya-east-exit/east-exit.generated.json','yablokova-observed-courtyard/courtyard.generated.json']:
  old=read(HERE.parent/f)['cells'];known=[]
  for key,v in old.items():
   if key not in ['x9-z11','x10-z11','x9-z12','x10-z12']:continue
   for name,lot in v.items():
    if isinstance(lot,dict) and lot.get('kind') not in [None,'walk','footway','path','road']:continue
    for t in (lot['tris'] if isinstance(lot,dict) else lot):
     known.append(Polygon([(x/1000,z/1000) for x,z in t]))
  occupied=occupied.union(unary_union(known))
 parts={};claimed=occupied;metrics={}
 for key,line,w in keep:
  a=ribbon(list(line.coords),w).difference(claimed)
  assert a.area>10, (key,a.area)
  metrics[key]={'lengthM':round(line.length,4),'visibleAreaM2':round(a.area,4)}
  parts[key]=a;claimed=claimed.union(a)
 # A pavement junction, not a way to enter an adjacent building or cross
 # an unmapped barrier. Close only the archives' two common coordinates.
 shared=unary_union([q.buffer(.875,quad_segs=12) for q in [first,second]])
 seam=shared.difference(claimed)
 if seam.area>.001:parts['shared-corners']=seam
 assert shared.difference(claimed.union(seam)).area<1e-8
 cells={};bounds={}
 for k,p in parts.items():
  assert p.intersection(occupied).area<1e-8, (k,p.intersection(occupied).area)
  W,S,E,N=p.bounds
  for x in range(math.floor(W/96),math.floor(E/96)+1):
   for z in range(math.floor(S/96),math.floor(N/96)+1):
    q=tris(p.intersection(box(96*x,96*z,96*(x+1),96*(z+1))))
    if q:cells.setdefault(f'x{x}-z{z}',{})[k]=q
 for key,obj in cells.items():
  vertices=[pt for q in obj.values() for tri in q for pt in tri]
  bounds[key]=[(f(p[j] for p in vertices)+d)/1000 for f,d in ((min,-.3),(max,.3)) for j in (0,1)]
 return {'cells':cells,'bounds':bounds,'groundM2':round(sum(g.area for g in parts.values()),4),'paths':metrics,'sourceJoins':[[round(x,6) for x in q.coords[0]] for q in [first,second]],'overlapExistingM2':0,'jointGapM2':0}
if __name__=='__main__':
 cli=argparse.ArgumentParser(description=__doc__);cli.add_argument('--check',action='store_true')
 result=main();out=json.dumps(result,separators=(',',':'),sort_keys=True)+'\n';dst=HERE/'generated.json'
 if cli.parse_args().check: assert dst.read_text(encoding='utf-8')==out
 else:dst.write_text(out,encoding='utf-8')
 print(result['paths'],result['groundM2'],result['sourceJoins'],list(result['bounds']))
