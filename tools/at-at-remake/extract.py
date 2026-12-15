"""Offline reference survey; no texture/material/UV access or GLB loader.
See LICENSE.mesh.md for the separate non-commercial artwork terms.
Run from the project root: python tools/at-at-remake/extract.py FILE.glb OUT.ts
"""
import sys, hashlib, base64, zlib, struct, json, math
from collections import Counter
from pathlib import Path
import numpy as n

source, out = map(Path, sys.argv[1:])
digest = "8d1b413c617e7ea4caaaaee552f50d959cf7257c81db2bd1e80f3472f6ada685"
if hashlib.sha256(source.read_bytes()).hexdigest() != digest:
    raise ValueError("Wrong source: island and hinge survey is edition-specific")
f = source.open("rb")
f.seek(12)
size=struct.unpack('<I',f.read(4))[0]
f.seek(20)
j=json.loads(f.read(size));start=size+28
def read(i):
 a=j['accessors'][i];v=j['bufferViews'][a['bufferView']]
 f.seek(start+v.get('byteOffset',0)+a.get('byteOffset',0))
 assert a['componentType'] in (5125,5126) and a['type'] in ('VEC3','SCALAR')
 count=a['count']*(3 if a['type']=='VEC3' else 1)
 return n.frombuffer(f.read(count*4),dtype=n.float32 if a['componentType']==5126 else n.uint32).reshape(-1,3)
V=[];T=[]
for m in j['meshes']:
 p=m['primitives'][0];T.append(read(p['indices'])+sum(map(len,V)));V.append(read(p['attributes']['POSITION']))
V=n.concatenate(V).astype(float); T=n.concatenate(T).astype(int)
# Island partition uses coincident positions, not packed vertex splits across flat normals.
def component(V,T):
 U,I=n.unique(n.round(V,4),axis=0,return_inverse=True)
 I=I.ravel()
 parent=list(range(len(U)))
 def find(i):
  while i!=parent[i]: parent[i]=i=parent[parent[i]]
  return i
 for i,j,k in I[T].tolist():
  i,j,k=find(i),find(j),find(k)
  parent[i]=parent[j]=min(i,j,k);parent[k]=min(i,j,k)
 C=n.array([find(i) for i in I[T[:,0]].tolist()])
 keys=Counter(C).most_common()
 new={i:q for q,(i,m) in enumerate(keys)}
 return n.array([new[i] for i in C])
C=component(V,T)
order=Counter(C).most_common()
def box(a): return n.min(a,axis=0), n.max(a,axis=0)
angle=31.3575*n.pi/180; c,s=n.cos(angle),n.sin(angle)
rot=n.array([[c,-s,0],[s,c,0],[0,0,1]])
V=V@rot
Q=n.argsort(C)
cut=n.r_[0,n.cumsum(n.bincount(C))]
def island(i):
 return Q[cut[i]:cut[i+1]]
def pts(i): return V[n.unique(T[island(i)].ravel())]
def center(i):
 lo,hi=box(pts(i)); return (lo+hi)*0.5
f.close()
assert len(order) == 232 and len(T)==39602
ground, top = V[:,2].min(), V[:,2].max()
middle, offset=2.96,10.
hipline=92.7-ground
def local(v):
    return n.stack([middle-v[...,1],v[...,2]-ground,-v[...,0]-offset],axis=-1)
def turn(a):
    c,s=n.cos(a),n.sin(a)
    return n.array([[c,-s],[s,c]])
def angle_of(a):
    return n.arctan2(a[1],a[0])
def xw(v):
    return v[..., [0,2]]
def rotate(v,r,axes=(0,2)):
    result=v.copy()
    result[...,list(axes)] = v[...,list(axes)]@turn(r).T
    return result
def axis(s,w,t=middle):
    return n.array([s,t,w])
def armature(hip,knee,ankle,target):
    # Find a neutral knee ahead of the line of support. Preserve both
    # source link radii; never stretch the raised left forelimb into place.
    a=n.linalg.norm(xw(hip-knee))
    b=n.linalg.norm(xw(ankle-knee))
    unit=target-hip
    d=n.linalg.norm(unit)
    print("  lengths, straight-line distance",n.round([a,b,d],3))
    assert abs(a-b)<d<a+b
    bend=(a*a-b*b+d*d)/(2*d)
    height=n.sqrt(a*a-bend*bend)
    return hip+unit*(bend/d)-n.array([height,0.,0.])
