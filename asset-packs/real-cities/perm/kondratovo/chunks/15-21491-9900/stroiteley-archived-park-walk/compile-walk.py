from pathlib import Path
import math,json,sys,itertools
from shapely import constrained_delaunay_triangles,get_parts
from shapely.geometry import LineString,Point,Polygon,box,shape
from shapely.ops import transform,unary_union
here=Path(__file__).parent
pages={(x,y):json.loads((Path(sys.argv[1])/f'{x}-{y}.json').read_text(encoding='utf-8-sig')) for x,y in [(21491,9900),(21492,9900)]}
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
source=[]
def get(x,i,id):
 p=pages[x,9900];f=next(f for f in p['features'] if f['source']['index']==i and f['source']['id']==id and f['source']['layer']=='road')
 return f,p['source']['vectorSha256']
def points(x,i,id):
 f,sha=get(x,i,id)
 return [en(pt) for pt in f['geometry']['coordinates']]
def distance(a,b):return math.dist(a,b)
def mean(a,b):return tuple((a[i]+b[i])*.5 for i in [0,1])
w=points(21491,48,'858376')[::-1];e=points(21492,183,'858376')[::-1]
sf=points(21491,93,'1147176')
nf=points(21492,187,'7055675')
gap=distance(w[-1],e[0]);assert gap<.06
assert distance(w[0],sf[0])<.001
assert .60<LineString(nf).distance(Point(e[-1]))<1.10
source=[dict(tile=f['source']['tile'],row=f['source']['index'],sha=sha,tag=f['properties']['class']) for f,sha in (get(21491,48,'858376'),get(21492,183,'858376'))]
axis=LineString([*w[:-1],mean(w[-1],e[0]),*e[1:]])
# Width is a scene convention, not a measured archive attribute.
foot=axis.buffer(.81,cap_style='flat',join_style='mitre',mitre_limit=2)
chunks=here.parents[1]
def read(rel):return json.loads((chunks/rel).read_text())
docs=[read(p) for p in ['15-21491-9901/stroiteley-source-junction/junction.generated.json','15-21491-9900/northwest-public-branches/network.generated.json','15-21491-9900/shosseynaya-public-network/network.generated.json']]
def paths(p):
 return [Polygon(tri) for cell in p['cells'].values() for name,triangles in (cell.items() if isinstance(cell,dict) else [('road',cell)]) if name in ['road','walk','gravel'] for tri in triangles]
existing=unary_union([tri for d in docs for tri in paths(d)])
foot=foot.difference(existing)
assert foot.intersection(existing).area<1e-8
assert foot.geom_type=='Polygon' and foot.area>90 and axis.length>60
cells={};bounds={}
for i,j in itertools.product((9,),range(14,16)):
 tile=f'x{i}-z{j}';cut=foot.intersection(box(96*i,96*j,96*(i+1),96*(j+1)))
 if cut.area<.003:continue
 cells[tile]=[q for t in get_parts(constrained_delaunay_triangles(cut)) if len(set(map(tuple,q:=[rr(pt) for pt in list(t.exterior.coords)[:3]])))==3]
 bounds[tile]=rr(cut.bounds)
data=dict(source=source,id='858376',mode='pedestrian-only',axis=[rr(p) for p in axis.coords],archivedDryLengthM=round(axis.length,3),widthEstimateM=1.62,edgeSouth='1147176',edgeNorthState='stops-by-unmodeled-class8',edgeNorthUnmodeled='7055675',nativePageGapM=round(gap,4),areaM2=round(foot.area,2),cells=cells,bounds=bounds)
(here/'walk.generated.json').write_text(json.dumps(data,separators=(',',':'))+'\n')
print(json.dumps({key:data[key] for key in ['axis','archivedDryLengthM','areaM2','bounds','nativePageGapM']},indent=2))
