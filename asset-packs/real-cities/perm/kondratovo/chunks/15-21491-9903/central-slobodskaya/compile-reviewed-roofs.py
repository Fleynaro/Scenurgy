"""Derive photo-informed roof planes from the already published owner rings."""
from pathlib import Path
import json,math,re
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString,Polygon
from shapely.geometry.polygon import orient
from shapely.ops import polylabel,split

here=Path(__file__).resolve().parent
# Rises are photo approximations, not changes to measured archive mode.
configs={
 '5518419477':{0:('hip',.91),1:('hip',.48),2:('hip',.71)},
 '1580381274':{0:('pitch',1.64),1:('pitch',1.18),2:('pitch',.61),3:('pitch',.56)},
 '2024640125':{0:('hip',.94),1:('pitch',1.54),2:('hip',.46)},
 '4165153739':{0:('pitch',2.24)},
 '1580379904':{0:('pitch',2.03,(.995,-.098)),1:('hip',.48),2:('hip',.50)},
 '1580396604':{0:('pitch',2.71,(-.41,.91)),1:('hip',.74)},
 '1580402994':{0:('pitch',2.93,(-.39,.92)),1:('hip',.60)},
 '1580403014':{0:('hip',1.64)},
 '1580403154':{0:('pitch',2.94,(.393,-.920)),1:('hip',.66)},
 '1580403424':{0:('hip',2.03)},
 '1580397554':{0:('pitch',2.58,(-.405,.914)),1:('hip',.50)},
 '1580402654':{0:('pitch',2.46,(.402,-.916)),1:('hip',.64),2:('hip',.42)},
 '1580413264':{0:('pitch',2.57,(-.404,.915))},
 '1580399684':{0:('pitch',2.30,(.920,.392))},
 '1580399864':{0:('pitch',2.13,(.920,.392))},
 '1580399444':{0:('pitch',1.68,(.920,.392)),2:('hip',.54),3:('hip',.56)},
}

def unique(g):
 return list(g.geoms) if hasattr(g,'geoms') else [g]
def snap(v):return round(v,4)
def triangle(t,y):return [[snap(x),snap(y(x,z)),snap(z)] for x,z in list(t.exterior.coords)[:3]]

def roof(polygon,height,kind,rise,cross=(.098,.9952)):
 result={'faces':[],'closures':[],'bounds':list(polygon.bounds),'riseM':rise}
 if kind=='hip':
  # Outer eaves and one thin level ridge zone use an exact inner offset; the
  # remaining rings join the ridge zone in facets without changing the outline.
  b=polygon.bounds; inset=polygon.buffer(-min(b[2]-b[0],b[3]-b[1])*.35,join_style='mitre')
  if inset.is_empty:
   deepest=polylabel(polygon,tolerance=.025)
   inset=polygon.buffer(-polygon.boundary.distance(deepest)*.76,join_style='mitre')
   assert not inset.is_empty
  for region in [polygon.difference(inset),inset]:
   def yy(x,z):
    from shapely.geometry import Point
    q=Point(x,z); ed=inset.distance(q); bd=polygon.boundary.distance(q)
    return height+rise*bd/max(1e-8,bd+ed)
   result['faces'] += [triangle(t,yy) for t in constrained_delaunay_triangles(region).geoms]
 else:
  # Local front-to-back direction, perpendicular to the recorded street wall.
  # Wall-to-ridge lengths can differ at the two sides of the archive footprint.
  ox,oz=polygon.centroid.coords[0]; ux,uz=cross; mag=math.hypot(ux,uz); ux,uz=ux/mag,uz/mag
  def v(x,z):return (x-ox)*ux+(z-oz)*uz
  vs=[v(x,z) for x,z in polygon.exterior.coords]; lo,hi=min(vs),max(vs)
  ridge=(lo+hi)*.5
  rx,rz=ox+ridge*ux,oz+ridge*uz
  divider=LineString([(rx-100*uz,rz+100*ux),(rx+100*uz,rz-100*ux)])
  def yy(x,z):
   u=v(x,z);return height+rise*max(0,min((u-lo)/(ridge-lo),(hi-u)/(hi-ridge)))
  for pane in unique(split(polygon,divider)):
   result['faces'] += [triangle(t,yy) for t in constrained_delaunay_triangles(pane).geoms]
  # Close the gable and nonlevel source eaves below the new slopes.  Keep the
  # original walls below the signed cap; only the additional triangle band is new.
  ring=list(orient(polygon).exterior.coords)
  for a,b in zip(ring,ring[1:]):
   da,db=v(*a),v(*b); pts=[a,b]
   if (da-ridge)*(db-ridge)<0:
    t=(ridge-da)/(db-da);pts.insert(1,(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t))
   for A,B in zip(pts,pts[1:]):
    if max(yy(*A),yy(*B))-height<.007:continue
    dx,dz=B[0]-A[0],B[1]-A[1];l=math.hypot(dx,dz)
    p=lambda ab,y:[snap(ab[0]),snap(y),snap(ab[1])]
    result['closures'].append([p(A,height),p(B,height),p(B,yy(*B)),p(A,yy(*A)),[snap(dz/l),0,snap(-dx/l)]])
 return result

target={}
for id,parts in configs.items():
 t=(here/f'g{id}.ts').read_text(encoding='utf-8-sig');source=json.loads(re.search(r'roughOwner\((.*) as const',t).group(1))
 building={}
 for i,spec in parts.items():
  part=source['parts'][i]
  for j,profile in enumerate(part['polys']):
   outer,*inners=[[(x/100,z/100) for x,z in ring] for ring in profile['rings']]
   polygon=Polygon(outer,inners);assert polygon.is_valid
   building[f'p{i}.d{j}']=roof(polygon,part['h'],*spec)
 target[id]=building
(here/'reviewed-roofs.json').write_text(json.dumps(target,separators=(',',':'),allow_nan=False)+'\n',encoding='utf-8',newline='\n')
