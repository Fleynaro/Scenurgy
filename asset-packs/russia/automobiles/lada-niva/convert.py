"""Bake *shape only*; run python3 convert.py Lada_Niva.usdz (numpy + vtk).
No runtime dependency on USD, Python, the source archive, or texture maps.
See README.md for the attribution and notes on registration and error.
"""
from source import geometry, survey
import struct, json, base64
from pathlib import Path
from collections import defaultdict
import numpy as np
from vtkmodules.vtkCommonCore import vtkPoints
from vtkmodules.vtkCommonDataModel import vtkPolyData, vtkCellArray
from vtkmodules.vtkFiltersCore import vtkQuadricDecimation
from vtkmodules.util.numpy_support import vtk_to_numpy, numpy_to_vtk, numpy_to_vtkIdTypeArray

source = list(survey())
assert len(source)==106 and sum(r[2] for r in source)==74933

# Retain split normals on the original hard edges. Each indexed master is
# reduced as a whole before partition; this prevents T cracks along e.g.
# the shared bonnet cut and the different rear-door sills across LODs.
def reduce(i, limit):
    row = source[i]
    pos, norms, idx = geometry(row)
    T=np.array(row[-2]).reshape((4,4))
    xyz=np.asarray(pos)@T[:3,:3]+T[3,:3]
    n=np.asarray(norms)@np.linalg.inv(T[:3,:3]).T
    n/=np.maximum(1.e-9,np.linalg.norm(n,axis=1)[:,None])
    faces=np.array(idx,dtype=np.int64).reshape(-1,3)
    if len(faces)<=limit:return xyz,n,faces
    # Weld UV seams by position only. Keep original corner normals as
    # references and reproject each reduced corner on its nearest source
    # corner facing the same way (including hard-edge/return boundaries).
    welded,inverse = np.unique(np.round(xyz,5),axis=0,return_inverse=True)
    cells=inverse.ravel()[faces]
    cells=cells[(cells[:,0]!=cells[:,1])&(cells[:,1]!=cells[:,2])&(cells[:,0]!=cells[:,2])]
    pts = vtkPoints()
    pts.SetData(numpy_to_vtk(welded,deep=True))
    ca = vtkCellArray()
    ca.SetData(3,numpy_to_vtkIdTypeArray(np.ascontiguousarray(cells.ravel()),deep=True))
    mesh=vtkPolyData()
    mesh.SetPoints(pts)
    mesh.SetPolys(ca)
    dec=vtkQuadricDecimation()
    dec.SetInputData(mesh)
    dec.SetTargetReduction(max(0,1-limit/len(cells)))
    if hasattr(dec,"SetBoundaryWeightFactor"):dec.SetBoundaryWeightFactor(8.)
    dec.Update()
    result=dec.GetOutput()
    p=vtk_to_numpy(result.GetPoints().GetData())
    f=vtk_to_numpy(result.GetPolys().GetConnectivityArray()).reshape(-1,3)
    assert len(f)>0
    from scipy.spatial import cKDTree
    ids=cKDTree(xyz).query(p,k=7)[1]
    corners=p[f]
    face_n=np.cross(corners[:,1]-corners[:,0],corners[:,2]-corners[:,0])
    face_n/=np.maximum(1.e-8,np.linalg.norm(face_n,axis=1)[:,None])
    # Penalise picking a farther normal at a crease and isolate the small
    # opposing faces on thin retaining strips and panes.
    d2=np.sum((xyz[ids]-p[:,None,:])**2,axis=-1)
    cost=(d2-d2[:,0:1])[f]*8.0+1.-np.sum(n[ids[f]]*face_n[:,None,None,:],axis=-1)
    nearest=np.take_along_axis(ids[f],cost.argmin(axis=-1)[...,None],axis=-1)[...,0]
    new=n[nearest]
    new=np.where((np.sum(new*face_n[:,None,:],axis=-1)<.12)[...,None],face_n[:,None,:],new)
    return corners.reshape(-1,3),new.reshape(-1,3),np.arange(f.size).reshape(-1,3)

# A convex cut returns the inside patch and its complement, sharing the
# *same* intersection points (position and interpolated smooth normals).
def cut(tri, planes):
    outside=[]
    for axis,sign,edge in planes:
        side=[(v[axis]-edge)*sign for v in tri]
        if min(side)>=0:continue
        if max(side)<=0:return [],outside+[tri]
        emit,discard=[],[]
        for i,t in enumerate(side):
            a,b=tri[i-1],tri[i]
            if t*side[i-1]<0:
                u=side[i-1]/(side[i-1]-t)
                point=tuple(x+(y-x)*u for x,y in zip(a,b))
                emit.append(point);discard.append(point)
            if t>=0:emit.append(b)
            if t<=0:discard.append(b)
        tri=emit
        outside.append(discard)
    return [tri],outside

