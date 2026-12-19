"""Offline authoring tool: measure reusable furniture dies from the supplied local GLB.
Usage: python fittings-survey.py SOURCE.glb fittings-profiles.ts
Coordinates are level units (64/m). Only welded *boundary outlines*, named physical
surface groups and instance frames are saved. The source faces, render streams,
images, texture coordinates, normals and appearance data are not runtime assets.
Optional author's workstation deps: NumPy, Shapely >= 2.1.
"""
import json, math, sys, struct
from collections import defaultdict
from pathlib import Path
import numpy as np
import shapely
from shapely.geometry import Polygon
raw=Path(sys.argv[1]).read_bytes()
length=struct.unpack_from("<I",raw,12)[0]
gl=json.loads(raw[20:20+length]); data=memoryview(raw)[28+length:]
def accessor(i):
    a=gl["accessors"][i]; v=gl["bufferViews"][a["bufferView"]]
    dt={5126:"<f4",5125:"<u4",5123:"<u2",5121:"u1"}[a["componentType"]]
    count={"SCALAR":1,"VEC3":3}[a["type"]]; width=np.dtype(dt).itemsize
    return np.ndarray((a["count"],count),dt,data,v.get("byteOffset",0)+a.get("byteOffset",0),(v.get("byteStride",width*count),width))
groups={}
for n in gl["nodes"]:
    name=n.get("name","").split(".")[-1]
    if not name.isdigit():continue
    i=int(name)
    if i not in {*range(64,74),*range(75,92),*range(93,101)}:continue
    assert not any(key in n for key in ("rotation","scale","matrix","children"))
    ps=[]
    for pr in gl["meshes"][n["mesh"]]["primitives"]:
        pts=accessor(pr["attributes"]["POSITION"])[:,[2,1,0]].astype(float)
        # Reversing here exactly once compensates for swapping X and Z.
        tri=accessor(pr["indices"]).reshape(-1,3)[:,[0,2,1]]
        ps.append((pr["material"],pts,tri))
    groups[i]=n.get("translation",[0,0,0]),ps

def profile_boundaries(p,indices):
    """Union oriented, coplanar faces. Preserve holes and re-entrant die lines.
    Convex partitions are used for tooling; emitter triangulation is independent."""
    planes=defaultdict(list)
    for tri in p[indices]:
        n=np.cross(tri[1]-tri[0],tri[2]-tri[0]); area=np.linalg.norm(n)
        if area<.0004:continue
        n/=area;c=float(n@tri[0])
        key=(*np.rint(n*1600).astype(int),round(c*24))
        planes[key].append((tri,n,c))
    for group in planes.values():
        n,c=group[0][1:];axis=int(np.argmax(np.abs(n))); axes=[v for v in range(3) if v!=axis]
        rawpolys=[Polygon(q[:,axes]) for q,_,_ in group]
        union=shapely.union_all(rawpolys,grid_size=.003)
        for pg in shapely.get_parts(union):
            if pg.geom_type!="Polygon" or pg.area<.001:continue
            pg=pg.simplify(.016,preserve_topology=True)
            if not pg.is_valid:pg=pg.buffer(0)
            if pg.geom_type!="Polygon":continue
            if not pg.interiors and pg.convex_hull.area-pg.area<.012: pieces=[pg]
            else:
                pieces=list(shapely.get_parts(shapely.constrained_delaunay_triangles(pg)))
                # Convex adjoining cuts can share a perimeter unless doing so
                # would fill a notch. Do not copy the exporter's arbitrary diagonals.
                changed=True
                while changed:
                    changed=False
                    for a in range(len(pieces)):
                        for b in range(a):
                            if not pieces[a].touches(pieces[b]):continue
                            test=pieces[a].union(pieces[b])
                            if test.geom_type=="Polygon" and not test.interiors and test.convex_hull.area-test.area<.007:
                                pieces[b]=test.simplify(.008);pieces.pop(a);changed=True;break
                        if changed:break
            for piece in pieces:
                xy=np.array(piece.exterior.coords)[:-1]; v=np.zeros((len(xy),3));v[:,axes]=xy
                v[:,axis]=(c-n[axes]@xy.T)/n[axis]
                center=v.mean(axis=0);w=np.cross(v-center,np.roll(v,-1,axis=0)-center).sum(0)
                if w@n<0:v=v[::-1]
                yield v

# A physical design recurs at multiple *measured* placements. The diagonal
# elbow terminals (.066/.069) are slightly sheared by the source mapper, not
# perfect 45-degree rotations of .064. Give them their own die, likewise the
# hanging fore screens and two different small paired terminal mountings.
models={64:"console",66:"oblique-console",75:"diagonal-console",79:"radar",83:"wing-array",84:"centre-array",86:"fore-paired-panel",87:"fore-single-panel",90:"throne-panel",93:"crew-seat",100:"command-throne"}
instances={
64:(64,0,1),65:(64,0,1),66:(66,0,1),67:(64,180,1),68:(64,180,1),69:(66,0,-1),70:(64,0,1),71:(64,0,1),72:(64,180,1),73:(64,180,1),
75:(75,0,1),76:(75,0,1),77:(75,0,-1),78:(75,0,-1),79:(79,0,1),80:(79,0,1),81:(79,180,1),82:(79,180,1),
83:(83,0,1),84:(84,0,1),85:(83,0,-1),86:(86,0,1),87:(87,0,1),88:(87,0,1),89:(86,0,-1),90:(90,0,1),91:(90,0,-1),
93:(93,0,1),94:(93,0,1),95:(93,0,1),96:(93,45,1),97:(93,45,1),98:(93,-45,1),99:(93,-45,1),100:(100,0,1)}
def bounds(i):
    allp=np.vstack([q for k,q,f in groups[i][1]])
    return (allp.min(0)+allp.max(0))/2
