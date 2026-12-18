"""First-pass public Kirova–Taezhnaya corridor; offline compiler of one MapToGame v1 page."""
import argparse
import json
import math
import runpy
from collections import defaultdict
from pathlib import Path

from shapely import constrained_delaunay_triangles, make_valid
from shapely.geometry import LineString, MultiPoint, Point, Polygon, box, shape
from shapely.ops import substring, transform, unary_union

here = Path(__file__).resolve().parent
city = here.parents[2]
lib = runpy.run_path(str(city / 'area/capture-area.py'))
p = argparse.ArgumentParser(description=__doc__)
p.add_argument('source_page', type=Path)
p.add_argument('--corridor', choices=('kirova-taezhnaya','taezhnaya-raduzhnaya'), default='kirova-taezhnaya')
args = p.parse_args()
destination = here.parent / args.corridor
destination.mkdir(exist_ok=True)
page = json.loads(args.source_page.read_text(encoding='utf-8-sig'))
assert page['tile'] == '15/21489/9902' and page['frame']['id'] == 'perm-kondratovo-enu-v1'
dalnyaya_page = json.loads((city / 'chunks/15-21490-9902/second-dalnyaya-west/source.json').read_text(encoding='utf-8'))
existing = set(json.loads((city / 'area/owners.json').read_text(encoding='utf-8')))
existing.update(r['id'] for r in dalnyaya_page['owners'])
previous = dalnyaya_page
if args.corridor == 'taezhnaya-raduzhnaya':
    previous = json.loads((here / 'source.json').read_text(encoding='utf-8'))
    existing.update(r['id'] for r in previous['owners'])

def write(name, text):
    (destination / name).write_text(text, encoding='utf-8', newline='\n')

def compact(value):
    return json.dumps(value, separators=(',', ':'), ensure_ascii=False, allow_nan=False)

def local(v):
    return transform(lib['enu'], shape(v['geometry']))

def source(id, layer='road'):
    return next(f for f in page['features'] if f['source']['id']==id and f['source']['layer']==layer)

def line(id, label=None):
    f = source(id)
    assert f['properties']['fc']==7 and f['properties']['z_level']==0
    if label:
        assert local(f).covers(local(source(label, 'road_label')))
    return local(f)

def cell(x,z):
    return f'x{math.floor(x/96)}-z{math.floor(z/96)}'

def vertices(g):
    return [[round(x,5),round(z,5)] for x,z in g.coords]

# Only use shared source vertices, rather than snapping roads arbitrarily to each other.
def node(a,b):
    common = set(a.coords).intersection(b.coords)
    assert len(common)==1
    return Point(common.pop())

junctions = None
if args.corridor == 'kirova-taezhnaya':
    dalnyaya = line('12000272', '7172')
    kirova = line('20324970', '7170')
    outer = line('11852078')
    taezhnaya = line('7830572', '2921805')
    entry = node(dalnyaya, kirova)
    turn = node(kirova, outer)
    end = node(outer, taezhnaya)
    assert entry.distance(Point(previous['roadPoints'][-1])) < .001
    a = substring(kirova, kirova.project(entry), kirova.project(turn))
    b = substring(outer, outer.project(turn), outer.project(end))
    assert Point(a.coords[-1]).distance(Point(b.coords[0])) < 1e-8
    axis = LineString([*a.coords,*list(b.coords)[1:]])
    pieces = [('20324970',a),('11852078',b)]
    feature_ids = ['12000272','20324970','11852078','7830572']
    export_prefix = 'kirovaTaezhnaya'
else:
    outer = line('11852078')
    junction_ids = [
        ('7830572','2921805'), ('3642970','3006451'), ('16164351','3006442'),
        ('20324982','3006441'), ('7949848','3006440'), ('12000256','3006439'),
    ]
    joints = [node(outer,line(road,label)) for road,label in junction_ids]
    measures = [outer.project(pt) for pt in joints]
    assert all(a > b for a,b in zip(measures,measures[1:]))
    entry, end = joints[0], joints[-1]
    assert entry.distance(Point(previous['segments'][-1]['points'][-1])) < .001
    axis = substring(outer, measures[0], measures[-1])
    pieces = [('11852078',axis)]
    feature_ids = ['11852078', *[road for road,_ in junction_ids]]
    junctions = [dict(road=road,label=label,name=source(label,'road_label')['properties']['name'],
        point=[round(v,5) for v in pt.coords[0]]) for (road,label),pt in zip(junction_ids,joints)]
    export_prefix = 'taezhnayaRaduzhnaya'
# Same surveyed-road class width as its predecessor. Use a union across the bend;
# at the precise previous cap, subtract already placed geometry to avoid coplanar faces.
# The predecessor overlapping pieces use the exact triangulated runtime coordinates.
previous_road = unary_union([Polygon([(x/1000,z/1000) for x,z in t])
    for tris in previous['triangles'].values() for t in tris])
