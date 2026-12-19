"""One offline optical recipe for original Ara GLBs from the pinned exporter.

Classification is by disjoint source islands, wearer axes, measured scale
and UV stations. Neither vertex numbers nor triangle offsets select a role.
The index ranges written below describe the normalised native stream;
they are outputs, never a hand-authored attachment map.
"""
from base64 import b64decode, b64encode
from hashlib import sha256
from json import loads, dumps
from math import dist, hypot, isfinite, cos, sin, pi
from pathlib import Path
from runpy import run_path
from struct import iter_unpack, pack
from sys import argv

HERE=Path(__file__).resolve().parent
extract=run_path(str(HERE/'extract-aviators.py'))['geometry']
# Pins identify the authorised original source, never geometry hints.
PIN='dffcad4e301f887a38b9631360f476deb87a7da3'
PINNED={
    'aviators': ('ara-aviators','2de0208e450a03e9affdfc9e6cabe476fa56a0a544940e615257dcf26d1577b3'),
    'sunglasses': ('sunglasses','f20c8dd6d5f00a4c2a98c5522abdfe097412bb38c52c981acbdd5e5c9483eaa0'),
    'sunglasses_sleek': ('sunglasses_sleek','265d6caddf1dc6e9b22c9b38af1072c3108da01c2887345ce6edc53d4bda1ad2'),
}
def require(condition,what):
    if not condition:raise ValueError(what)
def packed(fmt,items):
    return b64encode(b''.join(pack(fmt,*item) for item in items)).decode()
def unpack(fmt,src,key):return list(iter_unpack(fmt,b64decode(src[key],validate=True)))
def mean(values):return tuple(sum(c)/len(c) for c in zip(*values))

def islands(n,triangles):
    parent=list(range(n))
    def root(i):
        while i!=parent[i]:
            parent[i]=parent[parent[i]];i=parent[i]
        return i
    for a,b,c in triangles:
        require(0<=min(a,b,c) and max(a,b,c)<n,'Invalid optical index')
        for i in [a,b]:parent[root(i)]=root(c)
    groups={}
    for i in range(n):groups.setdefault(root(i),[[],[]])[0].append(i)
    for t in triangles:groups[root(t[0])][1].append(t)
    return list(groups.values())

def classify(ids,pos,uv,is_lens):
    ps=[pos[i] for i in ids]
    signed=mean(ps)[0]
    side='.left' if signed>0 else '.right'
    x,y,z=zip(*ps)
    if is_lens:return 'lens'+side,None
    if min(x)<0<max(x):kind='bridge'
    elif max(z)-min(z)>.055:kind='temple'+side
    elif max(x)-min(x)>.026:kind='rim'+side
    elif max(abs(v) for v in x)<.024:return 'nose.pad'+side,None
    else:raise ValueError('Unrecognised frame island; do not improvise another part')
    stations={}
    for i in ids:
        u,v=uv[i]
        if u<.9999:stations.setdefault(v,[]).append(i)
    rows=[idx for v,idx in sorted(stations.items(),reverse=True)]
    centers=[mean([pos[i] for i in idx]) for idx in rows]
    sides=len(rows[0])
    require(sides>=3 and all(len(r)==sides for r in rows) and len(ids)==len(rows)*(sides+1),'Unsupported chart seam')
    radii=[dist(pos[i],c) for row,c in zip(rows,centers) for i in row]
    width=round(max(radii)*1e6)
    require(300<=width<=5000,'Outside supported eyewear stock')
    mount={'sides':sides,'stations':len(rows),'radiusUm':width}
    if kind.startswith('temple'):
        hinge=max(range(len(rows)),key=lambda k:centers[k][2])
        tip=min(range(len(rows)),key=lambda k:centers[k][2])
        crest=max(range(len(rows)),key=lambda k:abs(centers[k][0]))
        require({hinge,tip}=={0,len(rows)-1} and 0<crest<len(rows)-1,'Unknown optical arm route')
        mount.update(hinge=hinge,rest=crest,end=tip)
    elif kind=='bridge':
        mount['nose']=min(range(len(rows)),key=lambda k:abs(centers[k][0]))
        require(0<mount['nose']<len(rows)-1,'Missing central nose control')
    else:require(dist(centers[0],centers[-1])<1e-6,'Unclosed rim')
    return kind,mount

