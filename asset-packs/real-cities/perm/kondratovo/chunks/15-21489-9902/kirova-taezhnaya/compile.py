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
p.add_argument('--corridor', choices=('kirova-taezhnaya','taezhnaya-raduzhnaya','raduzhnaya-northwest','poputnaya-lesnaya','lesnaya-north-block','lesnaya-west-block','lesnaya-south-block'), default='kirova-taezhnaya')
p.add_argument('--north-page',type=Path)
p.add_argument('--west-page',type=Path)
args = p.parse_args()
page = json.loads(args.source_page.read_text(encoding='utf-8-sig'))
expected_tile='15/21488/9901' if args.corridor in ('poputnaya-lesnaya','lesnaya-north-block','lesnaya-west-block','lesnaya-south-block') else '15/21489/9902'
assert page['tile']==expected_tile and page['frame']['id']=='perm-kondratovo-enu-v1'
destination = here.parent.parent / expected_tile.replace('/','-') / args.corridor
destination.mkdir(parents=True,exist_ok=True)
pages = [page]
if args.corridor == 'raduzhnaya-northwest':
    for path,tile in [(args.north_page,'15/21489/9901'),(args.west_page,'15/21488/9901')]:
        assert path is not None, 'Supply both adjacent HTTP source pages'
        adjacent=json.loads(path.read_text(encoding='utf-8-sig'))
        assert adjacent['tile']==tile and adjacent['frame']['id']==page['frame']['id']
        pages.append(adjacent)
if args.corridor in ('lesnaya-north-block','lesnaya-west-block'):
    assert args.north_page is not None, 'Supply the north HTTP source page'
    adjacent=json.loads(args.north_page.read_text(encoding='utf-8-sig'))
    assert adjacent['tile']=='15/21488/9900' and adjacent['frame']['id']==page['frame']['id']
    pages.append(adjacent)
dalnyaya_page = json.loads((city / 'chunks/15-21490-9902/second-dalnyaya-west/source.json').read_text(encoding='utf-8'))
existing = set(json.loads((city / 'area/owners.json').read_text(encoding='utf-8')))
existing.update(r['id'] for r in dalnyaya_page['owners'])
previous = dalnyaya_page
if args.corridor != 'kirova-taezhnaya':
    previous = json.loads((here / 'source.json').read_text(encoding='utf-8'))
    existing.update(r['id'] for r in previous['owners'])
if args.corridor in ('raduzhnaya-northwest','poputnaya-lesnaya','lesnaya-north-block','lesnaya-west-block','lesnaya-south-block'):
    previous = json.loads((here.parent / 'taezhnaya-raduzhnaya/source.json').read_text(encoding='utf-8'))
    existing.update(r['id'] for r in previous['owners'])
if args.corridor in ('poputnaya-lesnaya','lesnaya-north-block','lesnaya-west-block','lesnaya-south-block'):
    previous = json.loads((here.parent / 'raduzhnaya-northwest/source.json').read_text(encoding='utf-8'))
    existing.update(r['id'] for r in previous['owners'])

if args.corridor in ('lesnaya-north-block','lesnaya-west-block','lesnaya-south-block'):
    previous = json.loads((here.parent.parent / '15-21488-9901/poputnaya-lesnaya/source.json').read_text(encoding='utf-8'))
    existing.update(r['id'] for r in previous['owners'])

if args.corridor=='lesnaya-west-block':
    previous = json.loads((here.parent.parent / '15-21488-9901/lesnaya-north-block/source.json').read_text(encoding='utf-8'))
    existing.update(r['id'] for r in previous['owners'])

if args.corridor=='lesnaya-south-block':
    previous = json.loads((here.parent.parent / '15-21488-9901/lesnaya-west-block/source.json').read_text(encoding='utf-8'))
    existing.update(r['id'] for r in previous['owners'])

def write(name, text):
    (destination / name).write_text(text, encoding='utf-8', newline='\n')

def compact(value):
    return json.dumps(value, separators=(',', ':'), ensure_ascii=False, allow_nan=False)

