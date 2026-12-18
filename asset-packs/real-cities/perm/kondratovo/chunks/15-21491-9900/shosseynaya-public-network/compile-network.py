from pathlib import Path
import math,json,sys,itertools
from shapely import constrained_delaunay_triangles,get_parts
from shapely.geometry import LineString,Point,Polygon,box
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
# Verified unpaved in both directions from the signed panorama stations.
# Their along-axis positions are evidence limits, not new layout vertices.
station_points=[
 (56.113714,57.98869000000002,1758789389),
 (56.11412399999999,57.988863,1758789397),
 (56.11453699999999,57.98903800000001,1758789404),
 (56.114946999999994,57.989209999999986,1758789410),
 (56.115374,57.98936399999999,1758789416)]
axis=axes['3497149'];limits=sorted(axis.project(Point(en((x,y)))) for x,y,_ in station_points)
start,_,_,joined,end=limits
gravel_extent=road.intersection(substring(axis,start,end).buffer(3.35,cap_style='flat',join_style='mitre',mitre_limit=2))
# Visual gravel tread only: smaller interior widths approximate the grassy
# shoulders in the photos. Taper across both cuts and leave the old confirmed
# insertion full-width. The full original 6.7 m ribbon is still present.
profile=[(start,3.35,3.35),(start+6,2.04,2.15),(limits[1],2.08,2.21),
 (limits[2],2.16,2.12),(joined-8,2.38,2.51),(joined,3.35,3.35)]
knots=sorted(set([p[0] for p in profile]+[m for m in (axis.project(Point(v)) for v in axis.coords) if start<m<joined]))
sides=[[],[]]
for m in knots:
 a,b=next((x,y) for x,y in zip(profile,profile[1:]) if x[0]<=m<=y[0])
 t=(m-a[0])/(b[0]-a[0])
 p=axis.interpolate(m)
 u,v=axis.interpolate(max(0,m-.035)),axis.interpolate(min(axis.length,m+.035))
 dx,dz=v.x-u.x,v.y-u.y;scale=math.hypot(dx,dz)
 for i,sign in enumerate([-1,1]):
  w=sign*(a[i+1]+t*(b[i+1]-a[i+1]))
  sides[i].append((p.x+w*dz/scale,p.y-w*dx/scale))
tread=Polygon(sides[0]+sides[1][::-1]).buffer(0).union(substring(axis,joined,end).buffer(3.35,cap_style='flat',join_style='mitre'))
gravel=gravel_extent.intersection(tread)
shoulder=gravel_extent.difference(gravel)
neutral=road.difference(gravel_extent)
assert gravel.intersection(neutral).area<1e-8 and shoulder.intersection(gravel).area<1e-8
assert 118<end-start<128 and shoulder.area>100 and road.symmetric_difference(unary_union([neutral,gravel,shoulder])).area<1e-8
whole=road.union(walk);bounds={};cells={}
x,z,X,Z=whole.bounds
for i in range(math.floor(x/96),math.floor(X/96)+1):
 for j in range(math.floor(z/96),math.floor(Z/96)+1):
  window=box(i*96,j*96,(i+1)*96,(j+1)*96);patches={}
  for k,g in [('road',neutral),('walk',walk),('gravel',gravel),('gravelShoulder',shoulder)]:
   patch=g.intersection(window)
   if patch.area<=0:continue
   tris=[[rr(p) for p in list(t.exterior.coords)[:3]] for t in get_parts(constrained_delaunay_triangles(patch))]
   patches[k]=[r for r in tris if len(set(map(tuple,r)))==3]
  if not patches:continue
  name=f'x{i}-z{j}';bounds[name]=rr(whole.intersection(window).bounds);cells[name]=patches
# The overview uses the original continuous footprint without material seams.
overviewRoad=[[rr(p) for p in list(t.exterior.coords)[:3]] for t in get_parts(constrained_delaunay_triangles(road))]
report=dict(overviewRoad=overviewRoad,paths=data,links=links,bounds=bounds,cells=cells,roadAreaM2=round(road.area,3),walkAreaM2=round(walk.area,3),gravelEvidence=dict(axis="3497149",stations=station_points,alongM=rr([start,end]),stationAlongM=rr(limits),spanM=round(end-start,3),areaM2=round(gravel.area,3),shoulderM2=round(shoulder.area,3),treadProfile=[rr(list(p)) for p in profile]))
(here/'network.generated.json').write_text(json.dumps(report,separators=(',',':'))+'\n')
print([(p['id'],p['lengthM']) for p in data],'cells',len(cells),'tris',sum(len(t) for d in cells.values() for t in d.values()),'links',links)
