"""Compare every procedural fitting with the owner's local reference in metres.
Usage: python fittings-proof.py path/to/mb2_boc_grivous_bridge.glb
Requires Python + NumPy and this checkout's existing Node/esbuild dependencies.
No external service, GPU, texture, archived mesh, network request, or file write.
The error is a finite two-way surface sample, not a continuous Hausdorff bound.
"""
import sys,struct,json,subprocess,numpy as np
from pathlib import Path

p=sys.argv[1]
b=open(p,'rb').read(); jl=struct.unpack_from('<I',b,12)[0]; g=json.loads(b[20:20+jl]); data=memoryview(b)[28+jl:]
def acc(i):
 a=g['accessors'][i];v=g['bufferViews'][a['bufferView']]; dt={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[a['componentType']]; n={'SCALAR':1,'VEC3':3,'VEC2':2,'VEC4':4}[a['type']]; stride=v.get('byteStride',np.dtype(dt).itemsize*n)
 return np.ndarray((a['count'],n),dt,data,v.get('byteOffset',0)+a.get('byteOffset',0),(stride,np.dtype(dt).itemsize))
grp={}
for n in g['nodes']:
 if 'mesh' not in n:continue
 m=g['meshes'][n['mesh']]; src=n.get('name',''); i=int(src.split('.')[-1]) if src.split('.')[-1].isdigit() else -1
 if i not in [*range(64,74),*range(75,92),*range(93,101)]:continue
 t=np.array(n.get('translation',[0,0,0]))
 assert not n.get('rotation') and not n.get('scale')
 ps=[]
 for q in m['primitives']:
  p=acc(q['attributes']['POSITION']).astype('d'); idx=acc(q['indices']).ravel().astype(int).reshape(-1,3)
  ps.append((q['material'],p[:,[2,1,0]],idx))
 grp[i]=(t,ps)

js=r"""import {build} from 'esbuild';
const b=await build({entryPoints:['asset-packs/star-wars/levels/invisible-hand/grievous-bridge/fittings.ts'],bundle:true,format:'esm',platform:'node',target:'es2022',write:false,logLevel:'silent'});
const {buildGrievousFittings}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].contents).toString('base64'));
const groups={};for(const m of buildGrievousFittings(2))for(const r of m.surfaces){if(r.part.endsWith('.diffuser'))continue;
const id=r.part.match(/\.n(\d+)\./)[1],row=groups[id]??=[];for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++){const j=3*m.indices[i];row.push(m.positions[j],m.positions[j+1],m.positions[j+2]);}}
process.stdout.write(JSON.stringify(groups))"""
out=json.loads(subprocess.run(['node','--input-type=module','-e',js],cwd=Path(__file__).resolve().parents[5],check=True,capture_output=True,encoding="utf-8").stdout)

def nearest(p,t):
 # Distance to a triangle is its signed plane distance if the orthogonal
 # projection is inside; otherwise the minimum of the three finite edges.
 a,b,c=t[:,0],t[:,1],t[:,2];ab=b-a;ac=c-a;cuts=[(a,b),(b,c),(c,a)]
 aa=np.einsum("ij,ij->i",ab,ab);bb=np.einsum("ij,ij->i",ab,ac);cc=np.einsum("ij,ij->i",ac,ac);den=np.maximum(aa*cc-bb*bb,1e-22)
 normal=np.cross(ab,ac);normal/=np.maximum(np.linalg.norm(normal,axis=1)[:,None],1e-15)
 result=[]
 for u in range(0,len(p),64):
  chunk=p[u:u+64];dp=chunk[:,None,:]-a
  ap=np.einsum("kij,ij->ki",dp,ab);cp=np.einsum("kij,ij->ki",dp,ac)
  s=(cc*ap-bb*cp)/den;v=(aa*cp-bb*ap)/den
  inside=(s>=-1e-8)&(v>=-1e-8)&(s+v<=1.00000001)&(aa*cc-bb*bb>1e-20)
  d=np.where(inside,np.einsum("kij,ij->ki",dp,normal)**2,np.inf)
  for start,end in cuts:
   edge=end-start;rel=chunk[:,None,:]-start;fraction=np.clip(np.einsum("kij,ij->ki",rel,edge)/np.maximum(np.einsum("ij,ij->i",edge,edge),1e-19),0,1);de=rel-fraction[:,:,None]*edge
   d=np.minimum(d,np.einsum("kij,kij->ki",de,de))
  result.extend(np.sqrt(d.min(axis=1)).tolist())
 return np.asarray(result)
def points(t):return np.unique(np.round(np.concatenate([t.reshape(-1,3),t.mean(1),(t[:,1]+t[:,2])/2,(t[:,0]+t[:,1])/2,(t[:,0]+t[:,2])/2]),6),axis=0)
worst=[];allmeas=[]
for i in sorted(grp):
 tr,ps=grp[i];origin=((tr-[8816,-6912,-76])[[2,1,0]])/64
 src=np.concatenate([p[f]/64+origin for m,p,f in ps]); dst=np.array(out[str(i)]).reshape(-1,3,3)
 scores=np.concatenate([nearest(points(src),dst),nearest(points(dst),src)])*1000
 allmeas.extend(scores.tolist());worst.append([i,round(float(np.max(scores)),4),round(float(np.quantile(scores,.99)),4),len(scores)])
w=np.array(allmeas);print('non-raster source/Gallery mesh comparison at independent corners/mid-edges/centroids, both directions, millimetres: all',len(w),'max',round(w.max(),4),'p99',round(float(np.quantile(w,.99)),4),'; worst:',sorted(worst,key=lambda x:-x[1])[:9]);print(json.dumps(worst))

if not np.isfinite(w).all() or w.max()>.50:raise SystemExit("Over 0.50 mm source-fit acceptance limit")
