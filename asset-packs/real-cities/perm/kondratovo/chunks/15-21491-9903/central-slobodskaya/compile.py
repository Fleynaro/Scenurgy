"""Compile the archive-only southeast extensions from a local HTTP receipt."""
import argparse
import json
import math
import runpy
from collections import defaultdict
from pathlib import Path

from shapely import constrained_delaunay_triangles, make_valid
from shapely.geometry import LineString, MultiPoint, Point, Polygon, box, shape
from shapely.ops import substring, transform, unary_union

here=Path(__file__).resolve().parent
city=here.parents[2]
lib=runpy.run_path(str(city/'area/capture-area.py'))
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('source_page',type=Path)
p.add_argument('--corridor',choices=('central-slobodskaya','slobodskaya-svetlaya','sportivnaya-nikolskaya'),default='central-slobodskaya')
p.add_argument('--south-page',type=Path)
p.add_argument('--east-page',type=Path)
args=p.parse_args()
out=here.parent/args.corridor
out.mkdir(exist_ok=True)
evidence_file=out/'facade-evidence.json'
facades=json.loads(evidence_file.read_text(encoding='utf-8-sig')) if evidence_file.exists() else {}
page=json.loads(args.source_page.read_text(encoding='utf-8-sig'))
assert page['tile']=='15/21491/9903' and page['frame']['id']=='perm-kondratovo-enu-v1'
pages=[page]
if args.corridor=='sportivnaya-nikolskaya':
    for path,tile in [(args.south_page,'15/21491/9904'),(args.east_page,'15/21492/9903')]:
        assert path is not None, 'Supply both adjacent HTTP source pages'
        adjacent=json.loads(path.read_text(encoding='utf-8-sig'))
        assert adjacent['tile']==tile and adjacent['frame']['id']==page['frame']['id']
        pages.append(adjacent)
old=json.loads((here.parent/'archive-inventory.json').read_text(encoding='utf-8'))
legacy=set(json.loads((city/'area/owners.json').read_text(encoding='utf-8')))
bulk=city/'chunks/15-21491-9901/southwest-mid-archive/survey.json'
if bulk.exists():
    legacy.update(json.loads(bulk.read_text(encoding='utf-8'))['owners'])

previous=None
if args.corridor in ('slobodskaya-svetlaya','sportivnaya-nikolskaya'):
    previous=json.loads((here/'source.json').read_text(encoding='utf-8'))
    legacy.update(o['id'] for o in previous['owners'])

if args.corridor=='sportivnaya-nikolskaya':
    previous=json.loads((here.parent/'slobodskaya-svetlaya/source.json').read_text(encoding='utf-8'))
    legacy.update(o['id'] for o in previous['owners'])

def write(name,value):
    (out/name).write_text(value,encoding='utf-8',newline='\n')

def compact(value):
    return json.dumps(value,ensure_ascii=False,allow_nan=False,separators=(',',':'))

def get(id,layer='road',doc=page):
    return next(f for f in doc['features'] if f['source']['id']==id and f['source']['layer']==layer)

def geometry(f):
    g=transform(lib['enu'],shape(f['geometry']))
    return g if g.is_valid else make_valid(g)

def road(id,label=None,doc=page):
    f=get(id,doc=doc)
    assert f['properties']['fc']==7 and f['properties']['z_level']==0
    g=geometry(f)
    if label is not None:
        assert g.equals(geometry(get(label,'road_label',doc)))
    return g

def joint(a,b):
    common=set(a.coords)&set(b.coords)
    assert len(common)==1
    return Point(common.pop())

def point(x,z):
    return [round(x,5),round(z,5)]

def cell_id(x,z):
    return f'x{math.floor(x/96)}-z{math.floor(z/96)}'

def cap(p,peer,half):
    dx,dz=peer[0]-p[0],peer[1]-p[1]
    scale=half/math.hypot(dx,dz)
    return [(p[0]+sign*dz*scale,p[1]-sign*dx*scale) for sign in (-1,1)]

source_links=[]
join_gaps=[]
extra_junctions=[]
if previous is None:
    central=road('3495707','7155')
    slobod=road('16017385','7148')
    svetlaya=road('12000279','7152')
    turn=joint(central,slobod)
    south=joint(slobod,svetlaya)
    old_central=next(f for f in old['streets'] if f['kind']=='road' and f['id']=='3495707')
    assert old_central['cls']=='7' and len(old_central['lines'])==1
    width=6.5  # Source class-7 display width, not a surveyed curb-to-curb width.
    old_line=[(x/100,z/100) for x,z in old_central['lines'][0]]
    entry=Point(old_line[-1])
    residual=entry.distance(central)
    assert residual<.01
    central_tail=substring(central,central.project(entry),central.length)
    new_central=LineString([entry.coords[0],*list(central_tail.coords)[1:]])
    new_slobod=substring(slobod,slobod.project(turn),slobod.project(south))
    assert turn.coords[0] in new_central.coords
    assert Point(new_slobod.coords[0]).distance(turn)<1e-8
    axes=[new_central,new_slobod]
    specs=[('3495707',new_central),('16017385',new_slobod)]
    features=['3495707','16017385','12000279']
    connection=dict(connectionCm=old_central['lines'][0][-1])
    export_prefix='centralSlobodskaya'
    incoming=new_central
    old_asphalt=LineString(old_line).buffer(width/2,cap_style='flat',join_style='bevel')
