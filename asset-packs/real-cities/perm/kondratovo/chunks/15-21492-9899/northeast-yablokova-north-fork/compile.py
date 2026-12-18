"""Bake two documented tile seams, a real street junction and complete native groups."""
import json, sys
from pathlib import Path
from math import floor
from shapely.ops import substring
from shapely import unary_union, constrained_delaunay_triangles
from shapely.geometry import LineString, Point, Polygon, box

P=Path(__file__).parent
OLD=P.parent.parent/'15-21492-9900'
def read(p):return json.loads(p.read_bytes())
def polygons(g):
 if g.geom_type=='Polygon' and not g.is_empty:
  yield g
 elif hasattr(g,'geoms'):
  for x in g.geoms:yield from polygons(x)
def triangles(g,scale=None):
 def xy(p):
  return [round(v*scale) if scale else round(v,4) for v in p]
 for face in polygons(g):
  for t in constrained_delaunay_triangles(face).geoms:
   if t.area<2e-6:continue
   coords=[xy(p) for p in list(t.exterior.coords)[:3]]
   if Polygon(coords).area>0:yield coords

def main():
 raw=read(P/'source.json')
 window=box(*raw['clipBounds'])
 prior=[]
 outer=read(OLD/'northeast-mulyanka-outer/source.json')
 for cell in outer['cells'].values():
  prior.extend(Polygon(t) for k in ('lane','walk','parking','green') for t in cell.get(k,[]))
 for f in ('generated.json','corridor.generated.json'):
  prior.extend(Polygon([(e/1000,n/1000) for e,n in t])
   for ts in read(OLD/'northeast-mulyanka-boundary-extension'/f)['road'].values() for t in ts)
 old=unary_union([p for p in prior if p.intersects(window) and p.is_valid])
 measured={}
 mask=[]
 for i,parts in raw['build'].items():
  assert i not in outer['groups']
  faces=[Polygon(p['rings'][0],p['rings'][1:]) for p in parts]
  assert all(f.is_valid and window.contains(f) and f.area>2 for f in faces)
  for face in faces:
   assert not any(face.intersection(earlier).area>.002 for earlier in mask)
  mask.extend(faces)
  e,n,E,N=unary_union(faces).bounds
  roof=[list(triangles(f)) for f in faces]
  assert all(abs(sum(Polygon(t).area for t in ts)-f.area)<.002 for f,ts in zip(faces,roof))
  measured[i]=dict(cell=f"x{floor((e+E)/192)}-z{floor((n+N)/192)}",bounds=[e,n,E,N],roofs=roof)
 house_mask=unary_union(mask)
 axes={k:LineString(r['vertices']) for k,r in raw['roads'].items()}
 roadAxes={k:a for k,a in axes.items() if not raw['roads'][k]['sourceClass'].startswith('10_')}
 bed=lambda a,w:a.buffer(w/2,quad_segs=3,cap_style='flat',join_style='round')
 # Only the surveyed centreline is displayed where even the nominal corridor
 # would conflict with an exact building footprint or minimum clearance.
 patches=[]
 axis_only=[]
 min_interior_paved=None
 review=raw["widthReview"]
 for k,a in roadAxes.items():
  width=raw["roads"][k]["widthM"]
  if k!=review["road"]:
   patches.append(bed(a,width))
   continue
  start=a.project(Point(review["start"]))
  risky=substring(a,start,a.length).intersection(house_mask.buffer(width/2+review["requiredClearanceM"]))
  intervals=[]
  stack=[risky]
  while stack:
   r=stack.pop()
   if hasattr(r,"geoms"):stack.extend(r.geoms)
   elif r.geom_type=="LineString" and not r.is_empty:
    ends=sorted(a.project(Point(v)) for v in (r.coords[0],r.coords[-1]))
    intervals.append((max(start,ends[0]-.75),min(a.length,ends[1]+.75)))
  # Do not place isolated short squares of guessed pavement between two
  # unknown-width intervals. Keep the centreline through the whole unclear
  # reach instead. Existing connected pavement to the south stays intact.
  min_paved_run=2*width
  merged=[]
  for lo,hi in sorted(intervals):
   if merged and lo-merged[-1][1]<min_paved_run:
    merged[-1]=(merged[-1][0],max(hi,merged[-1][1]))
   else:merged.append((lo,hi))
  if merged and a.length-merged[-1][1]<min_paved_run:
   merged[-1]=(merged[-1][0],a.length)
  cursor=0
  for lo,hi in merged:
   if hi<=cursor:continue
   if lo>cursor:
    if cursor:
     length=lo-cursor
     assert length>=min_paved_run
     min_interior_paved=length if min_interior_paved is None else min(length,min_interior_paved)
    patches.append(bed(substring(a,cursor,lo),width))
   axis_only.append(substring(a,max(lo,cursor),hi))
   cursor=hi
  if cursor<a.length:patches.append(bed(substring(a,cursor,a.length),width))
 assert axis_only
 seams={}
 for q in raw['sourceTileSeams']:
  a=raw['roads'][q['a']];b=raw['roads'][q['b']]
  p=a['vertices'][-1];r=b['vertices'][0]
  gap=LineString([p,r])
  assert 0<gap.length<.05, q
  seams[q['a']+'/'+q['b']]=round(gap.length,5)
  # Rejoin the two original ends by blending their actual cross sections.
  # A separate horizontal overlay based only on the gap direction could leave
  # triangular cracks at an oblique page boundary.
  left=bed(LineString([a['vertices'][-2],p]),a['widthM'])
  right=bed(LineString([r,b['vertices'][1]]),b['widthM'])
  overlap=Point(p).buffer(max(a['widthM'],b['widthM'])*.8)
  bridge=unary_union([left.intersection(overlap),right.intersection(overlap)]).convex_hull
  patches.append(bridge)
 for q in raw['junctions']:
  assert all(q['at'] in raw['roads'][k]['vertices'] for k in (q['a'],q['b']))
 road=unary_union(patches).difference(unary_union([old,house_mask]))
 walk=unary_union([bed(a,raw['roads'][k]['widthM']) for k,a in axes.items() if k not in roadAxes])
 walk=walk.difference(unary_union([old,road,house_mask]))
 axis=unary_union([bed(a,review["axisMarkWidthM"]) for a in axis_only]).difference(unary_union([old,road,walk,house_mask]))
 paved=unary_union([old,road,walk,axis])
 pinfo=raw["reviewedSouthInfill"]["garageApron"]
 frame=raw["build"][pinfo["group"]][0]["rings"][0]
 side=pinfo["doorSide"]
 wall=LineString([frame[side],frame[side+1]])
 a,b=[wall.interpolate(x,normalized=True) for x in pinfo["boundsAlongFront"]]
 axis_ref=axes[pinfo["curbAxis"]]
 c,d=[axis_ref.interpolate(axis_ref.project(x)) for x in (a,b)]
 # The threshold and the existing road are visible in both photos. Use the
 # exact facade edge and road axis, with conservatively inferred apron edges.
 apron=Polygon([a,b,d,c]).difference(unary_union([paved,house_mask]))
 assert apron.is_valid and not apron.is_empty
 apron_road_contact=apron.buffer(.003).intersection(road.boundary).length
 apron_wall_contact=apron.buffer(.003).intersection(wall).length
 assert apron_road_contact>4 and apron_wall_contact>4
 green=unary_union([Polygon(v['rings'][0],v['rings'][1:]) for v in raw['vegetation']])
 green=green.difference(unary_union([road,walk,old,house_mask,apron]))
 # At four downloaded stations the main local road shows a modest green
 # shoulder. Reconstruct only the photographed frontage; strips are schematic,
 # not invented lot or fence lines. Connectors without close imagery get none.
 observed=axes["3916727"]
 at=observed.project(Point(1169.6439,2013.3251))
 verge=bed(substring(observed,2,at),5.45).difference(unary_union([old,road,walk,green,house_mask,apron]))
 assert axis.distance(house_mask)>.1, "Diagnostic line must not enter a measured footprint"
 gaps={k:round(a.difference(paved.buffer(.003)).length,5) for k,a in axes.items()}
 assert max(gaps.values())<.015,gaps
 public=raw["publicFrontage"]
 rev=LineString(list(axes[public["street"]].coords)[::-1])
 prior_surface=unary_union([paved,green,verge,apron,house_mask])
 photos={"photoGrass":[],"photoGravel":[]}
 def loc(st,width,side):
  here=rev.interpolate(st); before=rev.interpolate(max(0,st-.03));after=rev.interpolate(min(rev.length,st+.03))
  dx=after.x-before.x;dz=after.y-before.y;length=LineString([before,after]).length
  return (here.x-side*width*dz/length,here.y+side*width*dx/length)
 for band in public["strips"]:
  ss=band["stations"];ws=band["widths"]
  inside=[loc(t,1.66,band["side"]) for t in ss]
  outside=[loc(t,u,band["side"]) for t,u in zip(ss,ws)]
  shell=Polygon(inside+outside[::-1])
  assert shell.is_valid
  photos[band["surface"]].append(shell.difference(prior_surface))
 photo_gravel=unary_union(photos["photoGravel"])
 photo_grass=unary_union(photos["photoGrass"]).difference(photo_gravel)
 assert photo_grass.area>25 and photo_gravel.area>20
 kit={}; public_measurements={}
 for f in public["fixtures"]:
  at=Point(f["at"]);fc=at.buffer(.22)
  assert fc.distance(paved)>.15 and fc.distance(house_mask)>.5, f["id"]
  public_measurements[f["id"]]=round(fc.distance(paved),4)
  kit[f["id"]]=f"x{floor(at.x/96)}-z{floor(at.y/96)}"
  if 'braceFoot' in f:
   brace=LineString([f['at'],f['braceFoot']]).buffer(.11)
   assert brace.distance(paved)>.35 and brace.distance(house_mask)>.45, f["id"]
 hedge=LineString(public["hedge"]["endpoints"])
 hedge_guard=hedge.buffer(1.05)
 assert hedge_guard.distance(paved)>.75 and hedge_guard.distance(house_mask)>.35
 hedge_middle=hedge.interpolate(.5,normalized=True)
 hedge_cell=f"x{floor(hedge_middle.x/96)}-z{floor(hedge_middle.y/96)}"
 union=unary_union([road,walk,green,axis,verge,apron,photo_grass,photo_gravel])
 overlap_old=union.intersection(old).area
 overlap_house=union.intersection(house_mask).area
 assert overlap_old<1e-8 and overlap_house<1e-8
 contact=road.buffer(.002).intersection(old.boundary).intersection(Point(raw['roads']['7678982']['vertices'][0]).buffer(8)).length
 assert contact>5, contact
 cells={};bounds={}
 def grow(k,x,z):
  a=bounds.get(k,[x,z,x,z]);bounds[k]=[min(a[0],x),min(a[1],z),max(a[2],x),max(a[3],z)]
 for e in range(floor(window.bounds[0]/96),floor(window.bounds[2]/96)+1):
  for n in range(floor(window.bounds[1]/96),floor(window.bounds[3]/96)+1):
   k=f'x{e}-z{n}';chunk=box(e*96,n*96,(e+1)*96,(n+1)*96)
   for label,geom in [('road',road),('walk',walk),('green',green),('axis',axis),('verge',verge),('apron',apron),('photoGrass',photo_grass),('photoGravel',photo_gravel)]:
    ts=list(triangles(geom.intersection(chunk),1000))
    if not ts:continue
    cells.setdefault(k,{})[label]=ts
    for t in ts:
     for e0,n0 in t:grow(k,e0/1000,n0/1000)
 for d in measured.values():
  e,n,E,N=d['bounds'];grow(d['cell'],e,n);grow(d['cell'],E,N)
 for f in public["fixtures"]:
  ke=kit[f["id"]]
  for x,z in [f["at"]]+([f["braceFoot"]] if "braceFoot" in f else []):
   grow(ke,x-.55,z-.55);grow(ke,x+.55,z+.55)
 e,n,E,N=hedge_guard.bounds
 grow(hedge_cell,e,n);grow(hedge_cell,E,N)
 out=dict(cells=cells,bounds=bounds,houses=measured,publicKit=kit,hedgeCell=hedge_cell,metrics=dict(
  photoGrassM2=round(photo_grass.area,4),photoGravelM2=round(photo_gravel.area,4),fixtureClearanceM=public_measurements,sourceRoadM=round(sum(x.length for x in roadAxes.values()),4),
  sourceWalkM=round(sum(a.length for k,a in axes.items() if k not in roadAxes),4),roadM2=round(road.area,4),
  walkM2=round(walk.area,4),greenM2=round(green.area,4),photoVergeM2=round(verge.area,4),photoApronM2=round(apron.area,4),photoApronRoadContactM=round(apron_road_contact,4),photoApronWallContactM=round(apron_wall_contact,4),axisOnlyM=round(sum(x.length for x in axis_only),4),axisClearanceM=round(axis.distance(house_mask),4),minInteriorPavedM=round(min_interior_paved,4) if min_interior_paved is not None else None,garageOrHouseGroups=len(measured),parts=len(mask),
  seamMeters=seams,southernContactM=round(contact,4),gapsM=gaps,previousSurfaceOverlapM2=round(overlap_old,9),houseOverlapM2=round(overlap_house,9)))
 data=(json.dumps(out,sort_keys=True,separators=(',',':'),ensure_ascii=False)+'\n').encode()
 if '--check' in sys.argv:
  assert (P/'generated.json').read_bytes()==data,'north fork changed'
 else:(P/'generated.json').write_bytes(data)
 print(out['metrics'],list(bounds))
if __name__=='__main__':main()
