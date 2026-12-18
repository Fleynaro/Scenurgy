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
parkingRow=next(f for f in page['features'] if f['source']['index']==208 and f['source']['layer']=='landuse_a' and f['source']['id']=='244260')
fenceRow=next(f for f in page['features'] if f['source']['index']==229 and f['source']['layer']=='fence_a')
parking=transform(metric,shape(parkingRow['geometry']))
fence=transform(metric,shape(fenceRow['geometry']))
# Only the long western fence facing the footpath and south leg seen in the two ground panoramas.
# Use the centre of the paired narrow signed boundary, not the outer polygon edge.
ring=[en(p) for p in fenceRow['geometry']['coordinates'][0]]
def mid(a,b):return tuple((a[i]+b[i])*.5 for i in [0,1])
gateSide=LineString([mid(ring[0],ring[9]),mid(ring[12],ring[11])])
westSide=LineString([mid(ring[0],ring[9]),mid(ring[1],ring[8])])
# The photographed paired gate is closed. Continuous safety barrier, not a new drivable link.
# Its placement within the local gate-side is a ground-view estimate.
# Local 360 station ...9819. Gate midpoint lies ~2 degrees right of the 312-degree crop.
station=en((56.116495,57.989077))
bearing=math.radians(314)
gateAt=gateSide.intersection(LineString([station,(station[0]+math.sin(bearing)*38,station[1]+math.cos(bearing)*38)]))
assert gateAt.geom_type=='Point' and not gateAt.is_empty
gate=gateSide.intersection(gateAt.buffer(1.70))
leafSegments=gateSide.difference(gateAt.buffer(1.70))
chunks=here.parents[1]
def read(rel):return json.loads((chunks/rel).read_text())
road=read('15-21491-9901/stroiteley-source-junction/junction.generated.json')
secondary=read('15-21491-9900/northwest-public-branches/network.generated.json')
hq=read('15-21491-9900/shosseynaya-public-network/network.generated.json')
oldNorth=read('15-21492-9900/north-stroiteley-streetfront/ground.generated.json')
oldVerge=read('15-21491-9900/observed-shosseynaya-stroiteley-verges/ground.generated.json')
def pathmask(doc):
 return [Polygon(tri) for cell in doc['cells'].values() for name,triangles in (cell.items() if isinstance(cell,dict) else [('road',cell)]) if name in ['road','walk','gravel'] for tri in triangles]
pavement=unary_union(pathmask(road)+pathmask(hq)+pathmask(secondary)).buffer(.04)
oldFence=unary_union([Polygon(t) for c in oldNorth['cells'].values() for t in (c.get('229') or {}).get('top',[])])
oldTurf=unary_union([Polygon(t) for source in [oldNorth,oldVerge] for c in source['cells'].values() for t in (c.get('lawn') or {}).get('top',[])])
denyLine=pavement.union(oldFence).buffer(.085)
# The visibly overgrown strip is only on the outward side of the west side, not a general yard lawn.
surface=parking.difference(pavement).difference(oldTurf)
turf=westSide.buffer(1.35,cap_style='flat').difference(parking.buffer(.035)).difference(pavement).difference(oldTurf)
out={};bb={}
def add_bounds(k,x,z,X,Z):
 b=bb.get(k);bb[k]=rr([min(b[0],x),min(b[1],z),max(b[2],X),max(b[3],Z)] if b else [x,z,X,Z])
for i,j in itertools.product(range(7,10),range(13,15)):
 cell=f'x{i}-z{j}';wg=box(i*96,j*96,(i+1)*96,(j+1)*96);items={}
 for k,g in [('parking',surface),('turf',turf)]:
  cut=g.intersection(wg)
  if cut.is_empty or cut.area<.0005:continue
  t=[[rr(p) for p in list(t.exterior.coords)[:3]] for t in get_parts(constrained_delaunay_triangles(cut))]
  items[k]=[p for p in t if len(set(map(tuple,p)))==3]
  add_bounds(cell,*cut.bounds)
 for k,g in [('wire',unary_union([westSide,leafSegments])),('gate',gate)]:
  g=g.difference(denyLine)
  paths=[]
  for part in get_parts(g.intersection(wg)):
   if part.geom_type!='LineString' or part.length<.23:continue
   paths.append([rr(part.coords[0]),rr(part.coords[-1])])
   add_bounds(cell,*part.buffer(.09).bounds)
  if paths:items[k]=paths
 if items:out[cell]=items
assert surface.area>2000 and surface.intersection(pavement).area<1e-8
assert westSide.distance(parking)<.12
assert turf.intersection(surface).area<1e-8
assert sum(len(c.get('gate',[])) for c in out.values())==1
walkPts=[[748.539,1331.073],[793.327,1290.148]]
outData=dict(tile='15/21491/9900',source=[f['source'] for f in [parkingRow,fenceRow]],connectingWalk='5921273',walkEndpoints=walkPts,panoRefs=[1758789423,1758789819,1758789416],sourceSha=page['source']['vectorSha256'],parkingAreaM2=round(surface.area,1),turfAreaM2=round(turf.area,1),cells=out,bounds=bb)
(here/'site.generated.json').write_text(json.dumps(outData,separators=(',',':'))+'\n')
print(outData['parkingAreaM2'],outData['turfAreaM2'],bb,'pretty',rr(gateAt.coords[0]),[list(p.coords) for p in [westSide,gateSide]])