def local(v):
    return transform(lib['enu'], shape(v['geometry']))

def source(id, layer='road', doc=page):
    return next(f for f in doc['features'] if f['source']['id']==id and f['source']['layer']==layer)

def line(id, label=None, doc=page):
    f = source(id,doc=doc)
    assert f['properties']['fc']==7 and f['properties']['z_level']==0
    if label:
        assert local(f).covers(local(source(label, 'road_label',doc)))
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

def cap_points(at, along, half_width):
    x,z=at
    du,dv=along[0]-x,along[1]-z
    f=half_width/math.hypot(du,dv)
    return [(x+sign*dv*f,z-sign*du*f) for sign in (-1,1)]

junctions = None
page_pieces = None
join_gaps = []
graph_points = None
graph_inputs = None
extra_previous_caps = []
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
elif args.corridor == 'taezhnaya-raduzhnaya':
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
elif args.corridor=='raduzhnaya-northwest':
    road_id='11852078'
    first,mid,last=[line(road_id,doc=doc) for doc in pages]
    entry=node(first,line('12000256','3006439'))
    local_turn=node(first,line('3642972'))
    end=node(last,line('3642954',doc=pages[-1]))
    assert entry.distance(Point(previous['segments'][-1]['points'][-1])) < .001
    a=substring(first,first.project(entry),0)
    b=substring(mid,mid.length,0)
    c=substring(last,last.length,last.project(end))
    page_pieces=[a,b,c]
    pieces=[(road_id,piece) for piece in page_pieces]
    # Adjacent clipped pages are independent measurements; never merge/average the axis.
    for left,right in zip(page_pieces,page_pieces[1:]):
        gap=Point(left.coords[-1]).distance(Point(right.coords[0]))
        assert 0 < gap < .06
        join_gaps.append(round(gap,5))
    axis=unary_union(page_pieces)
    feature_ids=['11852078','12000256','3642972']
    junctions=[dict(road=id,point=[round(v,5) for v in node.coords[0]]) for id,node in
        [('12000256',entry),('3642972',local_turn),('3642954',end)]]
    export_prefix='raduzhnayaNorthwest'
elif args.corridor=='poputnaya-lesnaya':
    outer=line('11852078')
    branch=line('11982577')
    # The label has an extra point 1.08 cm off the original road chord.
    assert branch.buffer(.012).covers(local(source('2922203','road_label')))
    entry=node(outer,line('3642954'))
    turn=node(outer,branch)
    # The first named 10th Lesnaya vertex on this approach is an original vertex
    # inside the connector, not a junction guessed from the image or street label.
    end=Point(local(source('2922203','road_label')).coords[-1])
    assert end.coords[0] in branch.coords
    assert entry.distance(Point(previous['segments'][-1]['points'][-1])) < .001
    a=substring(outer,outer.project(entry),outer.project(turn))
    b=substring(branch,branch.project(turn),branch.project(end))
    assert Point(a.coords[-1]).distance(Point(b.coords[0])) < 1e-8
    axis=LineString([*a.coords,*list(b.coords)[1:]])
    pieces=[('11852078',a),('11982577',b)]
    feature_ids=['11852078','3642954','11982577']
    label_defs=[('3642954',None,entry),('11982577','2887325',turn),('11982577','2922203',end)]
    junctions=[dict(road=id,label=label,point=[round(v,5) for v in node.coords[0]]) for id,label,node in label_defs]
    export_prefix='poputnayaLesnaya'
