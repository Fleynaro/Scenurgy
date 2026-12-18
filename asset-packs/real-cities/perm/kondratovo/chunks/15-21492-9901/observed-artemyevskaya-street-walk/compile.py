"""Use only two publicly visible sidewalk axes, at their real archived joint."""
import argparse,json,math,runpy
from pathlib import Path
from shapely import unary_union
from shapely.geometry import LineString,Polygon,Point,shape,box
HERE=Path(__file__).resolve().parent
COMMON=runpy.run_path(str(HERE.parent/'yablokova-public-advance'/'compile-public-advance.py'))
read=lambda p: json.loads(Path(p).read_text(encoding='utf-8'))
ribbon,tris=COMMON['ribbon'],COMMON['tris']
def main():
 s=read(HERE/'source.json')
 a,b=s['walks']; assert a['points'][-1]==b['points'][0]==s['join']
 old=unary_union([*[shape(q) for q in s['occupiedRings']],*[ribbon(q['points'],q['widthM']) for q in s['occupiedRoads']]])
 for f in ['yablokova-public-advance/public-advance.generated.json','yablokova-school-link/school-link.generated.json','artemyevskaya-source-link/generated.json']:
  d=read(HERE.parent/f)['cells']
  p=unary_union([Polygon([(x/1000,z/1000) for x,z in t])
    for key,v in d.items() if key in ['x10-z8','x10-z9'] for lot in v.values()
    for t in (lot['tris'] if isinstance(lot,dict) else lot)])
  old=old.union(p)

 parts={};claimed=old
 for q in s['walks']:
  name=q['source']['id'];g=ribbon(q['points'],q['widthM']).difference(claimed)
  assert g.area>5
  parts[name]=g;claimed=claimed.union(g)
 # Both axes have an exact shared endpoint; a 0.875m pavement corner only
 # fills the split segment caps, never a new axis, driveway or crossing.
 corner=Point(s['join']).buffer(.875,quad_segs=12)
 seam=corner.difference(claimed)
 if seam.area>.001:parts['shared-corner']=seam
 assert corner.difference(claimed.union(seam)).area<1e-8
 cells={};bounds={}
 for name,g in parts.items():
  assert g.intersection(old).area<1e-8
  W,S,E,N=g.bounds
  for x in range(math.floor(W/96),math.floor(E/96)+1):
   for z in range(math.floor(S/96),math.floor(N/96)+1):
    q=tris(g.intersection(box(96*x,96*z,96*(x+1),96*(z+1))))
    if q:cells.setdefault(f'x{x}-z{z}',{})[name]=q
 for key,obj in cells.items():
  faces=[pt for q in obj.values() for tri in q for pt in tri]
  bounds[key]=[(f(p[j] for p in faces)+d)/1000 for f,d in ((min,-.3),(max,.3)) for j in (0,1)]
 return {'cells':cells,'bounds':bounds,'groundM2':round(sum(g.area for g in parts.values()),4),
   'sourceLengthsM':{q['source']['id']:round(LineString(q['points']).length,4) for q in s['walks']},
   'jointGapM2':round(corner.difference(claimed.union(seam)).area,8)}
if __name__=='__main__':
 cli=argparse.ArgumentParser(description=__doc__);cli.add_argument('--check',action='store_true')
 result=main();out=json.dumps(result,separators=(',',':'),sort_keys=True)+'\n';dst=HERE/'generated.json'
 if cli.parse_args().check: assert dst.read_text(encoding='utf-8')==out
 else:dst.write_text(out,encoding='utf-8')
 print(result['sourceLengthsM'],result['groundM2'],list(result['bounds']))
