"""Static read-only inspector. Single approved scene hash, no composed layers."""
# OpenUSD crate section layouts: https://github.com/PixarAnimationStudios/OpenUSD/tree/release/pxr/usd/sdf
# Local authorization only: this converter is intentionally NOT a general USD importer.
import zipfile, hashlib, struct, pathlib, sys
SRC=sys.argv[1]
p=pathlib.Path(SRC)
if not __debug__: raise RuntimeError("Run with Python assertions enabled")
assert p.stat().st_size==8725055 and hashlib.sha256(p.read_bytes()).hexdigest()=='635a01bea5a4038028ef1cbc352766ea3298b307c4bcd59541a3a483f3c70bce'
with zipfile.ZipFile(p) as z:
 assert len(z.infolist())==38 and sum(e.file_size for e in z.infolist())<8725055
 f=z.getinfo('scene.usdc')
 assert f.file_size==1872880 and f.compress_type==0
 scene=z.read(f)
assert scene.startswith(b'PXR-USDC\x00\x08')
# Only one LZ4 block appears in each compressed table of this specific crate.
# No executable content, asset paths or external references are loaded.
def expand(src,limit):
 out=bytearray()
 j=0
 def run(v):
  nonlocal j
  if v==15:
   while True:
    x=src[j];j+=1;v+=x
    if x<255:break
  return v
 while j<len(src):
  token=src[j];j+=1
  n=run(token>>4)
  assert j+n<=len(src) and len(out)+n<=limit
  out.extend(src[j:j+n]);j+=n
  if j==len(src):break
  offset=struct.unpack_from('<H',src,j)[0];j+=2
  reps=4+run(token&15)
  assert 0<offset<=len(out) and len(out)+reps<=limit
  for _ in range(reps):out.append(out[-offset])
 return bytes(out)
def val(off,fmt="Q"):
 return struct.unpack_from('<'+fmt,scene,off)[0]
def unpack(off,size):
 assert 0<size<10000000
 n=val(off)
 assert 0<n<=len(scene)-off-8 and scene[off+8]==0
 return expand(scene[off+9:off+8+n],size),off+8+n
def ints(off,n):
 assert 0<n<1000000
 b,end=unpack(off,4+((n+3)//4)+4*n)
 k=4+((n+3)//4);s=0;out=[]
 common=struct.unpack_from("<i",b,0)[0]
 for i in range(n):
  t=(b[4+i//4]>>((i%4)*2))&3
  delta=common if t==0 else struct.unpack_from("<"+'?bhi'[t],b,k)[0]
  k+=[0,1,2,4][t]
  s+=delta;out.append(s)
 assert k==len(b)
 return out,end
toc=val(16);assert val(toc)==6
sec={val(toc+8+i*32,'16s').rstrip(b'\0').decode():val(toc+24+i*32) for i in range(6)}
o=sec['TOKENS']
tok=unpack(o+16,val(o+8))[0].decode().split('\0')
o=sec['FIELDS']
n=val(o);keys,end=ints(o+8,n);values,end=unpack(end,n*8)
fields=[(tok[k],int.from_bytes(values[i*8:i*8+8],'little')) for i,k in enumerate(keys)]
o=sec['FIELDSETS'];fidx,end=ints(o+8,val(o))
o=sec['PATHS'];n=val(o+8)
ids,end=ints(o+16,n);els,end=ints(end,n);jumps,end=ints(end,n)
paths=['']*n
def visit(i,parent):
 while True:
  ident=ids[i]
  assert not paths[ident]
  name=tok[abs(els[i])]
  child=parent+('.' if els[i]<0 else ('/' if parent!='/' else ''))+name if i else '/'
  paths[ident]=child
  jump=jumps[i]
  if jump>0 or jump==-1: visit(i+1,child)
  if jump<0:return
  i+=jump or 1
visit(0,'')
assert all(paths)
o=sec['SPECS'];n=val(o);path,end=ints(o+8,n);idx,end=ints(end,n);types,end=ints(end,n)
spec={}
for j,start,typ in zip(path,idx,types):
 curr=start
 attrs={}
 while fidx[curr]!=-1:
  name,v=fields[fidx[curr]]
  attrs[name]=(v>>48,v&0xffffffffffff)
  curr+=1
 spec[paths[j]]=attrs
meshes=[item[:-7] for item in spec if item.endswith('.points')]

def survey():
 for key in sorted(meshes,key=lambda m:int(m.split('_')[-1])):
  node=key.split('/')[-1]
  mat=paths[val(spec[key+'.material:binding']['targetChildren'][1]+8,'I')].rsplit('/',1)[-1]
  count=val(spec[key+'.faceVertexCounts']['default'][1])
  extent=struct.unpack_from('<6f',scene,spec[key+'.extent']['default'][1]+8)
  parent=key
  T=[int(i%5==0) for i in range(16)]
  while parent:
   if parent+'.xformOp:transform' in spec:
    ty,x=spec[parent+'.xformOp:transform']['default']
    if ty==15:
     M=struct.unpack_from('<16d',scene,x)
     T=[sum(T[4*(j//4)+k]*M[4*k+j%4] for k in range(4)) for j in range(16)]
    else: assert x==16843009
   parent=parent.rsplit('/',1)[0]
  def pt(p,T=T):return [sum(v*T[4*k+j] for k,v in enumerate((*p,1))) for j in range(3)]
  pts=[pt([extent[3*(i>>k&1)+k] for k in range(3)]) for i in range(8)]
  mn=list(map(min,zip(*pts)));mx=list(map(max,zip(*pts)))
  yield int(node.split('_')[-1]),mat,count,key,mn,mx,T,pt

def geometry(row):
 i,m,c,k,a,b,T,f=row
 def attr(key):return spec[k+'.'+key]['default']
 def seq(key):
  kind,v=attr(key)
  n=val(v); assert n<200000
  return ints(v+8,n)[0] if kind==40963 else struct.unpack_from('<%di'%n,scene,v+8)
 def vectors(key):
  kind,v=attr(key)
  n=val(v);assert n<100000 and kind==32792
  return list(struct.iter_unpack('<fff',scene[v+8:v+8+n*12]))
 P=vectors('points');N=vectors('normals'); I=seq('faceVertexIndices')
 assert len(P)==len(N) and min(I)>=0 and max(I)<len(P)
 assert set(seq('faceVertexCounts'))=={3} and len(I)==c*3
 return P,N,I
