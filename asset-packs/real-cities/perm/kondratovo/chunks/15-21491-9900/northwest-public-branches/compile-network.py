from pathlib import Path
import math,json,sys,itertools
from shapely import constrained_delaunay_triangles,get_parts
from shapely.geometry import LineString,Polygon,box
from shapely.ops import unary_union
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
data=[capture(i,fragments,width,kind) for i,fragments,width,kind in [
 ('8718334',[(*w,40),(*e,153),(*f,315)],6.7,'road'),
 ('12000225',[(*w,68),(*s,112)],6.7,'road'),
 ('16164318',[(*w,70),(*s,113)],6.7,'road'),
 ('20324949',[(*w,71)],6.7,'road'),
 ('17871305',[(*w,91)],1.65,'walk'),
 ('1147176',[(*w,93),(*e,260)],1.65,'walk'),
 ('18788041',[(*w,108)],1.65,'walk'),
 ('1798968',[(*w,114),(*s,193),(*e,269),(*f,504)],1.65,'walk'),
 ('6466675',[(*e,256)],1.65,'walk'),
 ('10383723',[(*e,265)],1.65,'walk'),
 ('14211994',[(*w,88),(*e,194),(*f,424)],1.65,'walk'),
 ('10372808',[(*w,89),(*e,253)],1.65,'walk'),
 ('18369895',[(*w,112),(*s,190)],1.65,'walk'),
 ('6353233',[(*e,250)],1.65,'walk'),
 ('2133418',[(*e,257)],1.65,'walk'),
 ('18383616',[(*w,107)],1.65,'walk'),
 ('14653110',[(*e,252)],1.65,'walk'),
 ('6348441',[(*e,233)],1.65,'walk'),
]]
existing_defs=[
 ('20180145',[(*s,109),(*w,49)],6.7,'existingRoad'),
 ('352128',[(*s,108),(*w,41)],6.7,'existingRoad'),
 ('3497149',[(*s,133),(*w,85)],6.7,'existingRoad'),
 ('11853544',[(*w,83)],6.7,'existingRoad'),
 ('5921273',[(*w,105)],1.65,'existingWalk'),
 ('5409942',[(*w,94)],1.65,'existingWalk'),
]
known=[capture(*row) for row in existing_defs]
# Complete only the missing signed eastern #185 fragment. The short connector
# crosses the native page gap from the endpoint rendered by the earlier owner.
extension=capture('20180145',[(*e,185)],6.7,'road')
extension['sourceId']=extension['id']
extension['id']='20180145:east'
last=known[0]['axes'][0][-1]
path=extension['axes'][0]
if math.dist(last,path[-1])<math.dist(last,path[0]):path.reverse()
assert math.dist(last,path[0])<.07
extension['axes']=[[last,*path]]
data.append(extension)
axes={p['id']:unary_union([LineString(a) for a in p['axes']]) for p in data+known}
links=[]
parents={p['id'] for p in known};todo={p['id'] for p in data}
while todo:
 found=set()
 for a in sorted(todo):
  b=min(parents,key=lambda k:(axes[a].distance(axes[k]),k))
  gap=axes[a].distance(axes[b])
  if gap<.17:links.append(dict(a=a,b=b,gapM=round(gap,4)));found.add(a)
 if not found: raise ValueError(f'No proven connection for {todo}')
 todo-=found;parents|=found
def ribbon(p):
 return unary_union([LineString(a).buffer(p['widthM']/2,cap_style='flat',join_style='mitre',mitre_limit=2) for a in p['axes']])
# At the external longitude boundary the existing east package clips its
# paving by a geographic half-plane rather than extending it past the owner.
# Clip the western surfaces there too; local T joins remain unduplicated.
edge=Polygon([en(p) for p in [(56.10,57.98),(56.1205,57.98),(56.1205,58.00),(56.10,58.00)]])
oldRoad=unary_union([ribbon(p) for p in known if p['kind']=='existingRoad'])
oldWalk=unary_union([ribbon(p) for p in known if p['kind']=='existingWalk'])
road=unary_union([ribbon(p) for p in data if p['kind']=='road']).intersection(edge).difference(oldRoad)
walk=unary_union([ribbon(p) for p in data if p['kind']=='walk']).intersection(edge).difference(road.union(oldRoad).union(oldWalk))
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
report=dict(paths=data,links=links,bounds=bounds,cells=cells,roadAreaM2=round(road.area,3),walkAreaM2=round(walk.area,3))
(here/'network.generated.json').write_text(json.dumps(report,separators=(',',':'))+'\n')
print([(p['id'],p['lengthM']) for p in data],'cells',len(cells),'tris',sum(len(t) for d in cells.values() for t in d.values()),'links',links)
