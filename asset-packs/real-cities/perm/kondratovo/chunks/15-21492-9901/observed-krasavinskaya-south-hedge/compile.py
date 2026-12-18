"""Retain the witnessed hedge only on three signed lawn ribbons."""
import argparse,json,math,runpy
from pathlib import Path
from shapely import unary_union
from shapely.geometry import LineString,Polygon,shape,Point,box

HERE=Path(__file__).resolve().parent
S=HERE.parent
W=S.parent/'15-21491-9900'
SW=S.parent/'15-21491-9901'
def read(p):return json.loads(Path(p).read_text(encoding='utf-8'))
tris=runpy.run_path(str(S/'yablokova-public-advance'/'compile-public-advance.py'))['tris']
def triangles(rows,area,unit=1):
 return unary_union([p for t in rows if (p:=Polygon([(q[0]/unit,q[-1]/unit) for q in t])).is_valid and p.area>1e-8 and p.intersects(area)]).intersection(area)
def select(raw,key):return (t for c in raw['cells'].values() for t in c.get(key,[]))
def main():
 s=read(HERE/'source.json');scope=box(*s['scope'])
 nw=read(W/'northwest-public-branches/network.generated.json')
 gap=read(SW/'krasavinskaya-west-gap/network.generated.json')
 central=read(S/'observed-krasavinskaya-central-court/generated.json')
 south=read(S/'observed-shkolnaya-krasavinskaya-walk/generated.json')
 court=read(S/'shkolnaya-observed-ground/generated.json')
 collected=lambda base,fn:(tri for c in base['cells'].values() for name,part in c.items() if fn(name) for tri in part)
 paved=unary_union([*(triangles(select(w,k),scope) for w in (nw,gap) for k in ('road','walk')),
  triangles(collected(south,lambda k:k.startswith('walk-')),scope,1000),
  triangles(collected(central,lambda k:k.startswith('walk-')),scope,1000)])
 existing_ground=unary_union([triangles(collected(south,lambda k:k.startswith('verge-')),scope,1000),
  triangles(collected(central,lambda k:k.startswith('verge-')),scope,1000),triangles(collected(court,lambda _:True),scope,1000)])
 blocks=unary_union([shape(p).buffer(0) for p in s['blocks']]).intersection(scope)
 forbidden=unary_union([paved,blocks]);parts={};planted={};new_faces={}
 for j,f in enumerate(s['rows']):
  id=f['id'];exact=shape(dict(type='Polygon',coordinates=f['coords'])).buffer(0);perimeter=exact.difference(forbidden)
  axis=LineString(f['axis']);support=perimeter.intersection(existing_ground) if f['alreadyDrawn'] else perimeter
  if not f['alreadyDrawn']:
   patch=perimeter.difference(existing_ground)
   assert patch.area>70 and patch.intersection(forbidden).area<1e-7,(id,patch.area)
   parts[id]=patch;new_faces[id]=round(patch.area,5)
  count=math.floor(axis.length/2.39);off=(axis.length-(count-1)*2.39)*.5
  for i in range(count):
   out=axis.interpolate(off+i*2.39+.20*math.sin(1.91*(i+13*j)))
   # Keep the entire conservative canopy envelope off paths/walls and
   # on its own supporting lawn, including grid-cell overlaps.
   x,z=out.x,out.y
   prov=Point(x,z)
   if not support.covers(prov): continue
   clear=support.boundary.distance(prov)
   radius=min(1.20,(clear-.16)/1.23)
   if radius<.74:continue
   height=1.54+.77*(.5+.5*math.sin(i*2.17+j*.94))
   r=round(radius,3);xx=round(x,4);zz=round(z,4)
   reach=1.23*r+.12
   assert support.covers(Point(xx,zz).buffer(reach)),(id,i,reach,clear)
   assert forbidden.distance(Point(xx,zz))>=reach-1e-4
   owner=f'x{math.floor(xx/96)}-z{math.floor(zz/96)}'
   key=f'{id}-{i:02d}'
   planted[key]=dict(owner=owner,id=id,at=[xx,zz],r=r,h=round(height,3),seed=i+j*41,reach=round(reach,5),clearanceM=round(clear,5))
 assert len(planted)>=26,len(planted)
 cells={};bounds={}
 def expand(cell,a,b,A,B):
  t=bounds.get(cell)
  bounds[cell]=[min(a,t[0]),min(b,t[1]),max(A,t[2]),max(B,t[3])] if t else [a,b,A,B]
 for k,p in parts.items():
  a,b,A,B=p.bounds
  for x in range(math.floor(a/96),math.floor(A/96)+1):
   for z in range(math.floor(b/96),math.floor(B/96)+1):
    ts=tris(p.intersection(box(96*x,96*z,96*(x+1),96*(z+1))))
    if ts:
     cell=f'x{x}-z{z}';cells.setdefault(cell,{})[k]=ts;q=[u for f in ts for u in f]
     expand(cell,min(u[0] for u in q)/1000-.001,min(u[1] for u in q)/1000-.001,max(u[0] for u in q)/1000+.001,max(u[1] for u in q)/1000+.001)
 for e in planted.values():
  x,z=e['at'];r=e['reach'];expand(e['owner'],x-r,z-r,x+r,z+r)
 return dict(cells=cells,bounds=bounds,plant=planted,newM2=new_faces,retained=[r['id'] for r in s['rows'] if r['alreadyDrawn']],
  hedgeBands=len(s['rows']),noNewAccess=True)
if __name__=='__main__':
 cli=argparse.ArgumentParser(description=__doc__);cli.add_argument('--check',action='store_true');args=cli.parse_args()
 o=main();out=json.dumps(o,separators=(',',':'),sort_keys=True)+'\n';dst=HERE/'generated.json'
 if args.check:assert dst.read_text(encoding='utf-8')==out
 else:dst.write_text(out,encoding='utf-8')
 print({k:v for k,v in o.items() if k not in ('cells','plant')},'plants',len(o['plant']))