elif args.corridor=='slobodskaya-svetlaya':
    slobod=road('16017385','7148')
    svetlaya=road('12000279','7152')
    sport=road('16164372','7151')
    turn=joint(slobod,svetlaya)
    stop=joint(slobod,sport)
    prev=previous['segments'][-1]
    assert prev['id']=='16017385'
    old_line=prev['points']
    entry=Point(old_line[-1])
    residual=entry.distance(turn)
    assert residual<.001
    extension=substring(slobod,slobod.project(turn),slobod.project(stop))
    incoming=LineString([entry.coords[0],*list(extension.coords)[1:]])
    width=previous['roadWidthM']
    axes=[incoming,svetlaya]
    specs=[('16017385',incoming),('12000279',svetlaya)]
    features=['16017385','12000279','16164372']
    connection=dict(connectionM=old_line[-1])
    export_prefix='slobodskayaSvetlaya'
    old_asphalt=unary_union([Polygon([(x/1000,z/1000) for x,z in tri])
        for tris in previous['triangles'].values() for tri in tris])

else:
    slobod=road('16017385','7148')
    sport=road('16164372','7151')
    nik_id='20325004'
    niko=road(nik_id,'7150')
    nik_s=road(nik_id,'7150',pages[1])
    nik_e=road(nik_id,'7150',pages[2])
    turn=joint(slobod,sport)
    second=joint(slobod,niko)
    extra_junctions=[second]
    prev=previous['segments'][0]
    assert prev['id']=='16017385'
    old_line=prev['points']
    entry=Point(old_line[-1])
    residual=entry.distance(turn)
    assert residual<.001
    extension=substring(slobod,slobod.project(turn),slobod.project(second))
    incoming=LineString([entry.coords[0],*list(extension.coords)[1:]])
    width=previous['roadWidthM']
    specs=[('16017385',incoming),('16164372',sport),(nik_id,niko),(nik_id,nik_s),(nik_id,nik_e)]
    axes=[g for _,g in specs]
    features=['16017385','16164372',nik_id]
    connection=dict(connectionM=old_line[-1])
    export_prefix='sportivnayaNikolskaya'
    old_asphalt=unary_union([Polygon([(x/1000,z/1000) for x,z in tri])
        for tris in previous['triangles'].values() for tri in tris])
    source_links=[(nik_s,niko),(niko,nik_e)]
    for left,right in source_links:
        d=Point(left.coords[-1]).distance(Point(right.coords[0]))
        assert 0<d<.06, 'Do not invent a link between branches'
        join_gaps.append(round(d,5))

axis=unary_union(axes)
# Merge only the displayed ribbons, neither source polyline is rerouted.
# Preserve the old quantized cap exactly and do not render coplanar asphalt in that old cap.
a,b=cap(old_line[-1],old_line[-2],width/2),cap(incoming.coords[0],incoming.coords[1],width/2)
asphalt=unary_union([*(g.buffer(width/2,cap_style='flat',join_style='round') for g in axes),
    MultiPoint(a+b).convex_hull,turn.buffer(width/2),*(j.buffer(width/2) for j in extra_junctions),
    *(MultiPoint(cap(a.coords[-1],a.coords[-2],width/2)+cap(b.coords[0],b.coords[1],width/2)).convex_hull
      for a,b in source_links)])
asphalt=asphalt.difference(old_asphalt)
clearance=.06
nearby=defaultdict(list)
protected=[]
checks=[]
for f in (f for doc in pages for f in doc['features']):
    s=f['source']
    if s['layer']!='building' or not f.get('geometry'):
        continue
    g=geometry(f)
    if g.is_empty:
        continue
    # Keep all parts of an owner once any part places it in the extension corridor.
    if s['id'] not in legacy:
        nearby[s['id']].append((s,f['properties'],g))
    if g.distance(asphalt)<clearance:
        overlap=g.intersection(asphalt)
        if overlap.area>.001:
            checks.append(dict(id=s['id'],prohibitedPoint=point(*overlap.representative_point().coords[0])))
        protected.append(g)
if protected:
    obstacles=unary_union(protected)
    assert not axis.intersects(obstacles), 'Archive centerline itself intersects a footprint'
    asphalt=asphalt.difference(obstacles.buffer(clearance))
    assert asphalt.intersection(obstacles).area<1e-6
assert asphalt.distance(old_asphalt)<.001
assert asphalt.union(old_asphalt).buffer(.002).covers(axis)

owners=[]
imports={}
bounds={}
patches={}

