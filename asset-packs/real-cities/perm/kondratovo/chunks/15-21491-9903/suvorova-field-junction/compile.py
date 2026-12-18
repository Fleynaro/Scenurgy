"""Compile the confirmed southern field junction, without extrapolating the public map axes."""
import argparse,json,math,runpy
from collections import defaultdict
from pathlib import Path
from shapely import constrained_delaunay_triangles
from shapely.geometry import LineString,Point,Polygon,box,shape
from shapely.ops import substring,transform,unary_union

here=Path(__file__).resolve().parent
lib=runpy.run_path(str(here.parents[2]/'area/capture-area.py'))
pa=argparse.ArgumentParser(description=__doc__);pa.add_argument('source_page',type=Path);args=pa.parse_args()
source=json.loads(args.source_page.read_text(encoding='utf-8-sig'));assert source['tile']=='15/21491/9903' and source['frame']['id']=='perm-kondratovo-enu-v1'
prev=json.loads((here.parent/'suvorova-frontage/layout.json').read_text(encoding='utf-8-sig'))
roads={f['source']['id']:f for f in source['features'] if f['source']['layer']=='road' and f['properties'].get('z_level')==0}
def geo(id,cls):
 f=roads[id];assert f['properties']['fc']==cls
 return transform(lib['enu'],shape(f['geometry']))
raw=geo('13565979',6);field=geo('3642986',7);trail=geo('18357094',10)
start=Point(prev['end']);assert start.distance(raw)<.001 and start.distance(Point(raw.coords[-3]))<.001
end=Point(raw.coords[-2]);branch_end=Point(field.coords[4]);junction=Point(field.coords[0]);gap=junction.distance(raw);assert gap<.06
main_width=prev['widthsM'][0];road=LineString([start.coords[0],end.coords[0]]);fork=substring(field,0,field.project(branch_end));
assert fork.coords[0]==junction.coords[0] and list(fork.coords)==list(field.coords)[:5]
# Align the end-caps to the new segment. The old/new segment-angle change is already in the
# archive center line. Fold in the small convex wedge between the two equal-width caps.
old_tangent=LineString([raw.coords[-4],start.coords[0]]);old_half=main_width*.5

def cross(p,q,w):
 a,b=p.coords[0],q.coords[0];dx,dz=b[0]-a[0],b[1]-a[1];m=math.hypot(dx,dz)
 return [(a[0]+k*dz*w/m,a[1]-k*dx*w/m) for k in (-1,1)]
old_cap=cross(start,Point(raw.coords[-4]),old_half)
new_cap=cross(start,end,old_half)
seam=Polygon([old_cap[1],new_cap[0],old_cap[0],new_cap[1]]).convex_hull
main=road.buffer(old_half,cap_style='flat',join_style='bevel').union(seam).difference(old_tangent.buffer(old_half,cap_style='flat',join_style='bevel'))
gravel=fork.buffer(3.1,cap_style='flat',join_style='bevel').difference(main)
# This archive path is retained as a simple packed-earth link, not asserted to be paved.
trail_a=trail.project(start);trail_b=trail.project(end);track=substring(trail,trail_a,trail_b)
track_poly=track.buffer(.75,cap_style='flat',join_style='bevel').difference(main.buffer(.18)).difference(gravel.buffer(.18))
# Both roadside banks show vegetation, but only the near margin is reproduced. Its explicit
# mask cannot fill/relabel any other mapped plot, road or field parcel.
east=road.parallel_offset(old_half+3.1,'left',join_style='bevel').buffer(2.6,cap_style='flat',join_style='bevel')
shoulder=road.parallel_offset(old_half+1.18,'right',join_style='bevel').buffer(.95,cap_style='flat',join_style='bevel').difference(main.buffer(.12)).difference(gravel.buffer(.12))
west=road.parallel_offset(old_half+4.0,'right',join_style='bevel').buffer(2.8,cap_style='flat',join_style='bevel')
grass=unary_union([east,west]).difference(main.buffer(.2).union(gravel.buffer(.45)).union(track_poly.buffer(.20)).union(shoulder.buffer(.13)))

bounds={}; groups=defaultdict(lambda:defaultdict(list))
def pack(g,layer):
 if g.is_empty:return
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
for g,key in [(main,'asphalt'),(gravel,'gravel'),(track_poly,'trail'),(shoulder,'shoulder'),(grass,'verge')]:pack(g,key)

def fmt(line):return [[round(v,5) for v in p] for p in line.coords]
out=dict(tile=source['tile'],frame=source['frame']['id'],sourceIds=['13565979','3642986','18357094'],widths=[main_width,6.2,1.5],main=fmt(road),branch=fmt(fork),walk=fmt(track),junctionResidualM=round(gap,4),lengths=[round(road.length,3),round(fork.length,3),round(track.length,3)],
 photo=['1408460471_649038547_23_1759222357','1408461694_649041478_23_1759222354','1408462875_649044262_23_1759222351','1408464110_649047136_23_1759222348','1408465357_649050044_23_1759222345','1408466568_649052907_23_1759222342'],
 evidence='Main axis and fork are original source; gravel observed at entrance; visible bare shoulder and green margins are approximate. Source path 18357094 coincides with the current asphalt width and is retained as a plan receipt only where it conflicts. The branch continues beyond the rendered last source bend.',bounds=bounds,groups=groups)
(here/'layout.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':'),allow_nan=False)+'\n',encoding='utf-8',newline='\n')
