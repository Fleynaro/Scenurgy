"""Use only signed vegetation rings on the Shkolnaya crossing frontage."""
import argparse,json,math,runpy
from pathlib import Path
from shapely import unary_union
from shapely.geometry import shape,Polygon,box
HERE=Path(__file__).resolve().parent
COMMON=runpy.run_path(str(HERE.parent/'yablokova-public-advance'/'compile-public-advance.py'))
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8'))
geom=lambda q:shape({'type':q['type'],'coordinates':q['coords']})
ribbon,tris=COMMON['ribbon'],COMMON['tris']
def main():
 s=read(HERE/'source.json')
 previous=['yablokova-school-link/school-link.generated.json','artemyevskaya-source-link/generated.json','shkolnaya-public-footway-infill/generated.json']
 def serialized(lines):
  return [Polygon([(x/1000,z/1000) for x,z in t]) for t in lines]
 static=[]
 for f in previous:
  p=HERE.parent/f
  if not p.exists(): raise ValueError(f'No protected published paving layer {f}')
  saved=read(p)['cells']
  for c,v in saved.items():
   if c not in ['x10-z9','x10-z10','x11-z9','x11-z10']: continue
   for q in v.values():
    static.extend(serialized(q['tris'] if isinstance(q,dict) else q))
 crossing=read(HERE.parent/'observed-shkolnaya-crossing'/'generated.json')
 static.extend(t for k,q in crossing['triangles'].items() if not k.startswith('stripe-') for t in serialized(q))
 buildings=unary_union([geom(q) for q in s['protectedBuildings']])
 roads=unary_union([ribbon(q['coords'],1.75 if q['source']['id']=='1705034' else 5.2) for q in s['protectedApproachLines']])
 noGrass=unary_union([*static,buildings,roads])
 area=0;cells={};bounds={};dedupe=Polygon();kept={}
 for lot in s['patches']:
  name=lot['source']['id'];g=geom(lot).intersection(box(*s['streetCorridor'])).difference(noGrass.union(dedupe))
  assert g.area>4
  assert g.intersection(noGrass).area<1e-8
  kept[name]=round(g.area,4); area+=g.area;dedupe=dedupe.union(g)
  W,S,E,N=g.bounds
  for x in range(math.floor(W/96),math.floor(E/96)+1):
   for z in range(math.floor(S/96),math.floor(N/96)+1):
    q=tris(g.intersection(box(96*x,96*z,96*(x+1),96*(z+1))))
    if q:cells.setdefault(f'x{x}-z{z}',{})[name]=q
 for key,obj in cells.items():
  faces=[pt for q in obj.values() for tri in q for pt in tri]
  bounds[key]=[(f(p[j] for p in faces)+d)/1000 for f,d in ((min,-.3),(max,.3)) for j in (0,1)]
 return {'cells':cells,'bounds':bounds,'groundM2':round(area,4),'retainedById':kept}
if __name__=='__main__':
 cli=argparse.ArgumentParser(description=__doc__);cli.add_argument('--check',action='store_true')
 result=main();out=json.dumps(result,separators=(',',':'),sort_keys=True)+'\n';dst=HERE/'generated.json'
 if cli.parse_args().check: assert dst.read_text(encoding='utf-8')==out
 else:dst.write_text(out,encoding='utf-8')
 print(result['retainedById'],result['groundM2'],list(result['bounds']))
