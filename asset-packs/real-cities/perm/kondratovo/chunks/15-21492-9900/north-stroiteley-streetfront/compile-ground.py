from pathlib import Path
import math,json,sys,itertools
from shapely import constrained_delaunay_triangles,get_parts
from shapely.geometry import LineString,Point,Polygon,box
from shapely.ops import transform,unary_union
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
from shapely.geometry import shape
# Signed native polygons for observed lawns and narrow fences seen in perspective.
# Private areas are not traversed or decorated behind the observed fence.
facts={
 (21491,9900):{'fence':{216,229},'lawn':{1,2,4,6,14}},
 (21492,9900):{'fence':{477,478},'lawn':{106,119,122,124,126,128,132,134}},
}
cor=[(814,1306),(837.743,1326.013),(881.564,1358.705),(893.302,1368.068),(959,1418)]
section=LineString(cor).buffer(22,cap_style='flat').intersection(box(806,1260,978,1460))
rows={};park=[]
for tile,selection in facts.items():
 for f in pages[tile]['features']:
  s=f['source'];k=s['index']
  if s['layer']=='fence_a' and k in selection['fence']:kind='fence'
  elif s['layer']=='vegetation' and k in selection['lawn']:kind='lawn'
  elif s['layer']=='landuse_a' and f['properties'].get('ft_type_name')=='urban-roadnet-parking-lot':kind='parking'
  else:continue
  def metric(x,y):return en((x,y))
  g=transform(metric,shape(f['geometry'])).intersection(section)
  if g.area<.06:continue
  if kind=='parking':park.append(g);continue
  if f['geometry']['type'] not in ['Polygon','MultiPolygon']:continue
  rows[k]=(kind,g,s)
chunks=here.parents[1]
road=json.loads((chunks/'15-21491-9901'/'stroiteley-source-junction'/'junction.generated.json').read_text())
secondary=json.loads((chunks/'15-21491-9900'/'northwest-public-branches'/'network.generated.json').read_text())
hq=json.loads((chunks/'15-21491-9900'/'shosseynaya-public-network'/'network.generated.json').read_text())
prior=json.loads((chunks/'15-21491-9900'/'observed-shosseynaya-stroiteley-verges'/'ground.generated.json').read_text())
def mask(doc):
 return [Polygon(tri) for cell in doc['cells'].values() for name,triangles in (cell.items() if isinstance(cell,dict) else [('road',cell)]) if name in ['road','walk','gravel'] for tri in triangles]
pavement=unary_union(mask(road)+mask(hq)+mask(secondary)).buffer(.04)
fences={};lawns=[]
priorLawn=unary_union([Polygon(t) for c in prior['cells'].values() for t in (c.get('lawn') or {}).get('top',[])])
for k,(kind,g,s) in rows.items():
 # Narrow fence receipts are physical strips; using the original rings also
 # preserves genuine gates and omissions instead of joining empty collinear spans.
 if kind=='fence':fences[k]=g.difference(pavement)
 else:lawns.append(g)
grass=unary_union(lawns).difference(pavement.union(priorLawn).union(unary_union(park)))
out={};bb={}
def add_bounds(k,x,z,X,Z):
 b=bb.get(k);bb[k]=rr([min(b[0],x),min(b[1],z),max(b[2],X),max(b[3],Z)] if b else [x,z,X,Z])
for i,j in itertools.product(range(8,11),range(13,16)):
 cell=f'x{i}-z{j}';wg=box(i*96,j*96,(i+1)*96,(j+1)*96);items={}
 for k,g in [('lawn',grass)]+[(str(k),v) for k,v in fences.items()]:
  cut=g.intersection(wg)
  if cut.is_empty or cut.area<.0005:continue
  t=[[rr(p) for p in list(t.exterior.coords)[:3]] for t in get_parts(constrained_delaunay_triangles(cut))]
  sides=[]
  if k!='lawn':
   # Walls follow signed exposed boundary lines, not newly generated cell cut edges.
   for part in get_parts(g.boundary.intersection(wg)):
    if part.geom_type!='LineString':continue
    for a,b in zip(part.coords,list(part.coords)[1:]):
     if rr(a)!=rr(b):sides.append([rr(a),rr(b)])
  items[k]=dict(top=[t for t in t if len(set(map(tuple,t)))==3],sides=sides)
  add_bounds(cell,*cut.bounds)
 if items:out[cell]=items
poles=[
 dict(type='lamp',id='stroiteley-north',at=[854.49,1330.52],height=6.9,lean=[.02,.04],refs=[1788409503]),
 dict(type='utility',id='stroiteley-concrete',at=[872.04,1359.62],height=8.10,lean=[-.042,.012],refs=[1758789799,1758789804]),
]
for p in poles:
 x,z=p['at'];pt=Point(x,z)
 # A near-ground pixel is only metre-grade; explicitly snap to the observed verge
 # side if the provisional width would put an actual pole on usable pavement.
 if pavement.distance(pt)<.13:
  from shapely.ops import nearest_points
  edge=pavement.buffer(.16).boundary
  _,q=nearest_points(pt,edge)
  assert pt.distance(q)<1.9,(p,pt.distance(q))
  p['observedRayAt']=p['at'];p['at']=rr((q.x,q.y));x,z=p['at']
  assert not pavement.contains(Point(x,z)),p
 cell=f'x{math.floor(x/96)}-z{math.floor(z/96)}';p['cell']=cell
 add_bounds(cell,x-.9,z-.9,x+.9,z+.9)
src=[dict(row=k,tag=t['layer'],id=t['id'],tile=t['tile']) for k,(_,_,t) in rows.items()]
data=dict(tile='15/21491-21492/9900',source=src,sourceShas={str(x):pages[(x,9900)]['source']['vectorSha256'] for x in (21491,21492)},cells=out,bounds=bb,poles=poles)
(here/'ground.generated.json').write_text(json.dumps(data,separators=(',',':'))+'\n')
print('ground',sum(len(p['top']) for g in out.values() for p in g.values()),'fence faces',sum(len(p['sides']) for g in out.values() for p in g.values()),'cells',list(bb))
