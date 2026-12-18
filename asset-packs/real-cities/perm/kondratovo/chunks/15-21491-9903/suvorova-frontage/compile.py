"""Compile a photographed Suvorova continuation from the local read-only scene HTTP receipt."""
import argparse,json,math,runpy,statistics
from collections import defaultdict
from pathlib import Path
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString,Point,Polygon,box,shape
from shapely.ops import substring,transform,unary_union

here=Path(__file__).resolve().parent
lib=runpy.run_path(str(here.parents[2]/'area/capture-area.py'))
p=argparse.ArgumentParser(description=__doc__);p.add_argument('source_page',type=Path);args=p.parse_args()
j=json.loads(args.source_page.read_text(encoding='utf-8-sig'));assert j['tile']=='15/21491/9903' and j['frame']['id']=='perm-kondratovo-enu-v1'
old=json.loads((here.parent/'archive-inventory.json').read_text(encoding='utf-8-sig'))
features={f['source']['id']:f for f in j['features'] if f['source']['layer'] in ('road','vegetation')}

def geo(id):return transform(lib['enu'],shape(features[id]['geometry']))
def previous(id):return next(f for f in old['streets'] if f['id']==id and f['kind'] in ('road','walk'))
def metres(p):return tuple(t/100 for t in p)
def shortcut(pt):return [round(float(v),5) for v in pt]
def endpoint(line,previous_path):
 return min((Point(previous_path[0]),Point(previous_path[-1])),key=lambda t:t.distance(line))
def slice_from(line,start,end):
 offset=line.project(start)
 assert start.distance(line)<.04
 part=substring(line,offset,line.project(end));coords=list(part.coords)
 return LineString([start.coords[0],*coords[1:]])

def surveyed_width(initial,classification):
 # Same reader-side crosswalk-span criterion as street-surface.ts so the old polygon
 # and new one share a profile across the existing cm endpoint. No curb is inferred.
 widths=[];road=list(initial.coords)
 for f in old['streets']:
  if f['kind']!='crossing':continue
  left,*_,right=[metres(v) for v in f['lines'][0]];dx=right[0]-left[0];dz=right[1]-left[1];L=math.hypot(dx,dz)
  if not 3<=L<=16:continue
  ctr=Point((left[0]+right[0])/2,(left[1]+right[1])/2);nearest=min(zip(road,road[1:]),key=lambda v:LineString(v).distance(ctr))
  a,b=nearest; ux,uz=b[0]-a[0],b[1]-a[1];span=abs(ux*dz-uz*dx)/math.hypot(ux,uz)
  if LineString(nearest).distance(ctr)<=1.65 and span/L>.90:widths.append(span)
 return float(statistics.median(widths)) if widths else (6.7 if classification=='7' else 4.15)

source=geo('13565979');side=geo('11852634');walk=geo('6155426')
prior=LineString([metres(v) for v in previous('13565979')['lines'][0]]);old_side=LineString([metres(v) for v in previous('11852634')['lines'][0]])
old_walk=max((LineString([metres(v) for v in line]) for line in previous('6155426')['lines']),key=lambda t:t.length)
start=Point(prior.coords[-1]);start_side=Point(old_side.coords[-1]);start_walk=max([Point(old_walk.coords[0]),Point(old_walk.coords[-1])],key=lambda t:t.x)
end=Point(geo('10464434').coords[-1]);assert end.distance(source)<.002
side_end=Point(side.coords[-1]);assert side_end.distance(source)<.15
# Direction of the existing path is reverse on the source page, so slice toward the x-positive garden approach.
walk_end=Point(walk.coords[0]);
new= slice_from(source,start,end);connector=slice_from(side,start_side,side_end);approach=slice_from(walk,start_walk,walk_end)
width=surveyed_width(prior,'6');side_width=surveyed_width(old_side,'7')
# The production archive area renderer (area/draw.ts) uses 7.4/6.5 m at the exact
# entrances and a 1.6 m footway, not the independent panorama-profile painter's
# measured width. Match that mesh at chainage zero; blend to the observed profile after it.
archive_main=7.4;archive_side=6.5;archive_walk=1.6

