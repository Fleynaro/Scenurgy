"""Rebuild bridge construction recipes from a user-supplied local GLB.
Usage: python survey-profiles.py path/to/reference.glb output/structure-recipes.ts
Optional authoring dependency only: NumPy and Shapely 2.1+. No imagery, UVs,
vertex colours, source buffers, normals or original face order are written.
Each sampled tensor patch is fitted to Bernstein controls; hard brush faces
are unioned into planar outlines. Congruent templates share an instance.
"""
import json,struct,collections,pathlib,numpy as np,sys
import shapely
from shapely.geometry import Polygon
f=open(sys.argv[1],'rb')
f.seek(12); n,t=struct.unpack('<II',f.read(8)); d=json.loads(f.read(n)); n,t=struct.unpack('<II',f.read(8)); b=f.read(n)
def acc(i):
 a=d['accessors'][i];v=d['bufferViews'][a['bufferView']];ct={5123:'<u2',5125:'<u4',5126:'<f4',5121:'u1'}[a['componentType']]; k={'SCALAR':1,'VEC3':3,'VEC2':2,'VEC4':4}[a['type']]
 return np.ndarray((a['count'],k),ct,b,v.get('byteOffset',0)+a.get('byteOffset',0),(v.get('byteStride',k*np.dtype(ct).itemsize),np.dtype(ct).itemsize))
def data(idx):
 nd=d['nodes'][idx];assert not any(k in nd for k in ('rotation','scale','matrix','children')),nd
 for pr in d['meshes'][nd['mesh']]['primitives']:
  yield pr['material'],acc(pr['attributes']['POSITION'])+np.array(nd.get('translation',[0,0,0])),acc(pr['indices']).ravel()
def mt(i):return d['materials'][i]['name'].split('/')[-1].removesuffix('.vertex')
from collections import Counter
def grids(v,it):
 ids=it.reshape(-1,3)
 M=len(ids)
 def quad(i):
  if i+1>=M:return
  a,b,c=ids[i];d,e,f=ids[i+1]
  if a==d and c==e:return a,b,c,f
 def eq(a,b):return a==b or np.linalg.norm(v[a]-v[b])<.014
 i=0
 while i<M:
  cur=quad(i)
  if not cur:yield False,ids[i];i+=1;continue
  first=i; row=[cur];i+=2
  while i<M and (t:=quad(i)) and eq(t[2],row[-1][1]) and eq(t[3],row[-1][0]):row.append(t);i+=2
  rows=[row];W=len(row)
  while i+2*W<=M:
   nextrow=[quad(i+2*k) for k in range(W)]
   if any(not t or not(eq(t[3],prev[2]) and eq(t[0],prev[1])) for t,prev in zip(nextrow,rows[-1])):break
   rows.append(nextrow);i+=2*W
  if len(rows)<2 or W<2:
   for j in range(first,i):yield False,ids[j]
  else:
   gg=np.zeros((len(rows)+1,W+1,3))
   for j,row in enumerate(rows):
    for k,(a,b,c,dd) in enumerate(row):
     gg[j,k]=v[dd];gg[j+1,k]=v[c];gg[j,k+1]=v[a];gg[j+1,k+1]=v[b]
   yield True,gg

materials = {
 2: 'alloy',3:'alloy',4:'panels',5:'graphite',6:'lamp',7:'graphite',8:'panels',9:'lamp',10:'service',11:'bulkhead',12:'graphite',
 17:'interface',19:'lamp',20:'alloy',21:'alloy',35:'frame',36:'projection',37:'projection',38:'projection',39:'projection',40:'glass',
 0:'hatch',1:'hatch',41:'service',42:'door',43:'lamp',44:'lamp',45:'lamp',46:'door',47:'service',49:'amber',
 50:'tube',51:'panels',52:'graphite',53:'frame',54:'guide',55:'bulkhead',56:'panels',57:'graphite',58:'frame',
 59:'ceiling',60:'frame',61:'railCap',62:'rail',63:'deck',64:'grille',65:'threshold',66:'interface',31:'interface',
 67:'guide',68:'guide',69:'service',70:'lamp',71:'bulkhead',72:'panels',73:'lamp'}
