"""Use the northern Shkolnaya sidewalk and authentic lawn within this cell sector."""
import argparse,json,math,runpy
from pathlib import Path
from shapely import unary_union
from shapely.geometry import LineString,Polygon,Point,shape,box
HERE=Path(__file__).resolve().parent
COMMON=runpy.run_path(str(HERE.parent/'yablokova-public-advance'/'compile-public-advance.py'))
read=lambda p: json.loads(Path(p).read_text(encoding='utf-8'))
ribbon,tris=COMMON['ribbon'],COMMON['tris']
def polygons(es):
 # Ground records use [e,n] and old elevated landing tops [e,y,n] in mm.
 return [Polygon([(p[0]/1000,p[-1]/1000) for p in t]) for t in es]
def main():
 s=read(HERE/'source.json')
 a,b=s['sourceWalks'];p=LineString(a['points']);q=LineString(b['points']);junction=p.intersection(q)
 assert isinstance(junction,Point)
 # The source branch continues 1.279m past the real centreline crossing;
 # keep that cartographic overrun rather than snapping either source axis.
 branchOverrun=math.dist(junction.coords[0],b['points'][0])
 assert 1.27<branchOverrun<1.29
 guarded=unary_union([*[shape(z) for z in s['occupiedBuildings']],*[ribbon(z['points'],z['widthM']) for z in s['occupiedRoads']]])
 for f in ['observed-shkolnaya-court-connector/generated.json','shkolnaya-observed-ground/frontage.generated.json','shkolnaya-inner-passage/passage.generated.json','shkolnaya-east-exit/east-exit.generated.json','shkolnaya-public-footway-infill/generated.json']:
  old=read(HERE.parent/f)['cells'];known=[]
  for key,v in old.items():
   if key not in ['x9-z11','x10-z11','x9-z12','x10-z12']:continue
   for name,lot in v.items():
    if isinstance(lot,dict) and lot.get('kind') in ['turf','dirt']:continue
    known+=polygons(lot.get('tris',lot.get('top',[])) if isinstance(lot,dict) else lot)
  guarded=guarded.union(unary_union(known))
 parts={};claimed=guarded;metrics={}
 for r in [a,b]:
  key=r['source']['id'];line=LineString(r['points']);g=ribbon(r['points'],r['widthM']).difference(claimed)
  assert g.area>7, (key,g.area)
  parts[key]=g;claimed=claimed.union(g)
  metrics[key]={'lengthM':round(line.length,4),'visibleAreaM2':round(g.area,4)}
 jointZone=junction.buffer(.875,quad_segs=12)
 seam=jointZone.difference(claimed)
 assert jointZone.difference(claimed.union(seam)).area<1e-8
 if seam.area>.001:parts['shared-corner']=seam
 grass=shape(s['verge']).intersection(box(960,1120,1056,s['verge']['northLimit'])).difference(claimed.union(seam))
 # This small source island is outside the already published formal deck.
 # Do not depend on the mutable/rebaked base lawn, which itself masks these walks.
 assert grass.area>70
 parts['verge-'+s['verge']['source']['id']]=grass
 cells={};bounds={}
 for k,p in parts.items():
  assert p.intersection(guarded).area<1e-8, (k,p.intersection(guarded).area)
  W,S,E,N=p.bounds
  for x in range(math.floor(W/96),math.floor(E/96)+1):
   for z in range(math.floor(S/96),math.floor(N/96)+1):
    q=tris(p.intersection(box(96*x,96*z,96*(x+1),96*(z+1))))
    if q:cells.setdefault(f'x{x}-z{z}',{})[k]=q
 for key,obj in cells.items():
  vertices=[pt for q in obj.values() for tri in q for pt in tri]
  bounds[key]=[(f(p[j] for p in vertices)+d)/1000 for f,d in ((min,-.3),(max,.3)) for j in (0,1)]
 return {'cells':cells,'bounds':bounds,'grassedM2':round(grass.area,4),'walkM2':round(sum(v.area for k,v in parts.items() if not k.startswith('verge-')),4),'paths':metrics,'sourceJoin':[round(x,6) for x in junction.coords[0]],'jointGapM2':0,'branchOverrunM':round(branchOverrun,4)}
if __name__=='__main__':
 cli=argparse.ArgumentParser(description=__doc__);cli.add_argument('--check',action='store_true')
 result=main();out=json.dumps(result,separators=(',',':'),sort_keys=True)+'\n';dst=HERE/'generated.json'
 if cli.parse_args().check: assert dst.read_text(encoding='utf-8')==out
 else:dst.write_text(out,encoding='utf-8')
 print(result['paths'],result['walkM2'],result['grassedM2'],result['sourceJoin'],list(result['bounds']))