def taper(line,start_width,full_width,distance):
 offsets=[0.,line.length,min(line.length,distance)]
 offsets.extend(line.project(Point(p)) for p in list(line.coords)[1:-1])
 stations=[line.interpolate(t).coords[0] for t in sorted(set(offsets))]
 distance_at=sorted(set(offsets)); highs=[];lows=[]
 for i,(x,z) in enumerate(stations):
  L=stations[max(0,i-1)];R=stations[min(len(stations)-1,i+1)]; dx=R[0]-L[0];dz=R[1]-L[1]
  u=distance_at[i];frac=min(1.,u/distance);blend=frac*frac*(3-2*frac)
  w=(start_width+(full_width-start_width)*blend)*.5/math.hypot(dx,dz)
  highs.append((x-dz*w,z+dx*w));lows.append((x+dz*w,z-dx*w))
 return Polygon([*highs,*reversed(lows)])

old_road=unary_union([prior.buffer(archive_main/2,cap_style='flat',join_style='bevel'),old_side.buffer(archive_side/2,cap_style='flat',join_style='bevel')]);
road=unary_union([taper(new,archive_main,width,28.),taper(connector,archive_side,side_width,16.)]).difference(old_road)
old_path=old_walk.buffer(archive_walk*.5,cap_style='flat',join_style='bevel')
paving=approach.buffer(archive_walk*.5,cap_style='flat',join_style='bevel').difference(old_path.union(road.buffer(.10)))
# Preserve old mapped greenery surfaces; add a grass strip only on the east curb where all
# six cameras agree. This narrow shape describes visible ground, not a vegetation survey.
east=new.parallel_offset(width*.5+2.8,'left',join_style='bevel')
assert east.geom_type=='LineString'
verge=east.buffer(2.35,cap_style='flat',join_style='bevel').intersection(box(441,-385,500,-266)).difference(road.buffer(.25).union(paving.buffer(.14)))

bounds={}; groups=defaultdict(lambda:defaultdict(list))

def pack(g,layer):
 x,z,X,Z=g.bounds
 for i in range(math.floor(x/96),math.floor(X/96)+1):
  for k in range(math.floor(z/96),math.floor(Z/96)+1):
   cell=f'x{i}-z{k}';q=g.intersection(box(i*96,k*96,(i+1)*96,(k+1)*96))
   for region in lib['geoms'](q,'Polygon'):
    if region.area<.002:continue
    for t in constrained_delaunay_triangles(region).geoms:
     tri=[[round(v*1000) for v in vertex] for vertex in list(t.exterior.coords)[:3]]
     if len({tuple(v) for v in tri})!=3:continue
     groups[cell][layer].append(tri)
     r=bounds.setdefault(cell,[math.inf,math.inf,-math.inf,-math.inf]); Xs=[v[0]/1000 for v in tri];Zs=[v[1]/1000 for v in tri];r[:]=[min(r[0],*Xs),min(r[1],*Zs),max(r[2],*Xs),max(r[3],*Zs)]
for g,key in [(road,'asphalt'),(paving,'footway'),(verge,'verge')]:pack(g,key)
result=dict(tile=j['tile'],frame=j['frame']['id'],road=['13565979','11852634'],walk='6155426',eastVergeBasis='approximate interior of consistently photographed roadside grass; no curb survey',
 seams=[shortcut(start.coords[0]),shortcut(start_side.coords[0]),shortcut(start_walk.coords[0])],junction=shortcut(side_end.coords[0]),junctionResidualM=round(side_end.distance(source),3),end=shortcut(end.coords[0]),
 lengthsM=[round(new.length,3),round(connector.length,3),round(approach.length,3)],widthsM=[round(width,3),round(side_width,3),archive_walk],seamWidthsM=[archive_main,archive_side,archive_walk],taperM=[28,16],bounds=bounds,groups=groups)
(here/'layout.json').write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'),allow_nan=False)+'\n',encoding='utf-8',newline='\n')