elif args.corridor=='lesnaya-north-block':
    north=pages[1]
    connector_id='11982577'
    a0=line(connector_id)
    b0,main_n,forest9,first_p,second_p,third_p=[line(id,doc=north) for id in
        ('11982577','11852078','16146576','11982578','3642947','16164327')]
    tag10=local(source('2922203','road_label'))
    entry=Point(tag10.coords[-1])
    assert entry.coords[0] in a0.coords
    assert entry.distance(Point(previous['segments'][-1]['points'][-1])) < .001
    a=substring(a0,a0.project(entry),0)
    b=substring(b0,b0.length,0)
    on_main=node(b0,main_n)
    third=node(third_p,main_n)
    nine=node(forest9,b0)
    first=node(forest9,first_p)
    second=node(second_p,main_n)
    main=substring(main_n,main_n.project(on_main),main_n.project(third))
    branch9=substring(forest9,forest9.project(nine),forest9.project(first))
    branchfirst=substring(first_p,first_p.project(first),first_p.length)
    branchsecond=substring(second_p,second_p.project(second),0)
    pieces=[(connector_id,a),(connector_id,b),('11852078',main),('16146576',branch9),
        ('11982578',branchfirst),('3642947',branchsecond)]
    gap=Point(a.coords[-1]).distance(Point(b.coords[0]))
    assert 0<gap<.06
    join_gaps.append(round(gap,5))
    ids_n=['11982577','11852078','16146576','11982578','3642947','16164327']
    graph_points=[on_main,nine,first,second]
    graph_junctions=[(connector_id,'11852078',on_main), (connector_id,'16146576',nine),
        ('16146576','11982578',first),('11852078','3642947',second),('11852078','16164327',third)]
    junctions=[dict(roads=[road,other],point=[round(v,5) for v in node.coords[0]]) for road,other,node in graph_junctions]
    feature_ids=[connector_id]
    axis=unary_union([geom for _,geom in pieces])
    export_prefix='lesnayaNorthBlock'
elif args.corridor=='lesnaya-west-block':
    north=pages[1]
    main_n,third_p,nine_n,first_p=[line(id,doc=north) for id in ('11852078','16164327','16146576','11982578')]
    nine_s,seven_s=[line(id) for id in ('16146576','20324959')]
    entry=node(main_n,third_p)
    entry_nine=node(nine_n,first_p)
    end_nine=node(nine_s,seven_s)
    prev_main=next(seg for seg in previous['segments'] if seg['id']=='11852078')['points']
    prev_nine=next(seg for seg in previous['segments'] if seg['id']=='16146576')['points']
    assert entry.distance(Point(prev_main[-1]))<.001
    assert entry_nine.distance(Point(prev_nine[-1]))<.001
    outer=substring(main_n,main_n.project(entry),0)
    third=substring(third_p,third_p.project(entry),0)
    a=substring(nine_n,nine_n.project(entry_nine),0)
    b=substring(nine_s,nine_s.length,nine_s.project(end_nine))
    seven=substring(seven_s,seven_s.project(end_nine),0)
    pieces=[('11852078',outer),('16164327',third),('16146576',a),('16146576',b),('20324959',seven)]
    gap=Point(a.coords[-1]).distance(Point(b.coords[0]))
    assert 0<gap<.06
    join_gaps.append(round(gap,5))
    # Two real branches attach to the same previous block at already drawn vertices.
    # Label-layer overlaps and unnamed near-misses are not new road junctions.
    graph_points=[entry,entry_nine,end_nine]
    extra_previous_caps=[(entry.coords[0],prev_main[-2],outer.coords[1]),
        (entry_nine.coords[0],prev_nine[-2],a.coords[1])]
    junctions=[
        dict(roads=['11852078','16164327'],point=[round(v,5) for v in entry.coords[0]]),
        dict(roads=['16146576','11982578'],point=[round(v,5) for v in entry_nine.coords[0]]),
        dict(roads=['16146576','20324959'],point=[round(v,5) for v in end_nine.coords[0]]),
    ]
    feature_ids=['16146576','20324959']
    ids_n=['11852078','16164327','16146576','11982578']
    axis=unary_union([geom for _,geom in pieces])
    export_prefix='lesnayaWestBlock'