def align_sweep(ids,pos,uv):
    """A source export can switch its tube basis by half a turn when
    the tangent reaches vertical. Verify a planar phase alignment for
    these same source loops. Do not replace any raw positions or indices:
    later, native prepare() applies this single fixed rotation per loop.
    """
    groups={}
    for i in ids:groups.setdefault(uv[i][1],[]).append(i)
    rows=[idx for v,idx in sorted(groups.items(),reverse=True)]
    c=[mean([pos[i] for i in row if uv[i][0]<.9999]) for row in rows]
    def sub(a,b):return tuple(i-j for i,j in zip(a,b))
    def cross(a,b):return tuple(a[(k+1)%3]*b[(k+2)%3]-a[(k+2)%3]*b[(k+1)%3] for k in range(3))
    def unit(q):return tuple(x/hypot(*q) for x in q)
    m=len(rows)-1
    ref=unit(cross(sub(c[m//2],c[0]),sub(c[3*m//4],c[m//4])))
    result={};normal={}
    for k,row in enumerate(rows):
        t=unit(sub(c[(k+1)%m],c[(k-1)%m]))
        b=unit(cross(t,ref));a=unit(cross(b,t))
        for i in row:
            phase=uv[i][0]*2*pi
            normal[i]=tuple(x*cos(phase)+y*sin(phase) for x,y in zip(a,b))
            r=dist(c[k],pos[i]);result[i]=tuple(x+r*y for x,y in zip(c[k],normal[i]))
    return result,normal

def area(p,a,b,c):
    u=[k-j for j,k in zip(p[a],p[b])]
    v=[k-j for j,k in zip(p[a],p[c])]
    return [u[(i+1)%3]*v[(i+2)%3]-u[(i+2)%3]*v[(i+1)%3] for i in range(3)]

def outward(n,nrm,a,b,c):
    return sum(n[i]*(nrm[a][i]+nrm[b][i]+nrm[c][i]) for i in range(3))>0

def analyse(src,is_lens):
    pos=unpack('<fff',src,'positions');nrm=unpack('<fff',src,'normals')
    uv=unpack('<ff',src,'uv');raw=unpack('<HHH',src,'triangles')
    require(len(pos)==len(nrm)==len(uv)==src['vertexCount'] and len(raw)==src['trianglesCount'],'Incomplete stream')
    require(all(isfinite(v) for row in pos+nrm+uv for v in row) and all(abs(hypot(*n)-1)<1e-4 for n in nrm),'Bad original unit vectors')
    classified=[]
    for ids,faces in islands(len(pos),raw):
        kind,mount=classify(ids,pos,uv,is_lens)
        classified.append([kind,mount,ids,faces])
    bars=[r for r in classified if r[0]=='bridge']
    if len(bars)==2:
        max(bars,key=lambda r:mean([pos[i] for i in r[2]])[1])[0]='top.bar'
    byRole={r[0]:r for r in classified}
    keys=['lens.left','lens.right'] if is_lens else ['rim.left','rim.right','temple.left','temple.right','bridge']
    if bars and len(bars)==2:keys+=['top.bar','nose.pad.left','nose.pad.right']
    require(len(byRole)==len(classified)==len(keys) and set(byRole)==set(keys),'Incomplete or ambiguous support roles')
    addresses=[];parts=[];native=[];chart={}
    for name in keys:
        _,mount,ids,faces=byRole[name]
        if mount:chart[name]=mount
        remap={orig:i+len(addresses) for i,orig in enumerate(ids)}
        first=len(native)*3;deg=0
        bad=[(a,b,c) for a,b,c in faces if any(n:=area(pos,a,b,c)) and not outward(n,nrm,a,b,c)]
        if bad:
            print('Source corner normals disagree with winding:',name,len(bad),'/',len(faces),flush=True)
            require(name.startswith('rim.') and len(bad)<len(faces)/4,'Unsupported original winding mismatch in '+name)
            pp,nn=align_sweep(ids,pos,uv)
            folded=[(a,b,c) for a,b,c in faces if not outward(area(pp,a,b,c),nn,a,b,c)]
            require(not folded,'Rim would still be folded after phase transport: '+str(len(folded)))
            mount.update(phaseTransport=True)
        for a,b,c in faces:
            n=area(pos,a,b,c)
            if not any(n):
                require(name.startswith(('lens.','nose.pad.')),'Degenerate non-polar surface')
                deg+=1;continue

            native.append((remap[a],remap[b],remap[c]))
        require(3*len(native)>first,'Empty optical part')
        parts.append(dict(id=name,vertex=len(addresses),vertices=len(ids),start=first,count=len(native)*3-first,
                          authoredTriangles=len(faces),degenerateIgnored=deg))
        addresses+=ids
    require(len(set(addresses))==len(pos),'Lost original UV corner')
    row=dict(positions=packed('<fff',[pos[i] for i in addresses]),normals=packed('<fff',[nrm[i] for i in addresses]),
        uv=packed('<ff',[uv[i] for i in addresses]),indices=packed('<HHH',native),
        sourceIndicesSha256=src['sourceIndicesSha256'],parts=parts)
    return row,chart

def emit(name,folder,dest):
    stem,expected=PINNED[name]
    raw=(HERE/(stem+'-reference.json')).read_bytes()
    require(sha256(raw).hexdigest()==expected,'Unexpected registration')
    ref=loads(raw)
    require(ref['selector']==name and ref['upstream']==PIN and ref['originalGeometryGenerated'] and
        ref['bodyGeometryExported'] is False and ref['textureImagesExported'] is False,'Wrong provenance')
    labels=[p['material'] for p in ref['components']]
    require(len(labels)==2 and labels[0].endswith(' frame') and labels[1].endswith(' lenses'),'Unavailable original part')
    src=extract(folder/(stem+'.glb'),ref['glbSha256'],set(labels))
    materials=[];placement={}
    for i,label in enumerate(labels):
        mesh,chart=analyse(src['components'][label],i==1)
        # Reversing all GLB ids and face order must recover the same
        # material roles, station charts and offsets (not the same bytes).
        from_source=src['components'][label]
        changed=dict(from_source)
        for prop,fmt in [('positions','<fff'),('normals','<fff'),('uv','<ff')]:
            changed[prop]=packed(fmt,reversed(unpack(fmt,from_source,prop)))
        count=from_source['vertexCount']
        changed['triangles']=packed('<HHH',([count-1-v for v in t] for t in reversed(unpack('<HHH',from_source,'triangles'))))
        other,again=analyse(changed,i==1)
        require(chart==again and mesh['parts']==other['parts'],'Source ordering leaked into landmark detection')
        materials.append(dict(name=label,**mesh))
        placement.update(chart)
    finish=ref.get('originalMaterials') or [
        dict(name=labels[0],color='#d8b25a',roughness=.25,metalness=.85,opacity=1),
        dict(name=labels[1],color='#3b2a1c',roughness=.04,metalness=.3,opacity=.88)]
    package=dict(reference=ref['reference'],upstream=PIN,source=ref['glbSha256'],materials=materials)
    recipe=dict(source=ref['glbSha256'],selector=name,frame=labels[0],lenses=labels[1],placement=placement,finish=finish)
    if name=='aviators':
        # The accepted accessory bytes must be reused, not generated again.
        prior=(dest/'original-aviators.ts').read_text()
        require(loads(prior.split('export default ',1)[1].strip().rstrip(';'))==package,'Changed admitted Aviators mesh')
    else:
        put(dest/('original-'+name+'.ts'),'// Exact Ara export. Authored visible faces only.\nexport default '+dumps(package,separators=(',',':'))+';\n')
    print(name,[(r['id'],r['count']//3) for m in materials for r in m['parts']],placement['temple.left'])
    return recipe
def put(file,content):
    with file.open('x',encoding='utf-8') as f:f.write(content)
if __name__=='__main__':
    require(len(argv)==4,'optical-catalog.py AVIATORS_EXPORT_DIR ADDITIONAL_EXPORT_DIR OUTPUT_WITH_ORIGINAL_AVIATORS_TS')
    first,additional,target=map(Path,argv[1:])
    recipes={name:emit(name,first if name=='aviators' else additional,target) for name in PINNED}
    put(target/'eyewear-recipes.ts','// Auto-classified source roles, UV stations and optical materials.\nexport default '+dumps(recipes,indent=2)+' as const;\n')
