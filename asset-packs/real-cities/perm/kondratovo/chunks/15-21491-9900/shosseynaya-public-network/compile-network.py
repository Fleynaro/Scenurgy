from pathlib import Path
import math,json,sys,itertools
from shapely import constrained_delaunay_triangles,get_parts
from shapely.geometry import LineString,Point,box
from shapely.ops import substring,unary_union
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
 axis=lines[0]
 if len(lines)>1:
  # File cap separation is not a real road gap. Join only matching source ID endpoints,
  # retaining both original coordinates and refusing a wider geographic gap.
  assert len(lines)==2
  b=lines[1];m,i,j=min((math.dist(axis[oi],b[oj]),oi,oj) for oi,oj in itertools.product([0,-1],repeat=2))
  assert m<.10,(id,m)
  axis=(axis if i==-1 else axis[::-1])+(b if j==0 else b[::-1])
 return dict(id=id,widthM=width,original=original,axis=[rr(p) for p in axis],lengthM=round(LineString(axis).length,3),kind=kind)
w=(21491,9900);s=(21491,9901)
data=[capture(i,fragments,width,kind) for i,fragments,width,kind in [
 ('3497149',[(*s,133),(*w,85)],6.7,'road'),
 ('11855555',[(*s,132),(*w,84)],6.7,'road'),
 ('11853544',[(*w,83)],6.7,'road'),
 ('5921273',[(*w,105)],1.65,'walk'),
 ('5409942',[(*w,94)],1.65,'walk'),
 ('1218613',[(*s,179)],1.65,'walk'),
]]
known=capture('20180145',[(*s,109),(*w,49)],6.7,'existing')
axes={p['id']:LineString(p['axis']) for p in data+[known]}
links=[]
for i,j in [('3497149','11855555'),('11855555','11853544'),('5921273','3497149'),('5921273','20180145'),('5409942','3497149'),('1218613','3497149')]:
 gap=axes[i].distance(axes[j]);assert gap<.06,(i,j,gap)
 links.append(dict(a=i,b=j,gapM=round(gap,4)))
def ribbon(p):
 return axes[p['id']].buffer(p['widthM']/2,cap_style='flat',join_style='mitre',mitre_limit=2)
road=unary_union([ribbon(p) for p in data if p['kind']=='road']);assert road.geom_type=='Polygon'
walk=unary_union([ribbon(p) for p in data if p['kind']=='walk']).difference(road.union(ribbon(known)))
# Two station centres bracket the portion of the road whose loose gravel
# can be read in both directions. No inferred continuation at either edge.
station_points=[(56.114947,57.989209999999986,1758789410),(56.115374,57.98936399999999,1758789416)]
axis=axes['3497149'];limits=sorted(axis.project(Point(en((x,y)))) for x,y,_ in station_points)
gravel=road.intersection(substring(axis,*limits).buffer(3.35,cap_style='flat',join_style='mitre',mitre_limit=2))
neutral=road.difference(gravel)
assert gravel.intersection(neutral).area<1e-8 and 25<limits[1]-limits[0]<39
whole=road.union(walk);bounds={};cells={}
x,z,X,Z=whole.bounds
for i in range(math.floor(x/96),math.floor(X/96)+1):
 for j in range(math.floor(z/96),math.floor(Z/96)+1):
  window=box(i*96,j*96,(i+1)*96,(j+1)*96);patches={}
  for k,g in [('road',neutral),('walk',walk),('gravel',gravel)]:
   patch=g.intersection(window)
   if patch.area<=0:continue
   tris=[[rr(p) for p in list(t.exterior.coords)[:3]] for t in get_parts(constrained_delaunay_triangles(patch))]
   patches[k]=[r for r in tris if len(set(map(tuple,r)))==3]
  if not patches:continue
  name=f'x{i}-z{j}';bounds[name]=rr(whole.intersection(window).bounds);cells[name]=patches
report=dict(paths=data,links=links,bounds=bounds,cells=cells,roadAreaM2=round(road.area,3),walkAreaM2=round(walk.area,3),gravelEvidence=dict(axis="3497149",stations=station_points,alongM=rr(limits),spanM=round(limits[1]-limits[0],3),areaM2=round(gravel.area,3)))
(here/'network.generated.json').write_text(json.dumps(report,separators=(',',':'))+'\n')
print([(p['id'],p['lengthM']) for p in data],'cells',len(cells),'tris',sum(len(t) for d in cells.values() for t in d.values()),'links',links)