def classify(i,v,id):
    x,y,z=(sum(t[j] for t in v)/3 for j in range(3))
    side="left" if x>0 else "right"
    if i in [4,5]:
        if i==5 and max(t[2] for t in v)>60 and max(t[1] for t in v)>85:
            bonnet,rest=cut(v, [(2,1,61.2),(2,-1,145),(0,1,-61),(0,-1,61),(1,1,85)])
            for q in bonnet:yield 'bonnet',q
            for q in rest:yield ('nosePanel' if z>126 and y<85 else id),q
            return
        if min(t[2] for t in v)<-158 and min(t[1] for t in v)<75:
            # The newer low threshold turns the middle apron panel into
            # the extension of the moving tailgate, including the lining.
            tail,rest=cut(v, [(0,1,-48),(0,-1,48),(1,1,59.1),(2,-1,-159)])
            for q in tail:yield ('insert' if i==5 else 'return'),q
            for q in rest:yield ('tailPanel' if i==5 else id),q
            return
        if i==5 and z>126:yield 'nosePanel',v;return
    if i in [50,87]:
        # Later shoulders remain with the car to carry vertical lamp stacks.
        for s in [-1,1]:
            corner,rest=cut(v, [(0,s,48*s),(1,-1,81)])
            if corner:
                for q in corner:yield 'flank' if i==87 else 'flankInside',q
                for q in rest:yield id,q
                return
    if i==101:id = 'cabin.windshield' if z>0 else 'cabin.'+side+'Quarter'
    if i==3:id='cabin.interior.rear'+side.title()
    if i in (9,10):
        # Source window regulator was roughly 28 units below its stop.
        v=[(a-(5.58 if a>0 else -5.58),b+27.7,c,*n) for a,b,c,*n in v]
    yield id,v

roles={}
def packet(polygons):
    verts={}
    idx=[]
    for poly in polygons:
        refs=[]
        for x,y,z,a,b,c in poly:
            # 201 drawing units between axle centres. Bumper midpoint -7.603.
            scale=22000/201
            gain=127/max((a*a+b*b+c*c)**.5,1.e-8)
            pt=tuple(round(t) for t in (x*scale,y*scale,(z+7.603)*scale,a*gain,b*gain,c*gain))
            if not any(pt[3:]):break
            refs.append(verts.setdefault(pt,len(verts)))
        for k in range(1,len(refs)-1):
            tri=[refs[0],refs[k],refs[k+1]]
            if len(set(tri))==3:idx.append(tri)
    p=np.asarray(list(verts),dtype=np.float64)
    f=np.asarray(idx)
    pts=p[f,:3]
    normal=np.cross(pts[:,1]-pts[:,0],pts[:,2]-pts[:,0])
    ok=np.sum(normal*normal,axis=-1)>4
    bad=np.sum(normal*np.sum(p[f,3:],axis=1),axis=1)<0
    f[bad]=f[bad,::-1]
    f=f[ok]
    assert len(f)
    centroid=np.mean(p[:,:3],axis=0)/10000
    raw=struct.pack('<H',len(p))+b''.join(struct.pack('<hhhbbb',*q) for q in verts)+f.astype('<u2').tobytes()
    return len(f),[round(q,4) for q in centroid],base64.b64encode(raw).decode('ascii')

def part(i,name,kind,stock,*limits):
    for level,limit in enumerate(limits):
        coords,normals,faces=reduce(i,limit)
        points=[tuple(row) for row in np.column_stack((coords,normals)).tolist()]
        groups=defaultdict(list)
        for face in faces:
            for id,v in classify(i,[points[k] for k in face],name):groups[id].append(v)
        for id,polygons in groups.items():
            count,at,raw=packet(polygons)
            tri[level]+=count
            role,paint={
              'bonnet':('Bonnet','body'),'nosePanel':('FrontApron','body'),
              'tailPanel':('RearApron','body'),'insert':('RearApron','body'),
              'return':('CargoLiner','plastic'),'flank':('QuarterPanel','body'),
              'flankInside':('CargoLiner','plastic'),'cabin.windshield':('Windshield','glass')
            }.get(id,(kind,stock))
            roles.setdefault(id,[i,id,role,paint,at,[]])[-1].append(raw)
