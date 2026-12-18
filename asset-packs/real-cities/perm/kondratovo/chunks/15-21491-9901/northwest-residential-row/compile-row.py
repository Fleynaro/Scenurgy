from pathlib import Path
import sys
import math,json,collections
from shapely import constrained_delaunay_triangles
from shapely.geometry import Polygon
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
from shapely import get_parts
ids=['2125322591','2125322701','2125322781','2125322851']
base=Path('asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/northwest-residential-row');base.mkdir(parents=True,exist_ok=True)
rad=math.radians;a=6378137;e2=.0066943799901413165
def ecef(lon,lat):
 lo,la=rad(lon),rad(lat);n=a/math.sqrt(1-e2*math.sin(la)**2)
 return [n*math.cos(la)*math.cos(lo),n*math.cos(la)*math.sin(lo),n*(1-e2)*math.sin(la)]
home=ecef(56.103061,57.977484);s,c=math.sin(rad(56.103061)),math.cos(rad(56.103061));sl,cl=math.sin(rad(57.977484)),math.cos(rad(57.977484))
def en(pt):
 dx,dy,dz=[v-o for v,o in zip(ecef(*pt),home)];return [-s*dx+c*dy,-sl*c*dx-sl*s*dy+cl*dz]
def xy(pt):return [round(float(z),3) for z in pt]
parts={i:{} for i in ids}
for doc in sorted(Path(sys.argv[1]).glob('*.json')):
 d=json.loads(doc.read_text(encoding='utf-8-sig'))
 if not isinstance(d,dict) or 'features' not in d:continue
 for f in d.get('features',[]):
  so=f['source'];i=so['id']
  if i not in ids or so['layer']!='building':continue
  rings=[[en(x) for x in ring] for ring in f['geometry']['coordinates']];p=Polygon(rings[0],rings[1:]);h=f['properties']['height']
  parts[i].setdefault((so['partId'],h),[]).append((so,p))
if [sum(map(len,g.values())) for g in parts.values()] != [3,2,2,3]: raise ValueError('Need complete source pages 15/21491/{9900,9901} before compiling all four buildings.')
for i,grp in parts.items():
 geoms=[];refs=[]; faces=[];seam=0
 for (part,h),ll in grp.items():
  g=unary_union([p for so,p in ll]);refs.extend([dict(tile=so['tile'],index=so['index'],part=part,height=h) for so,p in ll])
  if len(ll)==2 and g.geom_type=='MultiPolygon':
   # The two signed native page caps differ by one source lattice row. Bridge only their overlapping cut intervals, never buffer the exterior.
   south,north=sorted([p for _,p in ll],key=lambda p:p.centroid.y)
   def cap(p,sgn):
    seg=list(zip(p.exterior.coords,list(p.exterior.coords)[1:]));return max([v for v in seg if abs(v[1][1]-v[0][1])<.002],key=lambda t:sgn*(t[0][1]+t[1][1])/2)
   u=sorted(cap(south,1));v=sorted(cap(north,-1));bridge=Polygon([u[0],u[1],v[1],v[0]]);assert bridge.area<.3 and south.distance(north)<.08,(bridge.area,south.distance(north));seam=bridge.area;g=unary_union([south,north,bridge]);assert g.geom_type=='Polygon'
  geoms.append((h,g))
 heights=sorted({h for h,g in geoms});wall=[];top=[];bounds=unary_union([g for h,g in geoms]).bounds
 for idx,h in enumerate(heights):
  lo=heights[idx-1] if idx else 0
  solid=unary_union([g for z,g in geoms if z>=h]); exposed=solid.difference(unary_union([g for z,g in geoms if z>h]))
  for poly in get_parts(solid):
   if poly.geom_type!='Polygon':continue
   oriented=orient(poly,1)
   for ring in [oriented.exterior,*oriented.interiors]:
    pp=list(ring.coords)
    for p,q in zip(pp,pp[1:]):
     if xy(p)!=xy(q):wall.append([lo,h,*xy(p),*xy(q)])
  for t in get_parts(constrained_delaunay_triangles(exposed)):
   row=[xy(pt) for pt in list(t.exterior.coords)[:3]]
   if len(set(map(tuple,row)))==3:top.append([h,*sum(row,[])])
 data=dict(id=i,bounds=xy(bounds),sources=refs,stitchAreaM2=round(seam,4),walls=wall,tops=top)
 (base/(i+'.json')).write_text(json.dumps(data,separators=(',',':'))+'\n')
 print(i,bounds,len(wall),len(top),'bridge',seam)
