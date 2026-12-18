from pathlib import Path
import math,json,sys,itertools
from shapely import constrained_delaunay_triangles,get_parts
from shapely.geometry import LineString,Point,Polygon,box,shape
from shapely.ops import transform,unary_union
here=Path(__file__).parent
pages={(x,y):json.loads((Path(sys.argv[1])/f'{x}-{y}.json').read_text(encoding='utf-8-sig')) for x,y in [(21491,9900)]}
def ecef(lon,lat):
 lo,la=map(math.radians,(lon,lat));s=math.sin(la);c=math.cos(la)
 n=6378137/math.sqrt(1-.0066943799901413165*s*s)
 return n*c*math.cos(lo),n*c*math.sin(lo),n*(1-.0066943799901413165)*s
origin=ecef(56.103061,57.977484)
lo,la=map(math.radians,(56.103061,57.977484))
def en(pt):
 dx,dy,dz=[v-o for v,o in zip(ecef(*pt),origin)]
 return -math.sin(lo)*dx+math.cos(lo)*dy,-math.sin(la)*(math.cos(lo)*dx+math.sin(lo)*dy)+math.cos(la)*dz
def metric(x,y):return en((x,y))
def rr(p):return [round(float(c),3) for c in p]
page=pages[(21491,9900)]
from shapely.ops import unary_union
rows={}
for i,id in [(368,'1580109734'),(369,'2001222527'),(370,'2001222527'),(372,'2001222527')]:
 f=next(f for f in page['features'] if f['source']['index']==i and f['source']['id']==id and f['source']['layer']=='building')
 rows[i]=transform(metric,shape(f['geometry']))
def triangles(g):
 return [[v for p in list(t.exterior.coords)[:3] for v in rr(p)] for t in get_parts(constrained_delaunay_triangles(g)) if t.area>.00001]
shell=unary_union([rows[369],rows[370],rows[372]])
aux=shell.difference(rows[372])
assert aux.area>50 and rows[372].area>130 and rows[368].area>80
data=dict(page='15/21491/9900',sourceSha=page['source']['vectorSha256'],sourceRows=[368,369,370,372],
 blueOutline=[rr(p) for p in list(rows[368].exterior.coords)[:-1]],
 tealMainRoof=triangles(rows[372]),tealOriginalAuxiliaryCaps=triangles(aux),
 tealWholeProjectedArea=round(shell.area,3),blueProjectedArea=round(rows[368].area,3))
(here/'source.generated.json').write_text(json.dumps(data,separators=(',',':'))+'\n')
print(json.dumps({k:v for k,v in data.items() if not isinstance(v,list)}))