names=[];ownerNames=[];templates=[];byTemplate={};placements=[]
def ordinal(seq,item):
 if item not in seq:seq.append(item)
 return seq.index(item)
def room(v):
 return (np.asarray(v)[...,[2,1,0]]-np.array([-76,-6912,8816]))
def owner(node,m,center):
 x,y,z=center/64;side='port' if x<-.05 else 'starboard' if x>.05 else 'center'
 if node<2:return 'door.leaf.'+('starboard' if node==0 else 'port')
 if node==31:return 'glass.'+side+('.upper' if y>1 else '.lower')
 if node!=42:return 'deck.projection.'+str([27,28,29,30].index(node)+1)
 if m in (42,43,44,45,46,49):return 'bulkhead.aft.portal.'+side
 if m==65:return 'deck.aft.threshold'
 if m==59:return 'roof.crown'
 if m in (58,60):return 'visor.mullion.'+side
 if m in (61,62,67):return 'rail.gallery.'+side
 if m==63:return 'deck.'+('command' if y>-.01 else 'operator' if abs(y+.5)<.01 else 'front' if abs(y+1)<.01 else 'pilot' if abs(y+1.5)<.01 else 'riser')+'.'+side
 if m in (31,66,17):return 'bulkhead.aft.instrument.'+side
 if m in (50,51,52,53,54):return 'visor.sill.'+side
 if z<-6.2: return 'bulkhead.aft.service.'+side
 if y>2.65: return 'roof.rib.'+side
 if y<-.48 and z<6.9:return 'deck.skirt.'+side
 if abs(x)>6.4 or z>5:return 'visor.frame.'+side
 return 'deck.plinth.'+side
def add(node,m,kind,pp,center=None):
 if m==48:return
 f=np.asarray(pp);cent=f.mean(0) if center is None else center
 # Eighth export units give 0.00195 m resolution, finer than upholstery seams.
 coords=np.rint(f*8).astype(int);cand=[]
 for mirror in (1,-1):
  for flip in (1,-1):
   trans=np.array([mirror,1,flip])
   oriented=coords*trans
   if kind==0:
    # Planar loops have no designated first corner; the cyclic minimum
    # deduplicates translated plates without reversing their outward normals.
    # Reverse for reflected copies, which restores the canonical winding.
    if mirror*flip<0:oriented=oriented[::-1]
    oriented=np.roll(oriented,-min(range(len(oriented)),key=lambda i:tuple(oriented[i])),axis=0)
   base=oriented[0].copy()
   v=tuple((oriented-base).flatten().tolist())
   cand.append(((kind,*v),base*trans,mirror,flip))
 k,base,sx,sz=min(cand,key=lambda q:q[0])
 if k not in byTemplate:byTemplate[k]=len(templates);templates.append(list(k))
 placements.append([ordinal(names,materials[m]),ordinal(ownerNames,owner(node,m,cent)),byTemplate[k],*base.tolist(),sx,sz])
def quadratic(samples):
 B=np.array([[1.,0,0],[-.5,2,-.5],[0,0,1]])
 C=np.einsum('ip,jq,pqd->ijd',B,B,samples)
 u=3 if np.max(np.linalg.norm(C[1]-(C[0]+C[2])*.5,axis=1))>.04 else 2
 v=3 if np.max(np.linalg.norm(C[:,1]-(C[:,0]+C[:,2])*.5,axis=1))>.04 else 2
 return 10*u+v, C[::(1 if u==3 else 2),::(1 if v==3 else 2)].reshape(-1,3)
