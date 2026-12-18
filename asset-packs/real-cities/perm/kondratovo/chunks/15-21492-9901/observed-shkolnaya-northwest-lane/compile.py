"""Use only the visibly archived northwestern lane and its two exterior paths."""
import argparse,json,math,runpy
from pathlib import Path
from shapely import unary_union
from shapely.geometry import LineString,Polygon,shape,Point,box
HERE=Path(__file__).resolve().parent
COMMON=runpy.run_path(str(HERE.parent/'yablokova-public-advance'/'compile-public-advance.py'))
read=lambda p: json.loads(p.read_text(encoding='utf-8'))
ribbon,tris=COMMON['ribbon'],COMMON['tris']
def polygons(es):
 return [Polygon([(v[0]/1000,v[-1]/1000) for v in t]) for t in es]
def main():
 s=read(HERE/'source.json')
 r=s['lane'];a,b=s['sourceWalks'];axis=LineString(r['points'])
 assert a['points'][-1]==r['points'][0]
 lateral=axis.distance(Point(b['points'][-1]))
 assert lateral<.025
 noPave=unary_union([*[shape(z) for z in s['occupiedBuildings']],*[ribbon(z['points'],z['widthM']) for z in s['occupiedRoads']]])
 for f in ['observed-shkolnaya-north-row/generated.json','observed-shkolnaya-court-connector/generated.json','shkolnaya-observed-ground/frontage.generated.json',
           'shkolnaya-inner-passage/passage.generated.json','shkolnaya-east-exit/east-exit.generated.json','shkolnaya-public-footway-infill/generated.json']:
  old=read(HERE.parent/f)['cells'];known=[]
  for key,v in old.items():
   if key not in ['x9-z11','x10-z11','x9-z12','x10-z12']:continue
   for name,lot in v.items():
    if name.startswith('verge-') or isinstance(lot,dict) and lot.get('kind') in ['turf','dirt']:continue
    known+=polygons(lot.get('tris',lot.get('top',[])) if isinstance(lot,dict) else lot)
  noPave=noPave.union(unary_union(known))
 raw=ribbon(r['points'],r['widthM']);drive=raw.difference(noPave)
 assert drive.area>200
 parts={'lane-'+r['source']['id']:drive};claim=drive.union(noPave);pathMetrics={}
 for q in s['sourceWalks']:
  name=q['source']['id'];line=LineString(q['points']);g=ribbon(q['points'],q['widthM']).difference(claim)
  assert g.area>.25
  assert g.distance(drive)<.002
  parts['walk-'+name]=g;claim=claim.union(g)
  pathMetrics[name]={'axisM':round(line.length,4),'visibleAreaM2':round(g.area,4),'roadJointGapM':round(g.distance(drive),6)}
 cells={};bounds={}
 for k,p in parts.items():
  assert p.intersection(noPave).area<1e-8, (k,p.intersection(noPave).area)
  W,S,E,N=p.bounds
  for x in range(math.floor(W/96),math.floor(E/96)+1):
   for z in range(math.floor(S/96),math.floor(N/96)+1):
    q=tris(p.intersection(box(96*x,96*z,96*(x+1),96*(z+1))))
    if q:cells.setdefault(f'x{x}-z{z}',{})[k]=q
 for key,obj in cells.items():
  vertices=[pt for q in obj.values() for tri in q for pt in tri]
  bounds[key]=[(f(p[j] for p in vertices)+d)/1000 for f,d in ((min,-.3),(max,.3)) for j in (0,1)]
 return {'cells':cells,'bounds':bounds,'roadLengthM':round(axis.length,4),'roadM2':round(drive.area,4),
   'sourceRoadId':r['source']['id'],'walks':pathMetrics,'westJoin':r['points'][0],'otherEndpointLateralM':round(lateral,6),'overlapExistingM2':0}
if __name__=='__main__':
 cli=argparse.ArgumentParser(description=__doc__);cli.add_argument('--check',action='store_true')
 result=main();out=json.dumps(result,separators=(',',':'),sort_keys=True)+'\n';dst=HERE/'generated.json'
 if cli.parse_args().check: assert dst.read_text(encoding='utf-8')==out
 else:dst.write_text(out,encoding='utf-8')
 print(result['sourceRoadId'],result['roadLengthM'],result['roadM2'],result['walks'],list(result['bounds']))
