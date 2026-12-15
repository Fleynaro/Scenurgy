"""Static read-only inspector. Single approved scene hash, no composed layers."""
# OpenUSD crate section layouts: https://github.com/PixarAnimationStudios/OpenUSD/tree/release/pxr/usd/sdf
# This converter is intentionally NOT a general USD importer.
import zipfile, hashlib, struct, collections, pathlib, os, sys
SRC=sys.argv[1]
p=pathlib.Path(SRC)
if not __debug__: raise RuntimeError("Run with Python assertions enabled")
assert p.stat().st_size==7351934 and hashlib.sha256(p.read_bytes()).hexdigest()=='2b9a1ae6c84ead62ae2eeccd0a66c2f9cc7b529c44a7378cb4e4da297c05a097'
with zipfile.ZipFile(p) as z:
 assert len(z.infolist())==115 and sum(e.file_size for e in z.infolist())<7351934
 f=z.getinfo('scene.usdc')
 assert f.file_size==1784096 and f.compress_type==0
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

# Bounds and material surveys were done *after* flattening the xforms.
# Many meshes straddle two sides (notably lamps, wheel pairs and cushions).
# Split the triangles once, never mirror or duplicate the source geometry.
def owner(i,x,y,z):
 side="left" if x>=0 else "right"
 S=side.capitalize()
 row="front" if z>=-.215 else "rear"
 def slot(key,kind,paint,last=2):
  return key,kind,paint,last
 def door(which,suffix,kind,paint,last=1):
  return slot(side+which.capitalize()+"Door"+suffix,kind,paint,last)
 if i==1:
  if y>2.24 and abs(x)<1.12: return slot("cabin","RoofPanel","roof")
  if z>3.05 and y<1.31:return slot("nosePanel","FrontApron","body")
  if z< -3.34 and y<1.26:return slot("tailPanel","RearApron","body")
  if abs(x)>1.17 and y<1.54:
   if z>1.32:return slot("body."+side+"Wing","Fender","body")
   if z<-.98:return slot("body."+side+"Quarter","QuarterPanel","body")
   return slot("body."+side+"Sill","RockerPanel","body")
  return slot("body","CarBody","body")
 if i in (2,3,10,17):return door("front" if i in (2,17) else "rear","","Door","body",2)
 if i in (4,8):return slot("bonnet" if i==4 else "bonnet.inner","Bonnet","body" if i==4 else "gunmetal",2 if i==4 else 1)
 if i in (5,9):return slot("boot" if i==5 else "boot.inner","BootLid","body",2 if i==5 else 1)
 if i in (6,23):return door("front",".lock","DoorHandle","chrome")
 if i==7:return slot("fuelFlap","FuelDoor","body",1)
 if i in (13,25,66,69):return door(row,".glass","SideWindow","glass",2)
 if i in (29,40,16,41):return door("front" if i in (29,40) else "rear",".card","DoorCard","seat",2)
 if i in (21,42):return door("front",".pocket","DoorPocket","plastic")
 if i in (11,20,84,85):return door(row,".armrest","Armrest","black")
 if i in (12,22,86,93):return door(row,".release","InteriorDoorRelease","trim")
 if i in (24,87,94,95):return door(row,".crank","WindowCrank","plastic",0)
 if i in (14,15,27,28,88,89,90,91):return door("front" if i in (27,28,88,90) else "rear",".handle","DoorHandle","black" if i in (15,28,90,91) else "trim")
 if i in (18,19,26,80,81) or i==158 and abs(x)>1:
  if i in (18,80):return door("front",".mirror","WingMirror","plastic",2)
  if i in (19,81):return door("front",".mirror.arm","MirrorArm","plastic",2)
  return door("front",".mirror.glass","MirrorGlass","mirror",2)
 if i==30:
  if z>1.58:return slot("engineBay","EngineBay","gunmetal")
  return slot("body.pan","CarBody","gunmetal",1)
 if i==31:return slot("cargoWell","CargoWell","seat")
 if i in (32,33,34,35,36,37,82,83):
  seat="cabin.interior."+("rear" if i in (34,35) else "front")+S
  if i in (32,34):return slot(seat,"SeatCushion","seat")
  if i in (33,35):return slot(seat+".back","SeatBack","seat")
  if i==36:return slot(seat+".rest","Headrest","seat",1)
  if i==37:return slot(seat+".rail","SeatRail","gunmetal",0)
  return slot(seat+".rods","SeatRail","chrome" if i==82 else "plastic",1)
 if i in (38,39):return slot("cabin.dash.figure","Dashboard","accent" if i==38 else "black",0)
 if 43<=i<=65:
  name,kind,colour=[
   ("engine","EngineBlock","gunmetal"),("engine.cover","EngineCover","disc"),("engine.manifold","EngineManifold","gunmetal"),("intake","AirCleaner","black"),
   ("engine.rail","EngineManifold","chrome"),("servo","BrakeServo","gunmetal"),("intake.snorkel","AirCleaner","plastic"),("engine.cap","RadiatorCap","black"),
   ("battery","VehicleBattery","carbon"),("ignition","IgnitionCoil","brake"),("coolant","CoolantReservoir","white"),("washer","WasherBottle","white"),
   ("fuse","FuseBlock","plastic"),("fuse.lid","FuseBlock","black"),("loom","PowerHarness","black"),("timing","TimingCover","gunmetal"),
   ("radiator","VehicleRadiator","gunmetal"),("engine.pulley","AccessoryBelt","black"),("alternator","Alternator","disc"),("pump","CoolantLine","disc"),
   ("belt","AccessoryBelt","rubber"),("engine.mount","EngineBlock","gunmetal"),("gearbox","Transaxle","disc")][i-43]
  return slot("engineBay."+name,kind,colour,2 if i in (43,44,46,51,59) else 1)
 if i==67:return slot("cabin.windshield","Windshield","glass")
 if i==68:return slot("cabin.backlight","RearWindow","glass")
 if i in (0,73,108):
  lamp="rear."+side
  if i==73:return slot(lamp+".shell","TailLamp","black",1)
  if i==0:return slot(lamp+".reflector","Reflector","reflector",1)
  return slot(lamp,"TailLamp","red")
 if i in (70,71,72,74,75):
  lamp="front."+side
  if i==70:
   return slot(lamp,"Headlamp","lens")
  if i==74:return slot(lamp,"Headlamp","head")
  if i==72:return slot(lamp+".indicator","Indicator","amber")
  if i==75:return slot(lamp+".shell","Headlamp","black",1)
  return slot(lamp+".projector","Projector","reflector",1)
 if i in (76,77,78,79):return slot("front" if i<78 else "rear","Bumper","trim" if i in (76,78) else "black")
 if i==92:return slot("front.grille","RadiatorGrille","plastic")
 if i in (96,97,100,113,205):
  return slot("cabin.interior."+("front" if i in (96,113,205) else "rear")+S+".belt","SeatBelt","black",0)
 if i in (98,99):return slot("cabin.interior.handbrake","ParkingBrake","black",1)
 if i in (101,145):return slot("cabin.interior.shelf","ParcelShelf","dash",1)
 if i in (102,103,158):return slot("cabin.insideMirror","RearViewMirror","mirror" if i==158 else "plastic",1)
 if i in (104,105,106,107):return slot("cabin.wiper"+("A" if i in (104,106) else "B"),"Wiper","rubber" if i>105 else "plastic",1)
 if i==109:return slot("cabin.interior","PassengerCompartment","dash",1)
 if i in (110,111,112,114):return slot("cabin.interior."+side+str(i),"SeatRail" if i==114 else "SeatBelt","black",0)
 if i in (115,116,117):return slot("cabin.interior.lever","GearSelector","chrome" if i==116 else "black",1)
 if i==118:return slot("cabin.dash","Dashboard","dash",1)
 if i==119:return slot("cabin.dash.console","CentreConsole","plastic",1)
 if i==120:return slot("cabin.dash.glove","GloveBox","dash",1)
 if 121<=i<=129:
  return slot("cabin.dash.vent"+str(i),"AirVent","black" if i%2 else "plastic",0)
 if i in (130,131,132,154):return slot("cabin.dash.steering","SteeringWheel","trim" if i==154 else "black",1)
 if i==133:return slot("cabin.dash.column","Dashboard","plastic",1)
 if 134<=i<=139:return slot("cabin.dash.switch"+str(i),"DashboardSwitch","plastic" if i%2 else "black",0)
 if i in (140,141):return slot("cabin.interior.pedals","Pedal","black" if i==140 else "gunmetal",0)
 if i in (142,143,144):return slot("cabin.interior."+side+"Visor","SunVisor","plastic",0)
 if i in (146,147):return slot("cabin."+("frontSeal" if i==146 else "rearSeal"),"WindowSeal","rubber")
 if i==148:return slot("front.grille.edge","GrilleBlade","black",1)
 if i==149:return slot("body."+side+"Trim","SideMoulding","trim",1)
 if i in (150,152):return slot("cabin.dash.cluster"+str(i),"InstrumentCluster","black",1)
 if i in (151,153):return slot("front.grille.badge","Emblem","chrome" if i==151 else "brake",1)
 if i in (155,156,157):return slot("boot.badge","Emblem","chrome" if i==156 else "black",1)
 if i in (159,186,187):return slot("front."+side+"Repeater","Indicator","amber" if i==186 else "reflector",1)
 if i==160:return slot(("front" if z>0 else "rear")+"."+side+".frame","Reflector","trim",1)
 if 161<=i<=183:return slot("body.runningGear"+str(i),"SuspensionArm","gunmetal" if i%2==0 else "black",0)
 if i==184:return slot("body.exhaust","Tailpipe","disc",1)
 if i==185:return slot("engineBay.hoses","CoolantLine","rubber",1)
 if 188<=i<=193:return slot("body.under"+str(i),"CarBody","gunmetal",0)
 if 194<=i<=201:
  wheel=("front" if i<198 else "rear")+S
  name,kind,pigment=[("tyre","Tyre","tyre"),("rim","WheelRim","rim"),("hub","WheelHub","chrome"),("hub.nuts","WheelHub","gunmetal")][(i-194)%4]
  return slot(wheel+"."+name,kind,pigment,2 if name in ("tyre","rim") else 1)
 if i in (202,203,204):return slot("engineBay.wires"+str(i),"PowerHarness","brake" if i==202 else "rubber",0)
 raise ValueError((i,x,y,z))