def outlines(tris):
 # Collinear faces from the original split brushes carry no useful identity.
 # Project each common oriented plane onto its dominant coordinate pair; union
 # footprints, then lift the genuinely needed contour corners to that plane.
 bins=collections.defaultdict(list);planes={}
 for t in tris:
  t=np.asarray(t);n=np.cross(t[1]-t[0],t[2]-t[0]);l=np.linalg.norm(n)
  if l<.002:continue
  n/=l; v=n@t[0]
  k=(*np.rint(n*1500).astype(int),round(v*15))
  bins[k].append(t);planes[k]=(n,v)
 for k,triangles in bins.items():
  n,c=planes[k];axis=int(np.argmax(np.abs(n)));axes=[i for i in (0,1,2) if i!=axis]
  pp=[Polygon(np.round(t[:,axes],3)) for t in triangles]; area=shapely.union_all(pp,grid_size=.003)
  for poly in shapely.get_parts(area):
   if poly.geom_type!='Polygon' or poly.area<.004:continue
   poly=poly.simplify(.035,preserve_topology=True)
   if not poly.is_valid:poly=poly.buffer(0)
   # A hole cannot be turned into a filled plate. Keep a constrained convex
   # partition for these uncommon coplanar annuli and for re-entrant outlines.
   pieces=[poly] if poly.geom_type=='Polygon' and not poly.interiors and abs(poly.convex_hull.area-poly.area)<.008 else list(shapely.get_parts(shapely.constrained_delaunay_triangles(poly)))
   for piece in pieces:
    if piece.geom_type!='Polygon':continue
    xy=np.array(piece.exterior.coords)[:-1];pts=np.zeros((len(xy),3));pts[:,axes]=xy
    pts[:,axis]=(c-n[axes]@xy.T)/n[axis]
    cent=pts.mean(0);sn=np.cross(pts-cent,np.roll(pts,-1,axis=0)-cent).sum(0)
    if np.dot(sn,n)<0:pts=pts[::-1]
    yield pts
stats=collections.Counter()
for node in (42,31,27,28,29,30,0,1):
 for pr,(m,v,it) in zip(d['meshes'][d['nodes'][node]['mesh']]['primitives'],data(node)):
  if m==48:continue # compiler caulk: no visible finish or legitimate collider
  flats=[]
  for isPatch,g in grids(v,it):
   if not isPatch:
    # Source glTF right hand to +Z-bow room swaps axes, so reverse once.
    flats.append(room(v[g[[0,2,1]]]))
    continue
   h,w=g.shape[:2]
   for y in range(0,h-1,8):
    for x in range(0,w-1,8):
     s=room(g[y:y+9,x:x+9]); assert s.shape==(9,9,3)
     K,control=quadratic(s[::4,::4])
     add(node,m,K,control,s.mean(axis=(0,1)));stats['patches']+=1
     if 36<=m<=39:
      # Projector layout is an affine two-axis mounting calibration, not a
      # vertex UV stream. It locates repeated parametric emitters on each ramp.
      uv=acc(pr['attributes']['TEXCOORD_0'])
      patch=g[y:y+9,x:x+9]
      uvs=np.array([uv[np.argmin(np.linalg.norm(v-p,axis=1))] for p in (patch[0,0],patch[-1,0],patch[0,-1])])
      proj=np.concatenate([uvs[0],uvs[1]-uvs[0],uvs[2]-uvs[0]])
      placements[-1].extend([m-35,*np.rint(proj*1024).astype(int).tolist()])
  for P in outlines(flats):
   add(node,m,0,P);stats['planar outlines']+=1
to=lambda x:json.dumps(x,ensure_ascii=True,separators=(',',':'))
target=pathlib.Path(sys.argv[2])
with target.open('w',encoding='utf-8',newline='\n') as out:
 out.write('/* Generated geometric recipes. Regenerate with survey-profiles.py; no GLB, images or per-source-vertex streams are embedded. */\n')
 out.write('// prettier-ignore\nexport const shellFinishes = '+to(names)+';\n// prettier-ignore\nexport const shellOwners = '+to(ownerNames)+';\n')
 out.write('/** Kind zero denotes a convex planar contour; two digits give the U/V Bernstein control counts of a curved patch. Relative XYZ integers are eighths of one survey unit. */\n// prettier-ignore\nexport const shellProfiles: readonly (readonly number[])[] = [\n')
 for k in templates:out.write('  '+to(k)+',\n')
 out.write('];\n/** Each installation stores finish, semantic owner, shared profile, translation in survey ticks, then transverse/longitudinal reflections. */\n// prettier-ignore\nexport const shellInstances: readonly (readonly number[])[] = [\n')
 for line in placements:out.write('  '+to(line)+',\n')
 out.write('];\n')
print(stats,'profiles',len(templates),'instances',len(placements),'owner groups',len(ownerNames),'bytes',target.stat().st_size)
