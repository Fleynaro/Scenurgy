import argparse,json,sys,runpy,math
from pathlib import Path
from collections import defaultdict
from shapely.geometry import shape, LineString, Point, box, Polygon
from shapely.ops import transform,substring,unary_union
from shapely import constrained_delaunay_triangles
root=Path('asset-packs/real-cities/perm/kondratovo')
lib=runpy.run_path(str(root/'area/capture-area.py'))
enu,encode=lib['enu'],lib['encode_polygon']
def write(p,x):
 p.parent.mkdir(parents=True,exist_ok=True);p.write_text(x,encoding='utf8')
def js(v):return json.dumps(v,separators=(',',':'),ensure_ascii=False)
def cell(x,z):return 'x'+str(math.floor(x/96))+'-z'+str(math.floor(z/96))
def xyz(p):return [round(float(v),5) for v in p]
def tiles():
 for x in [21490,21489]:yield json.loads((source_directory/('exp-'+str(x)+'-9902.json')).read_text('utf8'))
parser=argparse.ArgumentParser(description='Regenerate just the west Dalnyaya rough corridor from two sanitized MapToGame HTTP pages. Run from repository root.');parser.add_argument('source_directory',type=Path);source_directory=parser.parse_args().source_directory
ts=list(tiles());oldTile=json.loads((root/'chunks/15-21490-9902/archive-inventory.json').read_text())
old=next(v for v in oldTile['streets'] if v['id']=='12000272')['lines'][0]
start=Point(old[0][0]/100,old[0][1]/100)
rr=[next(v for v in t['features'] if v['source']['id']=='12000272' and v['source']['layer']=='road') for t in ts]
for t,r in zip(ts,rr):
 lab=next(z for z in t['features'] if z['source']['id']=='7172' and z['source']['layer']=='road_label')
 assert lab['geometry']==r['geometry'] and r['properties']['fc']==7
li=[LineString(list(transform(enu,shape(r['geometry'])).coords)[::-1]) for r in rr]
cut=li[0].project(start);assert start.distance(li[0])<.015
east=substring(li[0],cut,li[0].length);sn=list(east.coords);sn[0]=start.coords[0];west=list(li[1].coords)
gap=Point(sn[-1]).distance(Point(west[0]));assert gap<.06
axis=LineString(sn+west)
def cap(a,b,p):
 dx,dz=b[0]-a[0],b[1]-a[1];r=3.25/math.hypot(dx,dz)
 return [(p[0]+s*dz*r,p[1]-s*dx*r) for s in (-1,1)]
# Join physical page caps, do not treat a 4cm east-west encoding gap as a road bend.
foot=unary_union([LineString(line).buffer(3.25,cap_style='flat',join_style='mitre') for line in (sn,west)]+[Polygon(cap(sn[-2],sn[-1],sn[-1])+cap(west[0],west[1],west[0])[::-1]).convex_hull])
home=root/'chunks/15-21490-9902/second-dalnyaya-west'
others=json.loads((root/'area/owners.json').read_text())
groups=defaultdict(list)
for t in ts:
 for f in t['features']:
  s=f['source'];g=f['geometry']
  if s['layer']=='building' and g and s['id'] not in others:
   groups[s['id']].append((s,f['properties'],transform(enu,shape(g))))
items=[];bounds={};patches={}
def bound(cid,bb):
 w,s,e,n=bb; prev=bounds.get(cid,[w,s,e,n]);bounds[cid]=[round(float(r),3) for r in [min(prev[0],w),min(prev[1],s),max(prev[2],e),max(prev[3],n)]]
for gid,group in sorted(groups.items()):
 allg=unary_union([g for _,_,g in group]);cx,cz=allg.centroid.coords[0]
 if cx>start.x or allg.distance(axis)>36 or allg.area<4:continue
 if not any(props.get('ft_type_name') in ['urban-residential','urban-structure'] for s,props,g in group):continue
 ps=defaultdict(list)
 for s,props,g in group:ps[s['partId']].append((s,props,g))
 owner=max(group,key=lambda v:v[2].area)[0]['tile'];bn=allg.bounds;cid=cell((bn[0]+bn[2])/2,(bn[1]+bn[3])/2);parts=[];fragments=[]
 for pid,bits in sorted(ps.items()):
  hs={float(p['height']) for _,p,_ in bits if p.get('height') and float(p['height'])>0}
  height=next(iter(hs)) if len(hs)==1 else None
  polys=[]
  for s,p,g in bits:
   fragments.append([s['tile'],s['index'],s['partId']])
   for v in lib['geoms'](g,'Polygon'):
    if v.area>.15:polys.append(encode(v))
  if polys:parts.append(dict(id=pid,h=height,polys=polys))
 if not parts:continue
 info=dict(id=gid,parts=parts); category=next((p['ft_type_name'] for _,p,_ in group if p.get('ft_type_name')=='urban-residential'),'urban-structure')
 # Each owner remains independently replaceable. Original clip fragments remain intact.
 fn=root/'chunks'/owner.replace('/','-')/'second-dalnyaya-west'/('g'+gid+'.ts')
 write(fn,'import {roughOwner} from "../../../construction/rough-owner";\nexport const g'+gid+'=roughOwner('+js(info)+' as const,{type:"'+category+'",suppressBays:true},"'+owner+'");\n')
 items.append(dict(id=gid,owner=owner,cell=cid,fragments=fragments,heights=[p['h'] for p in parts],kind=category));bound(cid,bn)
for x in range(math.floor(foot.bounds[0]/96),math.floor(foot.bounds[2]/96)+1):
 for z in range(math.floor(foot.bounds[1]/96),math.floor(foot.bounds[3]/96)+1):
  pg=foot.intersection(box(96*x,96*z,96*(x+1),96*(z+1)))
  if pg.area<.001:continue
  cid=cell(96*x+1,96*z+1);patches[cid]=[[[round(X*1000),round(Z*1000)] for X,Z in list(tri.exterior.coords)[:3]] for tri in constrained_delaunay_triangles(pg).geoms];bound(cid,pg.bounds)
receipt=dict(name='2-я Дальняя улица',road='12000272',label='7172',frame=ts[0]['frame']['id'],pages=[[t['tile'],r['source']['index'],t['source']['vectorSha256']] for t,r in zip(ts,rr)],roadPoints=[xyz(p) for p in axis.coords],roadWidthM=6.5,roadLengthM=round(axis.length,3),sourcePageGapM=round(gap,5),oldConnectionCm=old[0],bounds=bounds,owners=items,triangles=patches)
write(home/'source.json',js(receipt)+'\n')
index=''.join('import {g'+v['id']+'} from "'+('./' if v['owner'].endswith('/21490/9902') else '../../15-21489-9902/second-dalnyaya-west/')+'g'+v['id']+'";\n' for v in items)
write(home/'houses.ts',index+'export const secondDalnyayaHouses={'+','.join('"'+v['id']+'":g'+v['id'] for v in items)+'};\n')
print('LENGTH',axis.length,'start/end',axis.coords[0],axis.coords[-1],len(items),'measured',sum(any(h is not None for h in v['heights']) for v in items),'cells',list(bounds),'pagegap',gap)