import math,base64,json
# Right handed +Y up, +Z forward. A single affine fit between the two measured
# wheel centres fixes the 2.424 m wheelbase. Separate overhangs preserve the
# shell silhouette and reach the drawing's 4.145 m overall bumper length.
def calibrate(p,axle):
 x,y,z=p
 if axle:
  side=1 if x>0 else -1
  zz,hub=(2.2683,1.4085) if z>0 else (-1.82695,-1.0155)
  return [side*.676+(x-side*1.11885)*.185/.3271,(y+.0046)*.30/.5185,hub+(z-zz)*.30/.5185]
 if z>2.2683:t=1.4085+(z-2.2683)*.664/(3.2975-2.2683)
 elif z< -1.82695:t=-1.0155+(z+1.82695)*1.057/(3.5805-1.82695)
 else:t=-1.0155+(z+1.82695)*2.424/(2.2683+1.82695)
 return [x*.6045,(y+.0046)*1.446/2.3973,t]
def dot(a,b):return sum(x*y for x,y in zip(a,b))
def sub(a,b):return tuple(x-y for x,y in zip(a,b))
def cross(a,b):return tuple(a[(j+1)%3]*b[(j+2)%3]-b[(j+1)%3]*a[(j+2)%3] for j in range(3))
def unit(v):
 d=math.sqrt(dot(v,v))
 assert d>0
 return tuple(x/d for x in v)