tri=[0,0,0]
part(5,'body','CarBody','body',7900,3400,1730)
part(4,'cabin','PassengerCompartment','plastic',1640,580,285)
part(92,'underbody','WheelWell','rubber',610,360,196)
part(101,'glass','SideWindow','glass',376,175,102)
part(7,'cabin.dash','Dashboard','dash',836,302,132)
part(82,'cabin.dash.column','SteeringWheel','rubber',228,78)
part(83,'cabin.dash.steering','SteeringWheel','black',690,205,74)
part(41,'cabin.dash.cluster','InstrumentCluster','black',267)
part(8,'cabin.dash.switches','DashboardSwitch','plastic',108)
part(65,'cabin.dash.radio','DashboardSwitch','gunmetal',175)
part(64,'cabin.dash.knobs','DashboardSwitch','trim',88)
part(3,'bench','SeatCushion','seat',635,240,117)
part(6,'cabin.interior.console','CentreConsole','plastic',88,42)
part(37,'cabin.interior.gear','GearSelector','black',155,52)
part(53,'cabin.interior.lowRange','GearSelector','rubber',245,75)
part(44,'cabin.interior.parking','ParkingBrake','black',136)
part(28,'cabin.interior.mats','FloorMat','rubber',118)
part(63,'cabin.interior.pedals','Pedal','rubber',99)
part(75,'cabin.interior.belts','SeatBelt','black',159)
part(76,'cabin.interior.buckle','BeltBuckle','trim',94)
part(95,'cabin.interior.visor','SunVisor','seat',121)
part(72,'cabin.insideMirror','RearViewMirror','black',86,46)
part(73,'cabin.insideMirror.glass','MirrorGlass','mirror',32,12)
part(74,'cabin.insideMirror.arm','MirrorArm','black',56,28)
part(27,'exhaust','Tailpipe','disc',303,102)
part(29,'rails','RockerPanel','gunmetal',151)
part(81,'skidplate','WheelWell','disc',6,6)
part(89,'gearbox','Transaxle','gunmetal',133,50)
part(91,'gearbox.transfer','Transaxle','disc',84,48)
part(25,'gearbox.shaft','Transaxle','gunmetal',48,36)
part(68,'gearbox.axle','Transaxle','gunmetal',273,111)
part(30,'front','Bumper','trim',328,128,60)
part(66,'rear','Bumper','trim',361,148,62)
part(2,'nosePanel.badge','Emblem','trim',165,61)
part(38,'nosePanel.grille','RadiatorGrille','black',485,231,85)
part(39,'nosePanel.frame','GrilleBlade','trim',330,171,86)
part(87,'boot','Tailgate','body',1274,514,222)
part(50,'boot.liner','CargoLiner','plastic',236,110,57)
part(84,'boot.glass','RearWindow','glass',195,96,52)
part(85,'boot.handle','DoorHandle','black',161,48,21)
part(86,'boot.hinges','PanelHinge','black',32,32)
for offset,side in enumerate(('left','right')):
    door=side+'FrontDoor'
    part(19+offset,door,'Door','body',1038,471,228)
    part(17+offset,door+'.card','DoorCard','seat',247,127,74)
    part(9+offset,door+'.glass','SideWindow','glass',218,105,43)
    part(11+offset,door+'.pull','DoorHandle','black',80,32,18)
    part(13+offset,door+'.grip','DoorHandle','trim',32,21)
    part(15+offset,door+'.armrest','Armrest','dash',136,66)
    part(21+offset,door+'.crank','WindowCrank','black',132)
    part(60+offset,door+'.mirror','WingMirror','black',242,109,39)
    part(54+offset,door+'.mirror.base','MirrorArm','plastic',68,38,20)
    part(58+offset,door+'.mirror.arm','MirrorArm','plastic',129,45,22)
    part(56+offset,door+'.mirror.glass','MirrorGlass','mirror',18,18,12)
    part(31+offset,'cabin.interior.front'+side.title(),'SeatCushion','seat',857,297,126)
    part(102+offset,'cabin.'+side+'Wiper','Wiper','black',99,44)
    part(104+offset,'cabin.'+side+'Blade','Wiper','rubber',206,65)

target=Path(__file__).with_name('stampings.ts')
with target.open('w') as out:
    print('/* Lada Niva by Greg McKechnie (CC BY 4.0), reduced and repartitioned.',file=out)
    print(' * https://sketchfab.com/3d-models/lada-niva-26ebf5872bce4ff4ad2baee41882d6b2',file=out)
    print(' * https://creativecommons.org/licenses/by/4.0/ · generated by convert.py */',file=out)
    print('import type { Stamping } from "./stock";\n// prettier-ignore\nexport const stampings: readonly Stamping[] = [',file=out)
    for row in roles.values():
        print('  '+json.dumps(row,separators=(',',':'))+',',file=out)
    print('];',file=out)
print('Donor triangles 74933; adapted stock before fittings',tri,'bytes',target.stat().st_size)
