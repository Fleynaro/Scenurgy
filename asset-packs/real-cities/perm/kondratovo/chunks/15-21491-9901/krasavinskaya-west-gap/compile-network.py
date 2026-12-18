from pathlib import Path
import math,json,sys,itertools
from shapely import constrained_delaunay_triangles,get_parts
from shapely.geometry import LineString,MultiPoint,Point,Polygon,box
from shapely.ops import snap,unary_union
here=Path(__file__).parent
pages={(x,y):json.loads((Path(sys.argv[1])/f'{x}-{y}.json').read_text(encoding='utf-8-sig')) for x,y in itertools.product((21491,21492),(9900,9901))}
def ecef(lon,lat):
 lo,la=map(math.radians,(lon,lat));s=math.sin(la);c=math.cos(la)
 n=6378137/math.sqrt(1-.0066943799901413165*s*s)
 return n*c*math.cos(lo),n*c*math.sin(lo),n*(1-.0066943799901413165)*s
origin=ecef(56.103061,57.977484)
lo,la=map(math.radians,(56.103061,57.977484))
def en(pt):
 dx,dy,dz=[v-o for v,o in zip(ecef(*pt),origin)]
 return -math.sin(lo)*dx+math.cos(lo)*dy,-math.sin(la)*(math.cos(lo)*dx+math.sin(lo)*dy)+math.cos(la)*dz
def rr(p):return [round(float(c),3) for c in p]
frame=box(56.10850,57.98775,56.12050,57.99239)
def capture(id,indexPairs,width,kind):
 original=[];lines=[]
 for x,y,index in indexPairs:
  d=pages[x,y]
  r=next(i for i in d['features'] if i['source']['index']==index and i['source']['id']==id and i['source']['layer']=='road')
  original.append(dict(tile=r['source']['tile'],index=index,sha256=d['source']['vectorSha256']))
  g=LineString(r['geometry']['coordinates']).intersection(frame)
  for line in get_parts(g):
   if line.geom_type=='LineString':
    lines.append([en(p) for p in line.coords])
 assert lines
 # Each named fragment remains independent unless a sub-decimetre same-ID
 # cap actually matches, so a detached authored segment cannot become a path.
 while len(lines)>1:
  m,i,j,u,v=min((math.dist(a[u],b[v]),i,j,u,v) for i,a in enumerate(lines) for j,b in enumerate(lines) if i<j for u,v in itertools.product([0,-1],repeat=2))
  if m>=.10:break
  a,b=lines[i],lines[j]
  lines[i]=(a if u==-1 else a[::-1])+(b if v==0 else b[::-1])
  del lines[j]
 return dict(id=id,widthM=width,original=original,axes=[[rr(p) for p in a] for a in lines],lengthM=round(sum(LineString(a).length for a in lines),3),kind=kind)
w=(21491,9900);s=(21491,9901);e=(21492,9900);f=(21492,9901)
data=[capture('20345640',[(*s,107),(*f,317),(*e,154)],6.7,'road')]
ne=[[1031.53207,1290.94077],[1031.53422,1282.60895]]
path=data[0]['axes'][0];assert len(data[0]['axes'])==1
known=[capture('8718334',[(*w,40),(*e,153),(*f,315)],6.7,'existingRoad'),
       capture('352128',[(*s,108),(*w,41)],6.7,'existingRoad')]
axes={r['id']:unary_union([LineString(a) for a in r['axes']]) for r in data+known}
links=[dict(a='20345640',b=r['id'],gapM=round(axes['20345640'].distance(axes[r['id']]),4)) for r in known]
assert max(l['gapM'] for l in links)<.30
start,end=path[-2:]
dx,dz=[v-u for u,v in zip(start,end)]
size=math.hypot(dx,dz)
# Restore the ribbon cross section after clipping by the geographic meridian.
# This helper cap is never rendered east of the recorded NE ownership edge.
cap=[end[0]+5*dx/size,end[1]+5*dz/size]
edge=Polygon([en(p) for p in [(56.10,57.98),(56.1205,57.98),(56.1205,58.00),(56.10,58.00)]])
ribbon=LineString([*path,cap]).buffer(3.35,cap_style='flat',join_style='mitre',mitre_limit=2)
old=unary_union([axes[r['id']].buffer(3.35,cap_style='flat',join_style='mitre',mitre_limit=2) for r in known])
assert all(old.intersection(ribbon).area>5 for r in known)
road=snap(ribbon.intersection(edge).difference(old),MultiPoint(ne),.015)
assert all(road.boundary.distance(Point(q))<.002 for q in ne)
walk=Polygon()
whole=road.union(walk);bounds={};cells={}
x,z,X,Z=whole.bounds
for i in range(math.floor(x/96),math.floor(X/96)+1):
 for j in range(math.floor(z/96),math.floor(Z/96)+1):
  window=box(i*96,j*96,(i+1)*96,(j+1)*96);patches={}
  for k,g in [('road',road),('walk',walk)]:
   patch=g.intersection(window)
   if patch.area<=0:continue
   tris=[[rr(p) for p in list(t.exterior.coords)[:3]] for t in get_parts(constrained_delaunay_triangles(patch))]
   patches[k]=[r for r in tris if len(set(map(tuple,r)))==3]
  if not patches:continue
  name=f'x{i}-z{j}';bounds[name]=rr(whole.intersection(window).bounds);cells[name]=patches
report=dict(paths=data,links=links,nativeJoinedCap=ne,bounds=bounds,cells=cells,roadAreaM2=round(road.area,3),walkAreaM2=round(walk.area,3))
(here/'network.generated.json').write_text(json.dumps(report,separators=(',',':'))+'\n')
print([(p['id'],p['lengthM']) for p in data],'cells',len(cells),'tris',sum(len(t) for d in cells.values() for t in d.values()),'links',links)