# The UV atlas assigned the colours of each lens, but some single triangles
# originally crossed three colours. Re-cut both halves at the measured lamp
# boundaries instead of assigning a triangle by its centroid. Work on the
# fitted 0.1 mm grid and round only after interpolation. At each split both
# polygons share the *same* edge, so no slit, decal or overlapping sheet.
def split(poly,axis,plane):
 if max(p[axis] for p,n in poly)<=plane:return poly,[]
 if min(p[axis] for p,n in poly)>=plane:return [],poly
 lo=[];hi=[]
 a,u=poly[-1]
 for b,v in poly:
  if (a[axis]-plane)*(b[axis]-plane)<0:
   t=(plane-a[axis])/(b[axis]-a[axis])
   point=tuple(x+(y-x)*t for x,y in zip(a,b))
   normal=unit([x+(y-x)*t for x,y in zip(u,v)])
   lo.append((point,normal));hi.append((point,normal))
  if b[axis]<=plane:lo.append((b,v))
  if b[axis]>=plane:hi.append((b,v))
  a,u=b,v
 return lo,hi

def lamp_pieces(poly,front,side):
 name=("front." if front else "rear.")+side
 sign=1 if side=="left" else -1
 def cut(poly,x):
  a,b=split(poly,0,sign*x)
  return (a,b) if sign>0 else (b,a)
 if front:
  # The indicator cup starts at 589.4 mm; the shared clear topcoat
  # must stop immediately beside it, leaving the amber return intact.
  clear,amber=cut(poly,5870)
  yield clear,name,"Headlamp","lens"
 else:
  # Upper red strip; the lower strip has red / clear / amber chambers.
  lower,red=split(poly,1,6580)
  yield red,name,"TailLamp","red"
  if not lower:return
  stop,rest=cut(lower,4410)
  yield stop,name,"TailLamp","red"
  if not rest:return
  backing,amber=cut(rest,5350)
  yield backing,name+".reverse","ReverseLamp","white"
 yield amber,name+".indicator","Indicator","amber"

