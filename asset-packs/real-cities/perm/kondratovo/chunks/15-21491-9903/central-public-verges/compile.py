"""Compile public-facing fence fragments; do not copy panorama pixels into the asset."""
import argparse
import json
import math
import runpy
from collections import defaultdict
from pathlib import Path

from shapely import constrained_delaunay_triangles, make_valid
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.geometry.polygon import orient
from shapely.ops import nearest_points, transform, unary_union

here=Path(__file__).resolve().parent
lib=runpy.run_path(str(here.parents[2]/'area/capture-area.py'))
pa=argparse.ArgumentParser(description=__doc__)
pa.add_argument('source_page',type=Path)
source=json.loads(pa.parse_args().source_page.read_text(encoding='utf-8-sig'))
assert source['tile']=={'z':15,'x':21491,'y':9903},source['tile']
roads=json.loads((here.parent/'central-slobodskaya/source.json').read_text(encoding='utf-8'))
road_layout=unary_union([Polygon([(x/1000,z/1000) for x,z in t]) for ts in roads['triangles'].values() for t in ts]); street=LineString(roads['segments'][0]['points']); suburban=LineString(roads['segments'][1]['points'])

def to_geodetic(xs,ys,_=None):
 return lib['enu'](*zip(*[lib['archive_lnglat'](21491+x,9903+y,15) for x,y in zip(xs,ys)]))

def coordinates(rect):
 x,z,X,Z=rect
 for i in range(math.floor(x/96),math.floor(X/96)+1):
  for j in range(math.floor(z/96),math.floor(Z/96)+1):
   yield f'x{i}-z{j}',box(i*96,j*96,(i+1)*96,(j+1)*96)

blocks=defaultdict(list)

def emit(geometry,key,material,post,height,provenance):
 if geometry.is_empty:raise ValueError(f'No public geometry for {key}')
 for cell,limit in coordinates(geometry.bounds):
  for ix,g in enumerate(lib['geoms'](geometry.intersection(limit),'Polygon')):
   if g.area<.04:continue
   snap=lib['encode_polygon'](orient(g))
   if not snap:continue
   blocks[cell].append(dict(key=f'{key}.{ix}',material=material,post=post,height=height,basis=provenance,**snap))

# Crop to panorama-visible street-facing runs; the road masks side-yard returns and existing pavement.
# Map surveys the footprint only. Heights, stock, pier intervals and the turf extent are only photo estimates.
fences=[(642,'westEntry','agedBrownRibbedMetal','warmBrick',1.9,[579,-151,590,-146]),
 (644,'northOchreRow','agedBrownRibbedMetal','warmBrick',1.9,[591,-154,634,-147]),
 (645,'northCorner','agedBrownRibbedMetal','warmBrick',1.9,[643,-156,652,-153]),
 (648,'southCharcoal','shopCharcoal','stone',2.05,[591,-164.2,643.55,-154]),
 (650,'eastNorthPanels','shopCharcoal','warmBrick',1.85,[673,-162,735,-151]),
 (650,'eastObservedMaroonPanels','agedBrownRibbedMetal','warmBrick',1.85,[735,-164,747,-157]),
 # Two photographed, materially legible Slobodskaya fence runs. Unknown driveway panels remain open.
 (664,'middleSlobEastPanels','agedBrownRibbedMetal','warmBrick',1.60,[668,-477,699,-445]),
 (666,'middleSlobWestBrick','warmBrick','goldBrick',1.58,[659,-486,678,-462]),
 # The gate in the 1408472390 street frame interrupts this source frontage. Set back the
 # two wall segments rather than placing an opaque archive fence across the approach.
 (666,'upperSlobWestNorthPanel','agedBrownRibbedMetal','warmBrick',1.54,[607,-349.26,619,-336]),
 (666,'upperSlobWestSouthPanel','agedBrownRibbedMetal','warmBrick',1.54,[614,-368,626,-353.65])]
for i,key,material,post,height,bounds in fences:
 f=source['features'][i]
 assert f['sourceLayer']=='fence_a'
 g=make_valid(transform(to_geodetic,shape(f['geometry']))).intersection(box(*bounds)).intersection((suburban if i>=664 else street).buffer(14)).difference(road_layout.buffer(.22))
 emit(g,key,material,post,height,f'15/21491/9903:fence_a:{i}')
# Seen north of the road in the two opposite views, the grassy patch ends at drive approaches.
# This one shape is photograph-interpreted rather than a surveyed vegetation polygon.
turf=Polygon([(667.4,-156.0),(682,-157.6),(694,-158.3),(693.7,-160.9),(682,-159.9),(669,-158.1)]).difference(road_layout.buffer(.25))
emit(turf,'northVerge','roadsideTurf',None,0,'panorama-approximation')

# Each position is an intersection of two manually matched panorama bearings. Heights and canopy dimensions are approximations.
source_pins=['1408475515_649012982_23_1759224464','1408478653_649013285_23_1759224471','1408481678_649013487_23_1759224478','1408485114_649013847_23_1759224493']
props=[('westLitPole','light',676.58,-153.95,7.8,0.15,[0,1]),('eastLitPole','light',707.66,-158.55,7.6,0.15,[1,2]),
 ('southConifer','conifer',669.25,-176.74,5.6,1.58,[0,1]),('northAutumnTree','broadleaf',741.57,-161.90,6.1,1.25,[2,3])]
anchors=[]
for key,kind,x,z,h,r,views in props:
 anchors.append(dict(key=key,type=kind,x=x,z=z,height=h,radius=r,cell=f'x{math.floor(x/96)}-z{math.floor(z/96)}',basis='two-panorama-bearings-approx',pano=[source_pins[i] for i in views]))
# The gate is visible from station 1408472390 and bounded by the source fence. Its
# placement intersects that rail, not a fictional road network connection. Width is approximate.
upper_fence=transform(to_geodetic,shape(source['features'][666]['geometry'])).intersection(box(613,-354.5,622,-348.5))
gate=nearest_points(Point(616.65,-351.55),upper_fence)[1];road_at=suburban.interpolate(suburban.project(gate))
dx,dz=road_at.x-gate.x,road_at.y-gate.y;dist=math.hypot(dx,dz);dx/=dist;dz/=dist
P=lambda distance,offset:[round(gate.x+distance*dx-dz*offset,3),round(gate.y+distance*dz+dx*offset,3)]
apron=Polygon([P(-.37,-2.16),P(-.37,2.16),P(dist-2.85,2.42),P(dist-2.85,-2.42)]).difference(road_layout.buffer(.055))
upperApproach=dict(cell='x6-z-4',gate=P(0,0),outward=[round(dx,7),round(dz,7)],width=4.32,
 photo=['1408472390_649031676_23_1759225068','1408473654_649034506_23_1759225073'],basis='gate and visible driveway apron: photo estimate constrained to fence_a:666; not an archival parking survey',
 apron=[[[round(x,3),round(z,3)] for x,z in list(tri.exterior.coords)[:3]] for tri in constrained_delaunay_triangles(apron).geoms])
result=dict(tile='15/21491/9903',frame='perm-kondratovo-enu-v1',roadId='3495707',basis='existing layout retained; only public-facing street context',upperApproach=upperApproach,held='east south face of fence_a:650 conflicts with existing class-7 road display width',blocks=blocks,anchors=anchors)
(here/'layout.json').write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'),allow_nan=False)+'\n',encoding='utf-8',newline='\n')