surface = axis.buffer(previous['roadWidthM']/2, cap_style='flat', join_style='round')
if junctions:
    # Preserve the continuous intersection skin between two differently oriented caps.
    # This adds a small join on the same road, not a detour or an unverified side road.
    x,z = entry.coords[0]
    before = previous['segments'][-1]['points'][-2]
    after = axis.coords[1]
    caps = []
    for u,v in (before,after):
        du,dv = u-x,v-z
        f = previous['roadWidthM']/2/math.hypot(du,dv)
        caps.extend((x+sign*dv*f,z-sign*du*f) for sign in (-1,1))
    surface = surface.union(MultiPoint(caps).convex_hull)
surface = surface.difference(previous_road)
assert surface.union(previous_road).buffer(.002).covers(axis)
assert surface.distance(previous_road) < .001

# Load the nearby complete source groups, never just a crop of each house. Selection is
# in plan only. Every original polygon including holes and all source parts are retained.
groups = defaultdict(list)
for f in page['features']:
    s = f['source']
    if s['layer']=='building' and f.get('geometry') and s['id'] not in existing:
        geom = local(f)
        groups[s['id']].append((s, f['properties'], geom if geom.is_valid else make_valid(geom)))
owners, bounds, road_patches = [], {}, {}

def bound(cid, bb):
    w,s,e,n = bb
    old = bounds.get(cid, [w,s,e,n])
    # Round outwards: the streaming join must not cull millimetre/centimetre caps.
    vals = [min(w,old[0]),min(s,old[1]),max(e,old[2]),max(n,old[3])]
    bounds[cid] = [(math.floor if k<2 else math.ceil)(v*100)/100 for k,v in enumerate(vals)]

for gid,group in sorted(groups.items()):
    region = unary_union([g for _,_,g in group])
    if region.is_empty or region.distance(axis)>36:
        continue
    part_groups = defaultdict(list)
    for s,tag,geom in group:
        part_groups[s['partId']].append((s,tag,geom))
    parts, fragments = [], []
    for pid,bits in sorted(part_groups.items()):
        h = {float(p['height']) for _,p,_ in bits if p.get('height') and float(p['height'])>0}
        polys = []
        for s,tag,g in bits:
            encoded = [lib['encode_polygon'](v) for v in lib['geoms'](g,'Polygon') if v.area>.15]
            if any(encoded):
                fragments.append([s['tile'],s['index'],s['partId']])
                polys.extend(v for v in encoded if v)
        if polys:
            parts.append(dict(id=pid,h=next(iter(h)) if len(h)==1 else None,polys=polys))
    if not parts:
        continue
    bn=region.bounds
    cid=cell((bn[0]+bn[2])/2,(bn[1]+bn[3])/2)
    kinds=sorted({p.get('ft_type_name','unknown') for _,p,_ in group})
    kind='urban-residential' if 'urban-residential' in kinds else kinds[0]
    write(f'g{gid}.ts','import {roughOwner} from "../../../construction/rough-owner";\n'
          f'export const g{gid}=roughOwner({compact(dict(id=gid,parts=parts))} as const,'
          f'{{type:{compact(kind)},suppressBays:true}}, "15/21489/9902");\n')
    owners.append(dict(id=gid,cell=cid,fragments=fragments,heights=[p['h'] for p in parts],kind=kind))
    bound(cid,bn)

for x in range(math.floor(surface.bounds[0]/96),math.floor(surface.bounds[2]/96)+1):
    for z in range(math.floor(surface.bounds[1]/96),math.floor(surface.bounds[3]/96)+1):
        clipped=surface.intersection(box(96*x,96*z,96*(x+1),96*(z+1)))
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
            cid=cell(96*x+1,96*z+1)
            road_patches[cid]=tris
            bound(cid,clipped.bounds)
segments=[dict(id=id,lengthM=round(g.length,3),points=vertices(g)) for id,g in pieces]
write('source.json',compact(dict(frame=page['frame']['id'],page=page['tile'],digest=page['source']['vectorSha256'],
    features={id:source(id)['source']['index'] for id in feature_ids},
    roadWidthM=previous['roadWidthM'],segments=segments,roadLengthM=round(axis.length,3),owners=owners,bounds=bounds,triangles=road_patches,
    **({'junctions':junctions} if junctions else {})))+'\n')
index=''.join('import {g'+v['id']+'} from "./g'+v['id']+'";\n' for v in owners)
write('houses.ts',index+f'export const {export_prefix}Houses={{'+','.join('"'+v['id']+'":g'+v['id'] for v in owners)+'};\n')
print([(seg['id'],seg['lengthM'],seg['points'][0],seg['points'][-1]) for seg in segments])
print(axis.length,len(owners),sum(r['kind']=='urban-residential' for r in owners),
      sum(h is not None for r in owners for h in r['heights']),sum(h is None for r in owners for h in r['heights']), list(bounds), sum(map(len,road_patches.values())))