def record_face(tri,id,kind,paint,last,source):
 coords=[tuple(round(j) for j in p)for p,n in tri]
 p,q,r=coords
 d=cross(sub(q,p),sub(r,p))
 if not any(d):stats['degenerate']+=1;return
 face=unit(d)
 record=parts.setdefault((id,kind,last),{})
 vertices,indices,objects=record.setdefault(paint,({},[],set()))
 objects.add(source)
 for point,(_,n) in zip(coords,tri):
  # A few smoothing seams have an inward corner. Do not reorient a whole
  # triangle based on that one corner.
  if dot(n,face)<=0:n=face
  key=struct.pack('<hhhbbb',*point,*[round(127*v)for v in n])
  indices.append(vertices.setdefault(key,len(vertices)))
 stats['emitted']+=1
 for l in range(last+1):stats['lod'+str(l)]+=1
assert len(meshes)==206 and val(100,'d')==.01 and tok[spec['/']['upAxis'][1]]=='Y'
assert spec['/scene/Meshes.xformOp:scale']['default']==(16408,0x646464)
parts={}; stats=collections.Counter()
for row in survey():
 i,m,c,k,a,b,T,f=row
 P,N,I=geometry(row);Q=[f(v) for v in P]
 stats['points']+=len(P);stats['faces']+=c
 U=[tuple(round(v*10000) for v in calibrate(p,194<=i<=201)) for p in Q]
 # Inverse transpose via cofactor columns for each transformed normal.
 o=f([0,0,0])
 A=[sub(f([int(k==j) for j in range(3)]),o) for k in range(3)]
 B=[cross(A[(j+1)%3],A[(j+2)%3]) for j in range(3)]
 assert dot(A[0],B[0])>0
 normals=[unit([sum(B[j][k]*n[j] for j in range(3)) for k in range(3)]) for n in N]
 for j in range(0,len(I),3):
  ids=I[j:j+3]; pts=[Q[h] for h in ids]
  id,kind,paint,last=owner(i,*[sum(x)/3 for x in zip(*pts)])
  # Static transverse axles through both steering knuckles are incompatible
  # with independent bump travel. Retain central hardware only; the native
  # coachbuilder supplies articulated control arms, spindles and brake rotors.
  if 161<=i<=183 and (i not in (169,170,171,172,173,174,177,178,179,182,183) or max(abs(p[0]) for p in pts)>.82):
   stats['replaced']+=1;continue
  tri=[(U[h],normals[h])for h in ids]
  if i in (70,108):
   for part,owner_id,role,pigment in lamp_pieces(tri,i==70,id.split('.')[1]):
    for t in range(1,len(part)-1):
     record_face((part[0],part[t],part[t+1]),owner_id,role,pigment,last,i)
  else:record_face(tri,id,kind,paint,last,i)
assert stats['points']==51366 and stats['faces']==45784
assert len({id for id,_,_ in parts})==len(parts)
out=[]
for (id,kind,last),groups in sorted(parts.items()):
 streams=[]
 for paint,(V,I,O) in groups.items():
  data=struct.pack('<H',len(V))+b''.join(V)+struct.pack('<%dH'%len(I),*I)
  streams.append([paint,sorted(O),base64.b64encode(data).decode('ascii')])
 # Store a datum so the SDK can prepare an inventory without decoding a mesh.
 coords=[struct.unpack_from('<hhh',k)for v,_,_ in groups.values() for k in v]
 centre=[round((min(axis)+max(axis))/20000,5) for axis in zip(*coords)]
 # Drop trim by semantic units. Never thin a moving leaf by skipping faces.
 if id.endswith(('.card','.mirror','.mirror.arm','.mirror.glass','.back')):last=min(last,1)
 if id.endswith(('.exhaust','.pan','.armrest','.release','.nuts','.reflector','.projector','.lever','.handbrake','.rods','.column','.console','.shell')) or id in ('engineBay.pump','engineBay.servo','engineBay.gearbox','engineBay.hoses','engineBay.intake.snorkel','body.leftTrim','body.rightTrim'):last=0
 out.append([id,kind,last,centre,streams])
print('exact survey',stats,'semantic owners',len(out))
print('missing parents',set(id.rsplit('.',1)[0] for id,k,l in parts if '.' in id)-set(id for id,k,l in parts))
print('front/rear optics',[(id,len(s))for id,k,l,c,s in out if id.startswith(('front.','rear.'))])
print('Fitted raw counts',[sum(len(v[1])//3 for id,k,l,_,_ in out if l>=level for v in parts[next(key for key in parts if key[0]==id)].values()) for level in range(3)])
pathlib.Path(sys.argv[2]).write_text("""// Generated by survey.py from matthew0451's VAZ-2105, CC BY-NC 4.0.
// Adaptation: metre calibration, de-batching and independent moving stock.
// See LICENSE.md for attribution, license scope and changes to the licensed model.
import type {SurveyPiece} from "./stock";
export const surfaces: readonly SurveyPiece[] = [
"""+",\n".join(json.dumps(row,separators=(',',':')) for row in out)+"\n];\n")
