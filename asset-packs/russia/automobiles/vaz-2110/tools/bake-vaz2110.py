import sys, struct, json, hashlib, base64
from pathlib import Path
from collections import defaultdict
from math import sqrt
src = Path(sys.argv[1]).read_bytes()
assert hashlib.sha256(src).hexdigest() == '0e681207002b8fc7f72cd98c579464db3ed4ec5d01cf160cfe46852ecb63f744'
assert src[:4] == b'glTF'
jlen=struct.unpack_from('<I',src,12)[0]
doc=json.loads(src[20:20+jlen])
def read(ai):
 a=doc["accessors"][ai]; b=doc["bufferViews"][a["bufferView"]]
 assert a["type"] in ("VEC3","SCALAR")
 fmt="<"+{5126:"fff",5125:"I",5123:"H"}[a["componentType"]]
 step=struct.calcsize(fmt)
 assert b.get('byteStride',step)==step
 start=28+jlen+b.get("byteOffset",0)+a.get("byteOffset",0)
 return list(struct.iter_unpack(fmt,memoryview(src)[start:start+a["count"]*step]))
def mesh(k):
 p=doc['meshes'][k]['primitives'][0]
 P=read(p['attributes']['POSITION'])
 N=read(p['attributes']['NORMAL'])
 I=[i for i, in read(p['indices'])]
 F=list(zip(I[0::3],I[1::3],I[2::3]))
 return P,N,F
def groups(P,F):
 parents=list(range(len(P)))
 def root(a):
  while a!=parents[a]:
   parents[a]=parents[parents[a]];a=parents[a]
  return a
 seen={}
 for i,p in enumerate(P):
  key=tuple(round(q*1e5) for q in p)
  j=seen.setdefault(key,i)
  if j!=i:parents[i]=j
 for a,b,c in F:
  parents[root(b)]=parents[root(a)]=root(c)
 C=defaultdict(list)
 for f in F: C[root(f[0])].append(f)
 for k,v in enumerate(sorted(C.values(),key=len,reverse=True)):
  pts=tuple(zip(*(P[i] for face in v for i in face)))
  lo,hi=tuple(map(min,pts)),tuple(map(max,pts))
  yield k,lo,hi,v
def report():
 for k in [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,51,52,53,54,55,59,62,68,71,72,73,74,75,76,77,78,79,81,84,85,86]:
  P,N,F=mesh(k)
  for j,lo,hi,v in groups(P,F):
   print(f'{k:02d}.{j:02d}',len(v),' '.join('%d'%round(x*1000) for x in lo+hi))
if __name__=='__main__' and len(sys.argv)==2:
 report(); sys.exit()

