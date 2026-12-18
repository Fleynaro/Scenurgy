from pathlib import Path
import math,json,sys,itertools
from collections import defaultdict
from shapely import constrained_delaunay_triangles,get_parts,make_valid
from shapely.geometry import Polygon,Point,box
from shapely.geometry.polygon import orient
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
def polys(g):return [p for p in get_parts(g) if p.geom_type=='Polygon']
def join(items):
 # Keep signed rings as-is. On a shared native page boundary we may add only
 # the thin strip between the matching clipped edges of the same volume.
 geoms=[f[3] for f in items]
 fill=[]
 for (a,_,ra,pa),(b,_,rb,pb) in itertools.combinations(items,2):
  if abs(a[0]-b[0])+abs(a[1]-b[1])!=1 or pa.distance(pb)>.11:continue
  axis=1 if a[0]!=b[0] else 0
  scalar=lambda p:p[axis];normal=lambda p:p[1-axis]
  oa=1 if (b[0]>a[0] if axis else b[1]<a[1]) else -1
  edgeA=max(normal(p)*oa for p in ra);edgeB=max(-normal(p)*oa for p in rb)
  def segs(r,v,sgn):
   return [(p,q) for p,q in zip(r,r[1:]) if all(abs(normal(t)*sgn-v)<.00000010 for t in (p,q)) and abs(scalar(p)-scalar(q))>.000002]
  for sa,sb in itertools.product(segs(ra,edgeA,oa),segs(rb,edgeB,-oa)):
   l=max(min(map(scalar,sa)),min(map(scalar,sb)));r=min(max(map(scalar,sa)),max(map(scalar,sb)))
   if r-l<.000002:continue
   def at(seg,value):
    p,q=seg;t=(value-scalar(p))/(scalar(q)-scalar(p))
    return en([a+(b-a)*t for a,b in zip(p,q)])
   ring=[at(sa,l),at(sa,r),at(sb,r),at(sb,l)]
   bridge=Polygon(ring)
   if bridge.is_valid and 1e-8<bridge.area<10 and max(math.dist(ring[0],ring[-1]),math.dist(ring[1],ring[2]))<=.11:fill.append(bridge)
 return unary_union(geoms+fill),sum(p.area for p in fill)
allf=defaultdict(list)
for tile,d in pages.items():
 for f in d['features']:
  src=f['source']
  if src['layer']!='building':continue
  g=f['geometry']
  rings=[g['coordinates']] if g['type']=='Polygon' else g['coordinates'] if g['type']=='MultiPolygon' else []
  for coords in rings:
   p=Polygon([en(k) for k in coords[0]],[[en(k) for k in ring] for ring in coords[1:]])
   if not p.is_valid:p=unary_union(polys(make_valid(p)))
   if p.is_empty or p.area<.0001:continue
   h=f['properties'].get('height') or 0
   allf[src['id']].append((tile,[src['tile'],src['index'],src['partId'],h],coords[0],p))
out={};stitches={}
exclude={'2125322591','2125322701','2125322781','2125322851'}
# Convert the frame with the same metro-scale ENU transformation as the source buildings.
regions=[en(p) for p in [(56.10850,57.98775),(56.12050,57.98775),(56.12050,57.99239),(56.10850,57.99239)]]
mask=Polygon(regions)
for id,fs in sorted(allf.items(),key=lambda g:int(g[0])):
 if id in exclude:continue
 bbox=unary_union([f[3] for f in fs]).bounds;x,z,X,Z=bbox;center=((x+X)/2,(z+Z)/2)
 if not mask.contains(Point(center)):continue
 bypart=defaultdict(list)
 for f in fs:bypart[(f[1][2],f[1][3])].append(f)
 volumes=defaultdict(list)
 for (_,h),parts in bypart.items():
  g,area=join(parts)
  if area>0:stitches[id]=stitches.get(id,0)+area
  volumes[h].append(g)
 # Subtract higher volumes only from the exposed top, not from their footprint.
 # Unknown heights are plan graphics only and never obtain walls.
 heights=sorted(k for k in volumes if k>0)
 tops=[];walls=[];plans=[]
 for i,h in enumerate(heights):
  floor=heights[i-1] if i>0 else 0
  solid=unary_union([p for k,b in volumes.items() if k>=h for p in b]);upper=unary_union([p for k,b in volumes.items() if k>h for p in b])
  for p in polys(solid):
   q=orient(p,1)
   for ring in [q.exterior,*q.interiors]:
    nodes=list(ring.coords)
    for a,b in zip(nodes,nodes[1:]):
     if rr(a)!=rr(b):walls.append([floor,h,*rr(a),*rr(b)])
  for t in get_parts(constrained_delaunay_triangles(solid.difference(upper))):
   vs=[rr(p) for p in list(t.exterior.coords)[:3]]
   if len(set(map(tuple,vs)))==3:tops.append([h,*sum(vs,[])])
 footprint=unary_union(volumes.get(0,[])).difference(unary_union([p for k,b in volumes.items() if k>0 for p in b]))
 for t in get_parts(constrained_delaunay_triangles(footprint)):
  vs=[rr(p) for p in list(t.exterior.coords)[:3]]
  if len(set(map(tuple,vs)))==3:plans.append(sum(vs,[]))
 if walls or plans:
  out[id]=dict(bounds=rr(bbox),owner=f'x{math.floor(center[0]/96)}-z{math.floor(center[1]/96)}',walls=walls,tops=tops,plans=plans,source=list(dict.fromkeys(tuple(row) for _,row,_,_ in fs)))
print(len(out),'groups,',sum(len(g['source']) for g in out.values()),'fragments',sum(not g['walls'] for g in out.values()),'plan-only',len(stitches),'stitched',sum(stitches.values()),'stitch m2')
print('possible extra group boundary members:',[id for id,g in out.items() if g['bounds'][0]<295 or g['bounds'][1]<1080])
blob=dict(source={d['tile']['id'] if isinstance(d['tile'],dict) and 'id' in d['tile'] else f'15/{x}/{y}':d['source']['vectorSha256'] for (x,y),d in pages.items()},groups=out,stitchM2={i:round(v,5) for i,v in stitches.items()})
(here/'housing.generated.json').write_text(json.dumps(blob,separators=(',',':'))+'\n')