# Hip and knee axes: concentric circular rims, not box centres. The distal
# hinge sits at the mean of paired bearing caps on the inclined lower strut.
legs=[
 ("leftFore",6,22,30,10,14,55,40,71,228,-48.6,92.6,-66.3,53.4),
 ("rightFore",4,21,29,12,16,57,37,61,204,-49.1,92.8,-60.9,54.3),
 ("leftHind",7,23,31,11,15,56,43,81,230,27.7,92.6,11.4,53.0),
 ("rightHind",5,24,32,13,17,91,46,92,226,27.2,92.7,33.5,54.3),
]
bind=[]
def joint(name,parent,v):
    bind.append([name,parent,n.round(local(v),7).tolist()])
joint("root",None,axis(-10,92.7))
joint("torso","root",axis(-10,92.7))
joint("neck","torso",axis(-65.6,114.2))
joint("head","neck",axis(-81.5,113.9))
U=V.copy()
owners={}
def assign(i,name,bone,paint,last):
    assert i not in owners
    owners[i]=(name,bone,paint,last)
def vertices(i):
    return n.unique(T[island(i)].ravel())
for name,upper,cap,shin,arch,pad,rod,bearing,pin,plate,s,w,ks,kw in legs:
    t=center(upper)[1]
    hip,knee=axis(s,w,t),axis(ks,kw,t)
    ankle=(center(pin+6)+center(pin+7))*0.5
    ankle[1]=t
    v=xw(pts(rod))
    # The raised sole and arch are rotated together. Fit the transverse
    # rod axis to the principal direction of its long cylindrical shaft.
    eig=n.linalg.eigh(n.cov(v.T))[1][:,-1]
    pitch=angle_of(eig*n.sign(eig[0])) if pad==14 else 0.
    sole=rotate(pts(pad)-ankle,-pitch)
    elevation=-sole[:,2].min()
    side=1 if t>middle else -1
    # A slight outboard cant keeps adjacent pad rims clear even when their
    # longitudinal positions cross during the four independent steps.
    target=axis(s,ground+elevation,middle+side*19.38)
    neutral=armature(hip,knee,ankle,target)
    bearing_angle=n.arctan2(target[1]-t,w-target[2])
    print(name,"pad correction / cant °",n.round(n.degrees([-pitch,bearing_angle]),3))
    def settle(i,bone,tag,paint,last):
        ids=vertices(i)
        if bone in ("Hip","Knee"):
            start,end=(hip,knee) if bone=="Hip" else (knee,ankle)
            base,tip=(hip,neutral) if bone=="Hip" else (neutral,target)
            before=angle_of(xw(end-start))
            after=angle_of(xw(rotate(tip-base,-bearing_angle,(1,2))))
            U[ids]=rotate(rotate(V[ids]-start,after-before),bearing_angle,(1,2))+base
        else:
            U[ids]=rotate(V[ids]-ankle,-pitch)+target
        assign(i,name+"."+tag,name+bone,paint,last)
    settle(upper,"Hip","thigh","enamel",2)
    settle(cap,"Knee","knee","trim",2)
    settle(shin,"Knee","strut","enamel",2)
    settle(arch,"Ankle","ankle","steel",2)
    settle(pad,"Foot","sole","enamel",2)
    settle(rod,"Ankle","axle","steel",2)
    for j in range(3):settle(bearing+j,"Knee","bearing"+str(j),"steel",1)
    for j in range(10):settle(pin+j,"Knee","bolt"+str(j),"recess",0)
    for j in range(2):settle(plate+j,"Hip","plaque"+str(j),"trim",0)
    joint(name+"Hip","root",hip)
    joint(name+"Knee",name+"Hip",neutral)
    joint(name+"Ankle",name+"Knee",target)
    foot=target+rotate(center(rod)-ankle,-pitch)
    joint(name+"Foot",name+"Ankle",foot)
    print("  sole y",round(local(U[vertices(pad)])[:,1].min(),7),"knee",n.round(local(neutral),3))
# The aft rib is visible beyond the back panel; dropping that island costs
# 86 cm of apparent length, so it survives even at the farthest tier.
for i,name,finish in [
 (0,"foreSupport","trim"),(1,"shell","enamel"),(2,"hindSupport","trim"),
 (3,"aftStack","steel"),(35,"aftRib","trim"),(60,"aftLink","recess"),
]:
    assign(i,("hull." if i in [1,3,35] else "chassis.")+name,"torso",finish,2 if i in [0,1,2,35] else 1)
