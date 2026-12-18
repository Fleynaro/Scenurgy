"""Bake photo-read roadside strips beside the unchanged surveyed address/axis."""
from math import floor,hypot
from pathlib import Path
import json,sys
from shapely import unary_union,constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon,Point,box
from shapely.ops import substring

P=Path(__file__).parent
PREV=P.parent/'northeast-mulyanka-boundary-extension'
OUTER=P.parent/'northeast-mulyanka-outer'
def read(p):return json.loads(p.read_bytes())
def polygons(g):
 if g.geom_type=='Polygon' and not g.is_empty:
  yield g
 elif hasattr(g,'geoms'):
  for x in g.geoms:yield from polygons(x)
def main():
 raw=read(P/'source.json')
 previous=read(PREV/'corridor.source.json')
 route=LineString(previous['roads'][raw['sourceRoad']]['vertices'])
 a,b=[route.project(Point(raw[k])) for k in ('start','stop')]
 path=substring(route,a,b)
 window=box(1103,1764,1171,1866)
 foreground=raw['upperFront']
 frontpart=previous['build'][foreground['owner']]
 assert len(frontpart)==1 and frontpart[0]['ref']['partId']==foreground['part']
 assert frontpart[0]['height']==foreground['ridgeHeightM'] and len(frontpart[0]['rings'][0])==5

 # Build on top of existing public layout only in empty space. Roads and
 # existing ground are not changed, duplicated, or partly obscured by gravel.
 covers=[]
 for f in ('generated.json','corridor.generated.json'):
  covers.extend(Polygon([(e/1000,n/1000) for e,n in t]) for ts in read(PREV/f)['road'].values() for t in ts)
 outer=read(OUTER/'source.json')
 for cell in outer['cells'].values():
  covers.extend(Polygon(t) for ts in cell.values() for t in ts)
 old=unary_union([p for p in covers if p.is_valid and p.intersects(window)])
 groups=list(previous['build'].values())+list(outer['groups'].values())
 havens=[Polygon(p['rings'][0],p['rings'][1:]) for g in groups for p in g]
 houses=unary_union([p for p in havens if p.is_valid and p.intersects(window)])
 avoid=unary_union([old,houses])
 def offset(d,s,o):
  assert 0<d<path.length
  p=path.interpolate(d);u=path.interpolate(d-.025);v=path.interpolate(d+.025)
  dx=v.x-u.x;dz=v.y-u.y;l=hypot(dx,dz)
  return [p.x-s*o*dz/l,p.y+s*o*dx/l]
 strips={'gravel':[],'green':[]}
 for b in raw['bands']:
  identity=b['type']
  a0=b['dist'];b0=b['outer'];side=b['side']
  # Include observed break points from the source path between hand-fit widths.
  breaks=[path.project(Point(v)) for v in path.coords if a0[0]<path.project(Point(v))<a0[-1]]
  stations=sorted(set(a0+breaks))
  def width(m):
   for j in range(len(a0)-1):
    if a0[j]<=m<=a0[j+1]:
     return b0[j]+(b0[j+1]-b0[j])*(m-a0[j])/(a0[j+1]-a0[j])
   raise ValueError(m)
  cut=Polygon([offset(x,side,2.9) for x in stations]+[offset(x,side,width(x)) for x in reversed(stations)])
  assert cut.is_valid,identity
  strips[identity].append(cut.intersection(window).difference(avoid))
 stone=unary_union(strips['gravel'])
 green=unary_union(strips['green']).difference(stone)
 patch=unary_union([stone,green])
 overlap=patch.intersection(avoid).area
 assert overlap<1e-8 and green.area>28 and stone.area>14
 bounds={};tiles={};growth={}
 def grow(k,x,z):
  a=bounds.get(k,[x,z,x,z]);bounds[k]=[min(a[0],x),min(a[1],z),max(a[2],x),max(a[3],z)]
 for e in range(floor(window.bounds[0]/96),floor(window.bounds[2]/96)+1):
  for n in range(floor(window.bounds[1]/96),floor(window.bounds[3]/96)+1):
   k=f'x{e}-z{n}';cell=box(e*96,n*96,(e+1)*96,(n+1)*96)
   for label,geom in [('gravel',stone),('green',green)]:
    ts=[[[round(x*1000),round(z*1000)] for x,z in list(t.exterior.coords)[:3]]
       for p in polygons(geom.intersection(cell)) for t in constrained_delaunay_triangles(p).geoms if t.area>2e-6]
    ts=[t for t in ts if Polygon(t).area>0]
    if not ts:continue
    tiles.setdefault(k,{})[label]=ts
    for t in ts:
     for e0,n0 in t:grow(k,e0/1000,n0/1000)
 min_gap=100
 for i,r in enumerate(raw['growth']):
  e,n=offset(r['dist'],r['side'],r['offset']);q=Point(e,n);radius=r['radius']
  gap=q.buffer(radius*1.35).distance(avoid)
  if gap<.19:continue
  min_gap=min(gap,min_gap)
  k=f'x{floor(e/96)}-z{floor(n/96)}'
  growth.setdefault(k,[]).append([round(e,4),round(n,4),radius,i])
  for x,z in [(e-radius*1.35,n-radius*1.35),(e+radius*1.35,n+radius*1.35)]:grow(k,x,z)
 assert sum(map(len,growth.values()))>3
 data=dict(bounds=bounds,tiles=tiles,growth=growth,metrics=dict(gravelM2=round(stone.area,4),
  greenM2=round(green.area,4),publicSurfaceOverlapM2=round(overlap,9),axisSpanM=round(path.length,4),
  nearestShrubClearanceM=round(min_gap,4),growthCount=sum(map(len,growth.values()))))
 bs=(json.dumps(data,sort_keys=True,separators=(',',':'))+'\n').encode()
 out=P/'generated.json'
 if '--check' in sys.argv:assert out.read_bytes()==bs,"field-edge receipt changed"
 else:out.write_bytes(bs)
 print(data['metrics'],bounds)
if __name__=='__main__':main()