def bound(cid,bb):
    w,s,e,n=bb
    prior=bounds.get(cid,[w,s,e,n])
    full=[min(w,prior[0]),min(s,prior[1]),max(e,prior[2]),max(n,prior[3])]
    bounds[cid]=[(math.floor if m<2 else math.ceil)(v*100)/100 for m,v in enumerate(full)]

for gid,group in sorted(nearby.items()):
    region=unary_union([g for _,_,g in group])
    if region.distance(axis)>36:
        continue
    fragments=[]
    parts=[]
    by_part=defaultdict(list)
    for s,tag,g in group:
        by_part[s['partId']].append((s,tag,g))
    for pid,bits in sorted(by_part.items()):
        hs={float(p['height']) for _,p,_ in bits if p.get('height') and float(p['height'])>0}
        polys=[]
        for s,_,g in bits:
            encoded=[lib['encode_polygon'](item) for item in lib['geoms'](g,'Polygon') if item.area>.15]
            if any(encoded):
                polys.extend(item for item in encoded if item)
                fragments.append([s['tile'],s['index'],s['partId']])
        if polys:
            parts.append(dict(id=pid,h=next(iter(hs)) if len(hs)==1 else None,polys=polys))
    if not parts:
        continue
    bb=region.bounds
    cid=cell_id((bb[0]+bb[2])/2,(bb[1]+bb[3])/2)
    kinds=sorted({p.get('ft_type_name','unknown') for _,p,_ in group})
    kind='urban-residential' if 'urban-residential' in kinds else kinds[0]
    doc=dict(id=gid,parts=parts)
    geo_owner=max(group,key=lambda fragment:fragment[2].area)[0]['tile']
    dest=here.parent.parent / geo_owner.replace('/','-') / args.corridor / f'g{gid}.ts'
    dest.parent.mkdir(parents=True,exist_ok=True)
    spec=('./' if dest.parent==out else f"../../{geo_owner.replace('/','-')}/{args.corridor}/")
    imports[gid]=spec+'g'+gid
    profile=f'{{type:{compact(kind)},suppressBays:true'
    if gid in facades:
        profile+=",baseFacade:"+compact(facades[gid])
    profile+='}'
    dest.write_text('import {roughOwner} from "../../../construction/rough-owner";\n'
          f'export const g{gid}=roughOwner({compact(doc)} as const,'
          f'{profile}, "{geo_owner}");\n',encoding='utf-8',newline='\n')
    owners.append(dict(id=gid,cell=cid,fragments=fragments,heights=[p['h'] for p in parts],kind=kind))
    bound(cid,bb)

for x in range(math.floor(asphalt.bounds[0]/96),math.floor(asphalt.bounds[2]/96)+1):
    for z in range(math.floor(asphalt.bounds[1]/96),math.floor(asphalt.bounds[3]/96)+1):
        clipped=asphalt.intersection(box(96*x,96*z,96*(x+1),96*(z+1)))
        if clipped.area<.001:
            continue
        tris=[]
        for poly in lib['geoms'](clipped,'Polygon'):
            for t in lib['geoms'](constrained_delaunay_triangles(poly),'Polygon'):
                tri=[[round(X*1000),round(Z*1000)] for X,Z in list(t.exterior.coords)[:3]]
                (x1,z1),(x2,z2),(x3,z3)=tri
                if (x2-x1)*(z3-z1)!=(x3-x1)*(z2-z1):
                    tris.append(tri)
        if tris:
            cid=cell_id(96*x+1,96*z+1)
            patches[cid]=tris
            bound(cid,clipped.bounds)
segments=[dict(id=id,lengthM=round(g.length,3),points=[point(*pt) for pt in g.coords])
          for id,g in specs]
write('source.json',compact(dict(frame=page['frame']['id'],page=page['tile'],digest=page['source']['vectorSha256'],
    features={id:get(id)['source']['index'] for id in features},
    roadWidthM=width,roadLengthM=round(sum(g.length for g in axes),3),segments=segments,
    **connection,sourceResidualM=round(residual,5),clearanceM=clearance,
    clearanceChecks=checks,owners=owners,bounds=bounds,triangles=patches,
    **(dict(joinGapsM=join_gaps,sourcePages=[[doc['tile'],get('20325004',doc=doc)['source']['index'],doc['source']['vectorSha256']]
         for doc in pages]) if source_links else {})))+'\n')
entries=''.join('import {g'+v['id']+'} from "'+imports[v['id']]+'";\n' for v in owners)
write('houses.ts',entries+f'export const {export_prefix}Houses={{'+','.join('"'+v['id']+'":g'+v['id'] for v in owners)+'};\n')
print([(seg['id'],seg['lengthM'],seg['points'][0],seg['points'][-1]) for seg in segments])
print(sum(g.length for g in axes),len(owners),sum(r['kind']=='urban-residential' for r in owners),
      sum(h is not None for r in owners for h in r['heights']),sum(h is None for r in owners for h in r['heights']),
      list(bounds),sum(map(len,patches.values())),len(checks))