for j,i in enumerate((8,18,36,53,54)):
    assign(i,"collar."+("bellows","ring","bridge","forward","aft")[j],"neck",("steel","trim","recess","recess","recess")[j],2 if j==0 else 1)
for j in range(4):assign(49+j,"chassis.yoke"+str(j),"torso","steel",1)
assign(9,"head.shell","head","enamel",2)
for j,i in enumerate((19,20,25,26,27,28,33,34,58,59)):
    assign(i,"head."+("rail","hub","runner","cheek","brace")[j//2]+("Left" if j%2 else "Right"),
           "head",("steel","trim","steel","trim","recess")[j//2],1 if i not in [27,28,33,34] else 2)
for i in range(102,len(order)):
    if i in owners:continue
    head = i in [114,115] or 170<=i<180 or 200<=i<=203
    tag="rung" if 180<=i<200 else "trim" if i>=170 else "stud"
    assign(i,("head." if head else "hull.")+tag+str(i),"head" if head else "torso","trim" if i>=170 else "steel",0)
assert len(owners)==len(order)
# Repartition by actual manufactured joint. Duplicate at disconnected
# surfaces only; positions and all source triangle corners stay untouched.
recs=[]
def append(owner,ids):
    name,bone,paint,last=owner
    corners=T[ids].ravel()
    vertices,index=n.unique(corners,return_inverse=True)
    points=local(U[vertices]).astype("<f4")
    assert len(points)<65536 and len(points)>0
    recs.append(([name,bone,paint,last,len(points),len(corners)],points.tobytes()+index.astype("<u2").tobytes()))
for i,owner in owners.items():
    ids=island(i)
    if i==9:
        # The horizontal slot is recessed by 1.68 drawing units. The
        # backing comprises six coplanar quads. Requiring *all* corners
        # on this plane keeps the upper lip from turning into a red saw.
        x,y,z=local(V[T[ids]]).transpose(2,0,1)
        aperture=((abs(x)<7.17)&(y>108.48)&(y<110.18)&(z>112.6)&(z<113.33))
        slit=aperture.all(axis=1)
        assert slit.sum()==12
        print("Eye strip",slit.sum())
        append(("head.viewport","head","lens",2),ids[slit])
        ids=ids[~slit]
    append(owner,ids)
def edges(v):
    return n.linalg.norm(v[T]-v[n.roll(T,1,axis=1)],axis=2)
lengths=edges(V)
aligned=local(U).astype("<f4").astype(float)
max_error=n.max(abs(lengths-edges(aligned)))*22500/(top-ground)
print("Raw→neutral max edge delta (mm)",max_error)
assert max_error<0.005
print("bounds",n.round(box(aligned),4))
assert sum(row[5] for row,b in recs)==len(T)*3
recs.sort(key=lambda q:(-q[0][3],q[0][0]))
packed=[]
for i in range(3):
    blob=b"".join(payload for row,payload in recs if row[3]==i)
    encoder=zlib.compressobj(6,zlib.DEFLATED,31)
    packed.append(base64.b64encode(encoder.compress(blob)+encoder.flush()).decode())
    rows=[r for r,b in recs if r[3]>=i]
    print("LOD",i,"islands",len(rows),"vertices",sum(row[4] for row in rows),"triangles",sum(row[5] for row in rows)//3)
def dump(value):
    return json.dumps(value,separators=(",",":"))
with out.open("w",encoding="utf8",newline="\n") as fp:
    fp.write('// ATAT Elite (free), Don Flexxeo (Viralis), adapted. CC BY-NC-SA 4.0; see LICENSE.mesh.md.\n')
    fp.write('// Offline survey from tools/at-at-remake/extract.py. Art data only.\n')
    fp.write('import type { Island } from "./atlas";\nimport type { V } from "@scenurgy/asset-sdk/skinned-mesh";\n')
    fp.write('export const hipLine='+dump(hipline)+',roof='+dump(top-ground)+';\n')
    fp.write('export const bind:readonly (readonly [string,string|null,V])[]=[\n'+",\n".join(map(dump,bind))+'\n];\n')
    fp.write('export const directory:readonly Island[]=[\n'+",\n".join(dump(r) for r,b in recs)+'\n];\n')
    fp.write('export const packed:readonly string[]=[\n'+",\n".join(map(dump,packed))+'\n];\n')
print("packed TS bytes",out.stat().st_size)