else:
    nine,seven=line('16146576'),line('20324959','2922200')
    entry=node(nine,seven)
    old_nine=[seg for seg in previous['segments'] if seg['id']=='16146576'][-1]['points']
    assert entry.distance(Point(old_nine[-1]))<.001
    # The archive has two disconnected strings for 11982578. Keep only the
    # component sharing the actual 9th Lesnaya node; do not bridge to its namesake.
    components=list(lib['geoms'](line('11982578'),'LineString'))
    linked=[f for f in components if set(f.coords).intersection(nine.coords)]
    assert len(linked)==1
    first=linked[0]
    on_first=node(nine,first)
    side_specs=[('3642948','2922199'),('20324960','2922190'),
                ('16164329','2922189'),('7830560','2910695')]
    arms=[(id,line(id,label)) for id,label in side_specs]
    joints=[node(first,g) for _,g in arms]
    approach=substring(nine,nine.project(entry),nine.project(on_first))
    spine=substring(first,first.project(on_first),first.project(joints[-1]))
    for g,j in zip([g for _,g in arms],joints):
        assert min(Point(g.coords[0]).distance(j),Point(g.coords[-1]).distance(j))<.001
    pieces=[('16146576',approach),('11982578',spine)]+[(id,g if g.coords[0]==j.coords[0] else
        LineString(list(g.coords)[::-1])) for (id,g),j in zip(arms,joints)]
    extra_previous_caps=[(entry.coords[0],old_nine[-2],approach.coords[1])]
    graph_points=[on_first,*joints]
    junctions=[dict(roads=[road,other],point=[round(v,5) for v in node.coords[0]]) for road,other,node
        in [('16146576','20324959',entry),('16146576','11982578',on_first),
            *[('11982578',id,j) for (id,_),j in zip(arms,joints)]]]
    feature_ids=['16146576','20324959','11982578',*[id for id,_ in arms]]
    graph_inputs=[(page,feature_ids)]
    axis=unary_union([geom for _,geom in pieces])
    export_prefix='lesnayaSouthBlock'
# Same surveyed-road class width as its predecessor. Use a union across the bend;
# at the precise previous cap, subtract already placed geometry to avoid coplanar faces.
# The predecessor overlapping pieces use the exact triangulated runtime coordinates.
previous_road = unary_union([Polygon([(x/1000,z/1000) for x,z in t])
    for tris in previous['triangles'].values() for t in tris])
surface = axis.buffer(previous['roadWidthM']/2, cap_style='flat', join_style='round')
if page_pieces:
    half=previous['roadWidthM']/2
    pieces_surface=[piece.buffer(half,cap_style='flat',join_style='round') for piece in page_pieces]
    for left,right in zip(page_pieces,page_pieces[1:]):
        caps=cap_points(left.coords[-1],left.coords[-2],half)+cap_points(right.coords[0],right.coords[1],half)
        pieces_surface.append(MultiPoint(caps).convex_hull)
    surface=unary_union(pieces_surface)
if graph_points:
    half=previous['roadWidthM']/2
    road_pieces=[geom.buffer(half,cap_style='flat',join_style='round') for _,geom in pieces]
    road_pieces.extend(pt.buffer(half) for pt in graph_points)
    if join_gaps:
        caps=cap_points(a.coords[-1],a.coords[-2],half)+cap_points(b.coords[0],b.coords[1],half)
        road_pieces.append(MultiPoint(caps).convex_hull)
    surface=unary_union(road_pieces)
if extra_previous_caps:
    half=previous['roadWidthM']/2
    for at,prev_tip,next_tip in extra_previous_caps:
        surface=surface.union(MultiPoint(cap_points(at,prev_tip,half)+cap_points(at,next_tip,half)).convex_hull)
elif junctions:
    # Preserve the continuous intersection skin between two differently oriented caps.
    # This adds a small join on the same road, not a detour or an unverified side road.
    x,z = entry.coords[0]
    before = previous['segments'][-1]['points'][-2]
    after = pieces[0][1].coords[1]
    caps = []
    for u,v in (before,after):
        du,dv = u-x,v-z
        f = previous['roadWidthM']/2/math.hypot(du,dv)
        caps.extend((x+sign*dv*f,z-sign*du*f) for sign in (-1,1))
    surface = surface.union(MultiPoint(caps).convex_hull)
