"""Capture a private HTTP-derived settlement inventory into deterministic geo-tile files.

No live network at runtime. This offline command reads only the supplied, locally
authorized sanitized v1 JSON responses. Shapely >=2.1 performs real polygon
union/intersection and constrained roof triangulation; it is NOT an engine dependency.
"""
import argparse
import hashlib
import json
import math
from collections import defaultdict
from pathlib import Path
import numpy as np
import shapely
from shapely.geometry import shape, Polygon, box, LineString, mapping
from shapely.ops import transform, unary_union, linemerge

ROOT=Path(__file__).resolve().parents[1]
LON,LAT=56.103061,57.977484
A,F=6378137.0,0.0066943799901413165
PHI,LAM=map(math.radians,(LAT,LON))
def ecef(lon,lat):
    s,c=np.sin(lat),np.cos(lat); n=A/np.sqrt(1-F*s*s)
    return n*c*np.cos(lon),n*c*np.sin(lon),n*(1-F)*s
HOME=ecef(LAM,PHI)
def enu(lon,lat,z=None):
    a,b,c=ecef(np.radians(lon),np.radians(lat));dx,dy,dz=a-HOME[0],b-HOME[1],c-HOME[2]
    return -math.sin(LAM)*dx+math.cos(LAM)*dy,-math.sin(PHI)*math.cos(LAM)*dx-math.sin(PHI)*math.sin(LAM)*dy+math.cos(PHI)*dz
def compact(x):
    return json.dumps(x,ensure_ascii=False,allow_nan=False,separators=(',',':'))
def geoms(g,kind):
    if g.is_empty:return
    if g.geom_type==kind:yield g
    elif hasattr(g,'geoms'):
        for p in g.geoms:yield from geoms(p,kind)
def centiline(line,pol):
    a=list(line.coords)
    return [[round(x*100),round(z*100)] for x,z,*_ in a]
def encode_polygon(p):
    rings=[]
    for r in [p.exterior,*p.interiors]:
        ring=[]
        for x,z,*_ in list(r.coords)[:-1]:
            pt=[round(x*100),round(z*100)]
            if not ring or ring[-1]!=pt:ring.append(pt)
        if len(ring)>=3:rings.append(ring)
    if not rings:return None
    # Do not cover holes/concave courtyards with a roof fan. Quantize final
    # vertices after GEOS operations, to 1 cm in ENU, never before selection.
    verts=[pt for ring in rings for pt in ring];ix={tuple(x):n for n,x in enumerate(verts)}
    roof=[];extra=[]
    for t in geoms(shapely.constrained_delaunay_triangles(p),'Polygon'):
        ids=[]
        for x,z in list(t.exterior.coords)[:3]:
            pt=(round(x*100),round(z*100))
            if pt not in ix:ix[pt]=len(verts)+len(extra);extra.append(list(pt))
            ids.append(ix[pt])
        if len(set(ids))==3:roof.extend(ids)
    return {'rings':rings,'roof':roof,**({'extra':extra} if extra else {})}
def tile(frame):return tuple(map(int,frame.split('/')))
def archive_lnglat(col,row,zoom):
    n=2**zoom;lon=col/n*360-180;my=(.5-row/n)*2*math.pi;e=math.sqrt(F);lat=math.atan(math.sinh(my))
    for _ in range(8):lat=math.atan(math.sinh(my+e*math.atanh(e*math.sin(lat))))
    return lon,math.degrees(lat)
def tile_polygon(key):
    z,x,y=tile(key); corners=[(x,y),(x+1,y),(x+1,y+1),(x,y+1)]
    # Shared edges use identical geodetic points across neighboring cells,
    # independent of traversal direction. Four interpolation pieces bound curvature.
    pts=[archive_lnglat(a[0]+(b[0]-a[0])*j/4,a[1]+(b[1]-a[1])*j/4,z)
         for i,a in enumerate(corners) for b in [corners[(i+1)%4]] for j in range(4)]
    return transform(enu,Polygon(pts))
def local_response(root,v):
    if isinstance(v,dict):return v
    p=Path(v);p=(p if p.is_absolute() else root/p).resolve()
    if not p.is_relative_to(root.resolve()):raise ValueError('sourcePath must point to the authorized survey folder')
    if p.suffix.lower()!='.json' or p.stat().st_size>32_000_000:raise ValueError('Expected a compact sanitized source JSON')
    return json.loads(p.read_text(encoding='utf-8-sig'))