# Extract only rigid sheets. No UVs, source textures, original material library,
# steering, drive train, seats, undercarriage, or animation clips are copied.
out=Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
data=defaultdict(list)
for k in [0,1,2,3,4,5,6,7,8,9,15,16,21,22,24,25,26,28,29,32,34,35,38,40,41,44,46,47,50,52,54,72,73,74,79,80,81,85,86]:
 P,N,F=mesh(k)
 shift = -.09 if 20<=k<=26 else 0
 for j,lo,hi,group in groups(P,F):
  for face in group:
   x,y,z=[sum(P[i][c] for i in face)/3 for c in range(3)]
   s='left' if x<0 else 'right'
   d=s+('FrontDoor' if k in (28,29,32,40,41,44) else 'RearDoor')
   side='cabin.'+s+'.'
   role={
    0:'bonnet:skin',1:'bonnet:plastic',3:'boot:body',4:'boot:plastic',5:'boot.rightReverse:white',
    7:'front.inlet:void',8:'front:chin',9:'front:beam',15:'rear:chin',16:'rear:beam',
    21:'front.right.indicator:amber',22:'front.left.indicator:amber',
    26:s+'Quarter:skirt',28:d+':skirt',34:d+':skirt',40:d+':skirt',46:d+':skirt',
    29:d+':door',35:d+':door',41:d+':door',47:d+':door',
    32:side+'front:glass',38:side+'rear:glass',44:side+'front:glass',50:side+'rear:glass',
    52:s+'Sill:skirt',54:'body:void',
    72:'rear.'+s+'.indicator:reflector',73:'rear.'+s+':red',
    74:'front.'+s+(':head' if j<2 else '.indicator:corner'),
    79:'rightFender.rightRepeater:corner',80:'leftFender.leftRepeater:corner',
    81:'cabin.backlight:glass' if j==0 else side+'quarter:glass',85:'cabin.windshield.seal:rubber',
    86:'cabin.windshield:glass',
   }.get(k)
   if k==2:
    if j in (0,5): role='boot.lock:chrome' if j==5 else 'boot.lock:plastic'
    elif j<21: role='boot.'+s+'Badge:'+('plastic' if j in (1,8,9) else 'chrome')
   if k==6: role='boot.reflex:reflex' if j==0 else 'boot.'+s+'Reverse:red'
   if k==7:
    if j in (1,2) or j==0:role='front.'+s+'Duct:gunmetal'
    if j in (5,6):role='front.'+s+'Duct:plastic'
   if k==24:
    if j==0:
     if z<-.717 and abs(x)<.67:role='cabin:roof'
     elif y<-.9:role=s+'Fender:body'
     elif y>2.32:role='tailPanel:body'
     elif y>.98:role=s+'Quarter:quarter'
     elif z<-.28:role='cabin:post'
     else:role=s+'Sill:sill'
    if j==1:role='front.grille:body'
    if j in (2,3):role=s+'Fender:body'
    if j==6:role='rightQuarter:body'
    if j==7:role='tailPanel:body'
    if j in (8,9):role=side+'pillarB:post'
    if j>=10:role='nosePanel:body'
   if k==25:
    if j==0: role='body:rubber'
    if j==1: role='cabin.windshield.seal:rubber'
    if 2<=j<=5: role='cabin:rubber'
    if j==7: role='cabin.backlight.seal:rubber'
    if j in (8,16):role='front.grille.badge:chrome' if j==8 else 'front.grille.badge:plastic'
    if j in (19,20):role=side+'quarter.seal:rubber'
    if j in (29,30):role='rear.'+s+':rubber'
    if 52<=j<=58:role='front.grille:void'
   if not role:continue
   for mirror in ([-1,1] if k==5 else [1]):
    vv=[]
    for i in (face if mirror==1 else tuple(reversed(face))):
     a,b,c=P[i];u,v,w=N[i]
     # Vehicle frame: left +X, up +Y, forward +Z. Common unit scale and
     # world orientation cancel. Retain the chassis' local 9 cm correction.
     vv.append(tuple(round(q*10000) for q in (-a*mirror,-c,-b-shift))+tuple(round(q*127) for q in (-u*mirror,-w,-v)))
    data[role.replace('right','left') if mirror==-1 else role].append(tuple(vv))
def sheet(faces,step):
 # Simplify only by welding to shared bins, preserving material boundaries,
 # centreline and bumper tuning datums. No source UV seams are required.
 verts={};idx=[]
 for tri in faces:
  tv=[]
  for v in tri:
   co=v[:3]
   if step:
    def cell(x):return round(x/step)*step
    co=tuple(map(cell,co))
   tv.append(co+v[3:])
  pts=[v[:3] for v in tv]
  p,q,r=pts
  u=[a-b for a,b in zip(q,p)];v=[a-b for a,b in zip(r,p)]
  norm=[u[i-2]*v[i-1]-v[i-2]*u[i-1] for i in range(3)]
  if sum(k*k for k in norm)<8: continue
  for w in tv:
   idx.append(verts.setdefault(w,len(verts)))
 if not idx:return ''
 raw=struct.pack('<H',len(verts))+b''.join(struct.pack('<hhhbbb',*v) for v in verts)+struct.pack('<%dH'%len(idx),*idx)
 return base64.b64encode(raw).decode()
lines=['// Generated rigid surface coordinates. Regenerate with the matching source and tools/bake-vaz2110.py.',
 '// Source, attribution, transform and omissions: see SOURCE.md. No UVs or source images.',
 'export const panels:readonly [string,string,string,string,string][]=[']
totals=[0,0,0]
for key,faces in data.items():
 part,paint=key.split(':')
 raw=[sheet(faces,step) for step in (0,305,781)]
 counts=[]
 for i,g in enumerate(raw):
  b=base64.b64decode(g)
  n=(len(b)-2-9*int.from_bytes(b[:2],'little'))//6 if b else 0
  counts.append(n);totals[i]+=n
 print(part,paint,counts,*(f'{min(v[j] for face in faces for v in face)}:{max(v[j] for face in faces for v in face)}' for j in range(3)))
 lines.append(json.dumps([part,paint,*raw],separators=(',',':'))+',')
print('TOTAL',totals)
(out/'panels.ts').write_text('\n'.join(lines+ ['];','']))