surface = surface.difference(previous_road)
assert surface.union(previous_road).buffer(.002).covers(axis)
assert surface.distance(previous_road) < .001

# Vehicle classification provides a centerline, not a measured road width. In the
# built-up north block the nominal corridor can overlap real footprint edges.
# Trim its shoulders against the captured geometry, never move the centerline or houses.
clearance_checks=[]
clearance_m=.06
if graph_points:
    blockers=[]
    for f in (f for doc in pages for f in doc['features']):
        if f['source']['layer']!='building' or not f.get('geometry'):
            continue
        g=local(f)
        if not g.is_valid:
            g=make_valid(g)
        overlap=surface.intersection(g)
        if overlap.area>.001:
            pt=overlap.representative_point()
            clearance_checks.append(dict(id=f['source']['id'],prohibitedPoint=[round(v,5) for v in pt.coords[0]]))
        if g.distance(surface)<clearance_m:
            blockers.append(g)
    if blockers:
        kept=unary_union(blockers)
        assert not axis.intersects(kept), 'Archived axis itself touches a building; no invented reroute'
        surface=surface.difference(kept.buffer(clearance_m))
        assert surface.union(previous_road).buffer(.002).covers(axis)
        assert surface.intersection(kept).area<1e-6

# Load the nearby complete source groups, never just a crop of each house. Selection is
# in plan only. Every original polygon including holes and all source parts are retained.
groups = defaultdict(list)
for f in (f for doc in pages for f in doc['features']):
    s = f['source']
    if s['layer']=='building' and f.get('geometry') and s['id'] not in existing:
        geom = local(f)
        groups[s['id']].append((s, f['properties'], geom if geom.is_valid else make_valid(geom)))
owners, bounds, road_patches, imports = [], {}, {}, {}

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
    owner=max(group,key=lambda fragment:fragment[2].area)[0]['tile']
    # Preserve one runtime owner even if the source is clipped across two map pages.
    house_path=here.parent.parent / owner.replace('/','-') / args.corridor / f'g{gid}.ts'
    house_path.parent.mkdir(parents=True,exist_ok=True)
    spec=('./' if house_path.parent==destination else f"../../{owner.replace('/','-')}/{args.corridor}/")
    imports[gid]=spec+'g'+gid
    house_path.write_text('import {roughOwner} from "../../../construction/rough-owner";\n'
          f'export const g{gid}=roughOwner({compact(dict(id=gid,parts=parts))} as const,'
          f'{{type:{compact(kind)},suppressBays:true}}, "{owner}");\n',encoding='utf-8',newline='\n')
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
    **({'junctions':junctions} if junctions else {}),
    **(dict(drawnPages=[[doc['tile'],source('11852078',doc=doc)['source']['index'],doc['source']['vectorSha256']] for doc in pages],
          joinGapsM=join_gaps,endRoadSourceIndex=source('3642954',doc=pages[-1])['source']['index']) if page_pieces else {}),
    **(dict(joinGapsM=join_gaps,clearanceM=clearance_m,clearanceChecks=clearance_checks,sourcePages={doc['tile']:[doc['source']['vectorSha256'],
        {id:source(id,doc=doc)['source']['index'] for id in ids}] for doc,ids in (graph_inputs or [(page,feature_ids),(north,ids_n)])})
      if graph_points else {})))+'\n')
index=''.join('import {g'+v['id']+'} from "'+imports[v['id']]+'";\n' for v in owners)
write('houses.ts',index+f'export const {export_prefix}Houses={{'+','.join('"'+v['id']+'":g'+v['id'] for v in owners)+'};\n')
print([(seg['id'],seg['lengthM'],seg['points'][0],seg['points'][-1]) for seg in segments])
print(axis.length,len(owners),sum(r['kind']=='urban-residential' for r in owners),
      sum(h is not None for r in owners for h in r['heights']),sum(h is None for r in owners for h in r['heights']), list(bounds), sum(map(len,road_patches.values())))