def kinds(f):
    layer=f['source']['layer'];p=f.get('properties') or {};cl=str(p.get('class') or p.get('ft_type_name') or '')
    if layer=='vegetation':return 'green',cl
    if layer=='landuse_a' and cl=='urban-roadnet-parking-lot':return 'parking',cl
    if layer!='road':return '',cl
    if cl=='crosswalk':return 'crossing',cl
    if cl in ('10_pedestrian','10_park','stairs'):return 'walk',cl
    if cl.isdigit() and int(cl)<=9:return 'road',cl
    return '',cl
def dump(p,data):
    s=compact(data)+'\n';p.parent.mkdir(parents=True,exist_ok=True)
    if not p.is_file() or p.read_text(encoding='utf-8')!=s:p.write_text(s,encoding='utf-8',newline='\n')
    return hashlib.sha256(s.encode()).hexdigest()
def main():
    args=argparse.ArgumentParser(description=__doc__);args.add_argument('--manifest',required=True);args.add_argument('--destination',type=Path,default=ROOT);opt=args.parse_args()
    mpath=Path(opt.manifest).resolve();m=json.loads(mpath.read_text(encoding='utf-8-sig'));root=opt.destination.resolve()
    if m.get('areaId') is None or not m.get('tiles'):raise ValueError('Expected map area (areaId, outlines, tiles)')
    outlines=m['outlines'];geom=outlines.get('geometry',outlines) if isinstance(outlines,dict) else outlines[0].get('geometry',outlines[0])
    boundary=transform(enu,shape(geom))
    if boundary.is_empty or boundary.area<50 or boundary.area>10_000_000 or not boundary.is_valid:raise ValueError('Invalid or excessive map boundary')
    primary=box(-67,-162,47,-61.641);ref=box(-32,-62,32,12);tiles={};groups=defaultdict(lambda:defaultdict(list));shapes={}
    sources=sorted(m['tiles'],key=lambda t:tile(t.get('key') or t.get('tile')))
    fingerprints={}
    for t in sources:
        key=t.get('key') or t.get('tile'); z,x,y=tile(key)
        if z!=15 or abs(x-21490)>2 or abs(y-9903)>2:raise ValueError('Source not a pilot-area archive page')
        outline=tile_polygon(key).intersection(boundary);shapes[key]=outline
        tiles[key]={'key':key,'buildings':[],'streets':[],'sourceCount':0,'available':False}
        file=t.get('sourcePath') or t.get('response') or t.get('v1')
        if not file:continue
        doc=local_response(mpath.parent,file)
        if doc.get('schema')!='maptogame.street-source.v1' or doc['tile']!=key or doc.get('frame',{}).get('id')!='perm-kondratovo-enu-v1':raise ValueError(f'Wrong v1 source {key}')
        digest=doc.get('source',{}).get('vectorSha256','')
        if len(digest)!=64:raise ValueError('Missing real source archive digest')
        fingerprints[key]=digest;tiles[key]['available']=True
        areaSurface=outline.difference(primary)
        zones=[(0,areaSurface.difference(ref)),(1,areaSurface.intersection(ref))]
        for f in doc.get('features',[]):
            s=f['source'];id=str(s['id']);layer=s['layer'];cl=f.get('properties') or {}
            if layer not in ('building','vegetation','road','landuse_a'):continue
            raw=f.get('geometry')
            if not raw:continue
            g=transform(enu,shape(raw))
            if g.is_empty:continue
            if not g.is_valid:g=shapely.make_valid(g)
            if layer=='building':
                # Preserve original geometry of a house intersecting the owner's red
                # contour. Selection boundary is not an architectural wall.
                # Select complete groups below; adjoining parts of an intersecting
                # building remain intact even outside the nominal red line.
                part=str(s.get('partId') or id);h=cl.get('height');h=float(h) if isinstance(h,(float,int)) and 0<h<500 else None
                for pp in geoms(g,'Polygon'):
                    if pp.area>.15: groups[id][part].append((key,h,pp))
                continue
            kind,clName=kinds(f)
            if not kind:continue
            for phase,zz in zones:
                if zz.is_empty or not g.intersects(zz):continue
                overlap=g.intersection(zz);rec={'id':id,'kind':kind,'cls':clName,'ref':phase}
                if kind in ('green','parking'):
                    polys=[v for p in geoms(overlap,'Polygon') if p.area>.06 and (v:=encode_polygon(p))]
                    if polys:tiles[key]['streets'].append({**rec,'polys':polys})
                else:
                    lines=[centiline(l,None) for l in geoms(overlap,'LineString') if l.length>.04]
                    if lines:tiles[key]['streets'].append({**rec,'lines':lines})
    # A building's original identity survives expansion. For newly discovered
    # groups select one stable source owner, prioritizing the cell covering most
    # selected footprint. Respect the persisted owner when neighboring maps arrive.
    owner_file=root/'area'/'owners.json';owners=json.loads(owner_file.read_text()) if owner_file.is_file() else {}
    owners.update({'105887111':'15/21490/9903','57228419':'15/21490/9903','57228191':'15/21490/9903','105861801':'15/21490/9903'})
    for gid,ps in sorted(groups.items()):
        if not any(p.intersection(boundary).area>1e-6 for bits in ps.values() for _,_,p in bits):continue
        parts=[];allpolys=[];refs=set()
        for pid,frag in sorted(ps.items()):
            refs.update(f[0] for f in frag);hs=sorted(set(v[1] for v in frag if v[1] is not None))
            merged=unary_union([v[2] for v in frag]);pg=[]
            for p in geoms(merged,'Polygon'):
                if p.area>.15 and (en:=encode_polygon(p)):pg.append(en);allpolys.append(p)
            if pg:parts.append({'id':pid,'h':hs[0] if len(hs)==1 else None,'polys':pg,**({'conflictingSourceHeights':hs} if len(hs)>1 else {})})
        if not parts:continue
        outline=unary_union(allpolys)
        owner=owners.get(gid) or max(sorted(refs),key=lambda k:shapes[k].intersection(outline).area)
        if owner not in tiles:raise ValueError(f'Previously assigned owner {owner} missing for {gid}')
        owners[gid]=owner;tiles[owner]['buildings'].append({'id':gid,'refs':sorted(refs),'parts':parts})
    tilesum=[];imports=[];exports=[]
    for i,(key,t) in enumerate(tiles.items()):
        slug=key.replace('/','-');t['sourceCount']=len(t['buildings'])+len(t['streets'])
        t['streets'].sort(key=lambda q:(q['kind'],q['id'],q['ref']))
        path=root/'chunks'/slug/'archive-inventory.json';tsha=dump(path,t)
        geom=encode_polygon(shapes[key]) if shapes[key].geom_type=='Polygon' else None
        tilesum.append({'key':key,'available':t['available'],'digest':fingerprints.get(key),'receiptSha256':tsha,'groups':len(t['buildings']),'surfaces':len(t['streets']),'selectedPolygon':geom['rings'] if geom else []})
        name='t'+str(i);imports.append(f'import {name} from "../chunks/{slug}/archive-inventory.json";');exports.append(name)
    dump(owner_file,owners)
    meta={'areaId':m['areaId'],'frame':'perm-kondratovo-enu-v1','unitsPerMetre':100,'outline':[[[round(x*100),round(z*100)] for x,z in list(p.exterior.coords)[:-1]] for p in geoms(boundary,'Polygon')],
          'extentM2':round(boundary.area,1),'borderUncertaintyM':m.get('registration',{}).get('borderUncertaintyM',13),'tiles':tilesum}
    dump(root/'area'/'manifest.json',meta)
    out=root/'area'/'catalog.generated.ts'; out.write_text('// Generated private local map inventory, sorted by persistent source tile.\n'+'\n'.join(imports)+'\nimport type {AreaTile} from "./types";\nexport const areaTiles=['+','.join(exports)+'] as unknown as readonly AreaTile[];\n',encoding='utf-8',newline='\n')
    print('AREA',m['areaId'],'tiles',len(tiles),'groups',sum(x['groups'] for x in tilesum),'surfaces',sum(x['surfaces'] for x in tilesum),'m2',meta['extentM2'])
if __name__=='__main__':main()
