"""Clip only NEW asphalt against public cadastral surfaces. No panorama assets."""
from pathlib import Path
import json
from shapely import constrained_delaunay_triangles
from shapely.geometry import Polygon, LineString
from shapely.ops import unary_union
here=Path(__file__).resolve().parent
home=here.parents[2]
out=here/"patches.json"
# An approximate public hardscape limit, not a cadastral parcel or new road.
env=Polygon([(-190.13,-82.52),(-188.97,-82.63),(-172.04,-83.70),(-170.46,-61.65),(-170.73,-53.6),(-172.10,-50.81),(-175.08,-50.61),(-177.22,-61.62),(-187.72,-61.64),(-188.03,-67.03),(-189.58,-70.55),(-191.19,-74.35),(-190.64,-79.77)])
excluded=[];sources=set()
for f in sorted(home.glob("*/archive-inventory.json")):
 j=json.loads(f.read_text())
 for b in j['buildings']:
  for pt in b['parts']:
   for pp in pt['polys']:
    rings=[[(x/100,z/100)for x,z in rr]for rr in pp['rings']]
    shape=Polygon(rings[0],rings[1:]);shape=shape if shape.is_valid else shape.buffer(0)
    if env.intersects(shape):excluded.append(shape.buffer(.055,join_style=2));sources.add(b['id'])
 for s in j['streets']:
  for pp in s.get('polys',[]):
   rings=[[(x/100,z/100)for x,z in rr]for rr in pp['rings']];shape=Polygon(rings[0],rings[1:]);shape=shape if shape.is_valid else shape.buffer(0)
   if env.intersects(shape):excluded.append(shape);sources.add(s['id'])
  width=2.1 if s['kind']=='road' else .8 if s['kind']=='walk' else .12
  for line in s.get('lines',[]):
   if len(line)<2:continue
   shape=LineString([(x/100,z/100)for x,z in line]).buffer(width+.009,cap_style=1,join_style=3)
   if env.intersects(shape):excluded.append(shape);sources.add(s['id'])
# Conservative end caps prevent any overdraw on the narrow native seam even
# when its bevel points are offset from the tile latitude. The same small halo
# avoids inventing the terminal apron on the far side of the northern sidewalk.
# Street and lawn cross a real native source-tile boundary at north -61.64 m.
# Suppress its four-cm sliver as well instead of double-drawing the road seam.
excluded.append(Polygon([(-188.00,-61.665),(-171.,-61.665),(-170.99,-61.612),(-188.,-61.612)]))
area=env.difference(unary_union(excluded));poly=[q for q in getattr(area,'geoms',[area])if q.geom_type=='Polygon' and q.area>.12]
pts=[];ids={};tri=[]
for q in sorted(poly,key=lambda s:-s.area):
 if q.area<.35:continue
 for t in constrained_delaunay_triangles(q).geoms:
  p=[(round(x*1000),round(z*1000))for x,z in list(t.exterior.coords)[:3]]
  if Polygon(p).area<15:continue
  face=[]
  for k in p:
   if k not in ids:ids[k]=len(pts);pts.append(list(k))
   face.append(ids[k])
  tri.extend(face)
out.parent.mkdir(parents=True,exist_ok=True);out.write_text(json.dumps({'frame':'survey ENU millimetres, y supplied by builder','excluded':sorted(sources),'areaM2':round(sum(q.area for q in poly if q.area>=.35),2),'points':pts,'indices':tri},separators=(',',':'))+'\n')
print(out, len(pts),len(tri)//3,round(sum(q.area for q in poly),1),sources)
