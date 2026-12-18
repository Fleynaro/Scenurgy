"""Compile the archived green corner and public-facing fence without remodeling approach positions."""
import argparse,json,math,runpy
from collections import defaultdict
from pathlib import Path
from shapely import constrained_delaunay_triangles,make_valid
from shapely.geometry import LineString,Polygon,Point,box,shape
from shapely.geometry.polygon import orient
from shapely.ops import transform,unary_union

here=Path(__file__).resolve().parent
lib=runpy.run_path(str(here.parents[2]/'area/capture-area.py'))
p=argparse.ArgumentParser(description=__doc__);p.add_argument('scene',type=Path);p.add_argument('vector',type=Path);a=p.parse_args()
scene=json.loads(a.scene.read_text(encoding='utf-8-sig'));vector=json.loads(a.vector.read_text(encoding='utf-8-sig'))
assert scene['tile']=='15/21491/9903' and scene['frame']['id']=='perm-kondratovo-enu-v1' and vector['tile']=={'z':15,'x':21491,'y':9903}
roads=json.loads((here.parent/'central-slobodskaya/source.json').read_text(encoding='utf-8'))
road=unary_union([Polygon([(x/1000,z/1000) for x,z in t]) for ts in roads['triangles'].values() for t in ts]);
old=json.loads((here.parent/'archive-inventory.json').read_text(encoding='utf-8-sig'));occupied=set(x['id'] for x in old['streets']);
assert not occupied.intersection({'3689456','4708392'})
lookup={x['source']['id']:x for x in scene['features'] if x['source']['layer']=='vegetation'}
L=[(i,transform(lib['enu'],shape(lookup[i]['geometry'])).difference(road.buffer(.18))) for i in ('3689456','4708392')]
f=vector['features'][658];assert f['sourceLayer']=='fence_a'
def convert(xs,ys,_=None):return lib['enu'](*zip(*[lib['archive_lnglat'](21491+x,9903+y,15) for x,y in zip(xs,ys)]))
# Only the publicly readable stretch, stopping before the drive mouth.
fence=make_valid(transform(convert,shape(f['geometry']))).intersection(box(537,-188.20,548,-170.65)).difference(road.buffer(.25))
L.append(('fence_a:658',fence))
cells=defaultdict(list);bounds={}
for id,g in L:
 x,z,X,Z=g.bounds
 for i in range(math.floor(x/96),math.floor(X/96)+1):
  for j in range(math.floor(z/96),math.floor(Z/96)+1):
   cell=f'x{i}-z{j}';limit=box(i*96,j*96,(i+1)*96,(j+1)*96)
   for poly in lib['geoms'](g.intersection(limit),'Polygon'):
    if poly.area<.035:continue
    v=lib['encode_polygon'](orient(poly));
    if not v:continue
    b=bounds.setdefault(cell,[math.inf,math.inf,-math.inf,-math.inf]);q=poly.bounds
    b[:]=[min(b[0],q[0]),min(b[1],q[1]),max(b[2],q[2]),max(b[3],q[3])];
    leave=poly.representative_point().coords[0]
    cells[cell].append(dict(source=id,kind='fence' if id.startswith('fence_a:') else 'lawn',center=[round(v,3) for v in leave],**v))
result=dict(tile=scene['tile'],frame=scene['frame']['id'],approach=['16017385','3495707'],photos=['1408462183_649011657_23_1759224435','1408463949_649011915_23_1759225304','1408464903_649014520_23_1759225038'],geometryBasis='exact published plan, approximated fence panels and nearby greenery, no invented walk or route',cells=cells,bounds=bounds)
(here/'layout.json').write_text(json.dumps(result,separators=(',',':'),allow_nan=False)+'\n',encoding='utf-8',newline='\n')