def surface_model(i,mat):
    if i==100:
        return {2:("seat-spine","alloy"),7:("plinth-and-cheeks","graphite"),8:("top-cap","panel"),9:("lower-indicators","amber"),
         10:("aft-drive-column","alloy"),11:("frame","panel"),12:("cheek-faces","graphite"),13:("cheek-returns","panel"),
         14:("seat-upholstery","pad"),15:("headrest","panel"),16:("dais-perimeter","tread"),17:("footwell-instrument","keys"),
         18:("canopy","canopy"),19:("back-lamp","amber"),20:("arm-shell","alloy"),21:("crown","alloy")}[mat]
    if i==93: return {3:("back-support","alloy"),4:("seat-and-arm-shell","panel"),5:("pedestal-sides","graphite"),6:("pedestal-lamps","amber")}[mat]
    return {4:("support-casting","panel"),5:("instrument-case","graphite"),7:("screen-bezel","graphite"),11:("suspension-arm","panel"),
        22:("wing-screen-l","lcd"),23:("wing-screen-r","lcd"),24:("centre-screen","chart"),29:("centre-screen","chart"),32:("centre-screen","chart"),
        25:("plinth-return","panel"),26:("leg-cover","graphite"),27:("key-console","keys"),28:("indicator-wells","amber"),
        30:("scope-face","scope"),31:("scope-face","scope"),33:("lower-screen","lcd"),34:("upper-screen","chart"),35:("support-arm","alloy")}[mat]
to=lambda o:json.dumps(o,separators=(",",":"))
# Surface patches are instanced from equivalent dies across all archetypes.
# Width/length signs and offsets are explicit rather than duplicating mirrored
# rims. Quarter level units are too coarse for instrument bezels; use 1/100.
die_keys={}; dies=[]; shapes={}; slots=[]
for i,model in models.items():
    out=[]; t,parts=groups[i]
    for mat,p,f in parts:
        name,stock=surface_model(i,mat)
        if [name,stock] not in slots:slots.append([name,stock])
        si=slots.index([name,stock])
        for ring in profile_boundaries(p,f):
            v=np.rint(ring*100).astype(int)
            if len(np.unique(v,axis=0))<3:continue
            candidates=[]
            for sx in (1,-1):
                for sz in (1,-1):
                    sign=np.array([sx,1,sz]); vv=v*sign
                    if sx*sz<0:vv=vv[::-1]
                    vv=np.roll(vv,-min(range(len(vv)),key=lambda j:tuple(vv[j])),axis=0)
                    q=vv[0];rel=tuple((vv-q)[1:].ravel().tolist())
                    candidates.append((rel,q*sign,sx,sz))
            key,base,sx,sz=min(candidates,key=lambda v:v[0]); order=die_keys.get(key)
            if order is None:order=len(dies);dies.append(key);die_keys[key]=order
            out.append([si,order,*base.tolist(),sx,sz])
    shapes[model]=out
placements=[]
for i,(canonical,deg,flip) in sorted(instances.items()):
    t,p=groups[i]; base=np.vstack([a for _,a,f in groups[canonical][1]])
    angle=math.radians(deg);c,s=math.cos(angle),math.sin(angle);rot=np.array([[c*flip,0,s],[0,1,0],[-s*flip,0,c]])
    b=base@rot.T;offset=bounds(i)-(b.max(0)+b.min(0))/2
    centre=(np.array(t)+offset[[2,1,0]]).round(4).tolist()
    screen=next((m for m,x,f in p if m in [24,29,30,31,32]),0)
    placements.append([i,models[canonical],deg,flip,centre,screen])
with Path(sys.argv[2]).open("w",encoding="utf-8",newline="\n") as o:
    o.write("""/* Measured CAD outlines for the owner's bridge. Regenerate with fittings-survey.py.
 * These are *not* renderer triangles: profile corners are convex split-die outlines,
 * in hundredths of one level unit about each die datum. The first corner is (0,0,0).
 * A die is stamped at independent offsets, reflections and rotations, then triangulated.
 * No GLB, bitmap, baked lighting, UVs or imported vertex stream is present. */\n""")
    o.write("// prettier-ignore\nexport const fittingDies: readonly (readonly number[])[] = [\n")
    for d in dies:o.write("  "+to(d)+",\n")
    o.write("];\n/** Each stamp: material/part slot, die, local XYZ translation, X and Z signs. */\n")
    o.write("// prettier-ignore\nexport const fittingPatterns: Readonly<Record<string, readonly (readonly number[])[]>> = {\n")
    for k,out in shapes.items():
        o.write("  "+to(k)+": [\n")
        for r in out:o.write("    "+to(r)+",\n")
        o.write("  ],\n")
    o.write("};\n/** Independently addressable physical region and optical finish. */\n// prettier-ignore\nexport const fittingSlots: readonly (readonly [string,string])[] = "+to(slots)+";\n")
    o.write("/** Source ID, CAD family, yaw, lateral reflection, source XYZ datum, scope graphic. */\n// prettier-ignore\nexport const fittingLayout: readonly (readonly [number,string,number,number,readonly [number,number,number],number])[] = [\n")
    for row in placements:o.write("  "+to(row)+",\n")
    o.write("];\n")
print(len(dies),"unique cutting dies,",sum(map(len,shapes.values())),"surface stamps in",len(shapes),"archetypes for",len(placements),"physical placements.")
