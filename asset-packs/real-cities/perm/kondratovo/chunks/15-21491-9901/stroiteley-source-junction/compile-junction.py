from pathlib import Path
import math,json,sys
from shapely import constrained_delaunay_triangles,get_parts
from shapely.geometry import LineString,box
from shapely.ops import unary_union
here=Path(__file__).parent
pages={}
for x in [9900,9901]:
 p=Path(sys.argv[1])/f'21491-{x}.json'
 doc=json.loads(p.read_text(encoding='utf-8-sig'))
 pages[x]=doc
WGS=(56.103061,57.977484)
def ecef(lon,lat):
 lo,la=map(math.radians,(lon,lat));s=math.sin(la);c=math.cos(la)
 n=6378137/math.sqrt(1-.0066943799901413165*s*s)
 return n*c*math.cos(lo),n*c*math.sin(lo),n*(1-.0066943799901413165)*s
origin=ecef(*WGS)
lo,la=map(math.radians,WGS)
def en(pt):
 dx,dy,dz=[v-o for v,o in zip(ecef(*pt),origin)]
 return -math.sin(lo)*dx+math.cos(lo)*dy,-math.sin(la)*(math.cos(lo)*dx+math.sin(lo)*dy)+math.cos(la)*dz
def rr(p):return [round(float(c),3) for c in p]
def capture(id,indexPairs,width):
 out=[];features=[]
 for page,index in indexPairs:
  d=pages[page]
  row=next(i for i in d['features'] if i['source']['index']==index and i['source']['id']==id and i['source']['layer']=='road')
  pts=list(LineString(row['geometry']['coordinates']).intersection(box(56.10850,57.98775,56.1205,57.99239)).coords)
  if pts[0][1]>pts[-1][1]:pts.reverse()
  ln=[en(pt) for pt in pts]
  if out:
   seam=math.dist(out[-1],ln[0])
   assert 0<seam<.05
  out.extend(ln)
  features.append(dict(tile=row['source']['tile'],index=index,sha256=d['source']['vectorSha256']))
 return dict(id=id,widthM=width,original=features,axis=[rr(p) for p in out],lengthM=round(LineString(out).length,3))
paths=[capture('20180145',[(9901,109),(9900,49)],6.7), capture('352128',[(9901,108),(9900,41)],6.7)]
axes=[LineString(i['axis']) for i in paths]
junctionGap=axes[0].distance(axes[1])
# Ribbons connect only the verified geometric approach. Do not bend or move an axis
# to fix its native clipping; the path has the two original source cap coordinates.
assert junctionGap<.75
surface=unary_union([ax.buffer(p['widthM']/2,cap_style='flat',join_style='mitre',mitre_limit=2) for ax,p in zip(axes,paths)])
assert surface.geom_type=='Polygon'
assert 350<sum(p['lengthM'] for p in paths)<450
bounds={};cells={}
x,z,X,Z=surface.bounds
for i in range(math.floor(x/96),math.floor(X/96)+1):
 for j in range(math.floor(z/96),math.floor(Z/96)+1):
  patch=surface.intersection(box(i*96,j*96,(i+1)*96,(j+1)*96))
  if patch.is_empty or patch.area==0:continue
  t=[[rr(p) for p in list(t.exterior.coords)[:3]] for t in get_parts(constrained_delaunay_triangles(patch))]
  ts=[r for r in t if len(set(map(tuple,r)))==3]
  cell=f'x{i}-z{j}';cells[cell]=ts
  bounds[cell]=rr(patch.bounds)
(here/'junction.generated.json').write_text(json.dumps(dict(paths=paths,junctionGapM=round(junctionGap,3),areaM2=round(surface.area,3),bounds=bounds,cells=cells),separators=(',',':'))+'\n')
print(json.dumps(dict(paths=paths,junctionGapM=junctionGap,bounds=bounds,cells={k:len(v) for k,v in cells.items()}),ensure_ascii=False))
