"""Compile the owner's two OBJ surfaces to passive position / split-normal stock.

Read archive members in memory. Never follow material paths, invoke an importer,
copy maps, or extract arbitrary archive contents into a checkout. Python 3.10+.
"""
import argparse
import base64
from collections import Counter, defaultdict
from hashlib import sha256
import io
from math import atan2, sqrt
from pathlib import Path
from struct import pack
from zipfile import ZipFile

SOURCE = "74ff847177972e637f4d28a57bba2ae91b85aeb068682d4333012d536550cc74"
NAMES = ["68236_body_sp@channels=G.png", "68236_body_sp@channels=B.png",
         "53914_body.png", "body.mtl", "body.obj", "Material #195.mtl", "Material #195.obj"]
SHELL = ("body.obj", "Material #195.obj")
# Weld for flood-fill only: preserve every original split-normal index for drawing.
# The fixed GUID here is the content hash, not a filename or a fuzzy importer.
GROUPS = {
    20: ("hull.spine", "rib", "trim", 2),
    21: ("hull.spine.clasp", "collar", "strut", 1),
    23: ("nose.lid", "hatch", "shell", 2),
    28: ("nose.hinge", "hinge", "joint", 2),
    30: ("tower.crest.cap", "case", "trim", 2),
    32: ("hull.stern.yoke", "column", "dark", 2),
    33: ("hull.spine.clamp", "seam", "strut", 0),
}
for left, right, path, role, paint, lod in [
    (1,59,"outboard","runner","dark",1), (10,40,"inboard","runner","dark",1),
    (4,41,"cheek.cap","fender","shell",2), (5,44,"cheek.seal","seam","joint",2),
    (7,47,"cheek.bezel","frame","trim",2), (11,48,"cheek.hub","collar","gloss",2),
    (14,49,"cheek.lower.end","case","strut",2), (15,50,"cheek.upper.end","case","strut",2),
    (17,51,"cheek.lower","rib","dark",2), (18,52,"cheek.upper","rib","dark",2),
    (8,42,"runner.cuff","collar","dark",2), (9,43,"runner.slider","runner","dark",2),
    (13,54,"runner.upper","rib","gloss",1), (16,53,"runner.lower","rib","gloss",1),
    (22,45,"runner.inner","rib","strut",0),
    (24,34,"skirt.duct","case","dark",2), (25,35,"skirt.duct.rim","frame","gloss",1),
    (26,39,"skirt.bearing","collar","strut",1), (27,37,"skirt.strut","column","trim",2),
    (29,38,"skirt.fastener","latch","joint",0), (31,36,"hinge","hinge","strut",2),
    *[(a,b,"undercarriage."+str(i),"rib","joint",1 if i%2==0 else 0)
      for i,(a,b) in enumerate(zip([19,12,6,3,2],[46,55,56,57,58]))],
]:
    GROUPS[left] = ("port."+path,role,paint,lod)
    GROUPS[right] = ("starboard."+path,role,paint,lod)


def source(path):
    """Read identity-checked XYZ data; normalize OBJ -Z nose into the deck frame."""
    if path.stat().st_size != 5274243:
        raise ValueError("Unexpected archive length")
    raw = path.read_bytes()
    if sha256(raw).hexdigest() != SOURCE:
        raise ValueError("Unexpected MTT source")
    points, normals, faces = [], [], []
    with ZipFile(io.BytesIO(raw)) as archive:
        if archive.namelist() != NAMES or any(e.file_size > 4000000 or e.external_attr >> 16
                                             for e in archive.infolist()):
            raise ValueError("Unexpected members")
        for member in SHELL:
            base = len(points)
            for row in archive.read(member).decode("ascii").splitlines():
                tag, *words = row.split()
                if tag in ("v","vn"):
                    x,y,z = map(float,words)
                    (points if tag=="v" else normals).append((-x,y,-z))
                if tag=="f":
                    ids = [tuple(map(int,t.split("/"))) for t in words]
                    if len(ids)!=3 or any(i!=j or j!=k for i,j,k in ids):
                        raise ValueError("Unaligned corner indices")
                    faces.append(tuple(base+i-1 for i,_,_ in ids))
    # The game export uses repeated-index separators between strips. Reject
    # new degeneracies instead of silently decimating the actual surface.
    kept = [t for t in faces if len(set(t))==3]
    if (len(points),len(normals),len(faces),len(kept)) != (4820,4820,9132,4353):
        raise ValueError("Unexpected strip structure")
    lo,hi = [list(map(op,zip(*points))) for op in (min,max)]
    scale = [d/(b-a) for d,a,b in zip([14.4,10.3,35.94],lo,hi)]
    coords = [tuple((x-a)*s+t for x,a,s,t in zip(p,lo,scale,[-7.2,.21,-17.97])) for p in points]
    directions = []
    for n in normals:
        normal = [x/s for x,s in zip(n,scale)]
        length = sqrt(sum(x*x for x in normal))
        directions.append(tuple(x/length for x in normal))
    return coords,directions,kept


def labels(points,faces):
    """Canonical island order: lexicographically least welded coordinate."""
    keys = [tuple(round(x,6) for x in p) for p in points]
    adj = defaultdict(set)
    for face in faces:
        a,b,c = (keys[i] for i in face)
        for x,y in [(a,b),(b,c),(c,a)]:
            adj[x].add(y)
            adj[y].add(x)
    marked = {}
    count = 0
    for k in sorted(adj):
        if k not in marked:
            todo = [k]
            while todo:
                pt = todo.pop()
                if pt not in marked:
                    marked[pt] = count
                    todo.extend(adj[pt])
            count += 1
    if count!=60 or set(GROUPS)!=set(range(1,count)):
        raise ValueError("Unexpected connected component")
    return [marked[keys[f[0]]] for f in faces]


def region(island,centre):
    """Split the welded hull by structural station and signed side."""
    x,y,z = centre
    side = "port." if x<0 else "starboard."
    if island:
        name,role,finish,lod = GROUPS[island]
        if island==23 and z+.562*y < 15.065:
            finish = "trim"
        if island==20 and y>7.16:
            finish = "detail"
        return name,role,finish,lod
    if z>8.4 and y<3.8 and abs(x)>2.05:
        return side+"cheek","pod","detail" if y<1.1 else "shell",2
    if y<1.23:
        return "hull.undercroft","undercroft","dark",2
    if y>8.27:
        return "tower.crest","bridge","shell",2
    if z>9.14:
        return "nose","brow","shell",2
    if z < -13.26:
        return ("hull.stern","rear","trim" if abs(x)<1.93 else "shell",2)
    if abs(x)>4.15:
        return side+"skirt","skirt","detail" if y<1.87 else "shell",2
    if z>2.12 and y<2.45:
        return "hull.undercroft","undercroft","trim",2
    if y>5.7 and z>-4.8:
        return "tower","brow","shell",2
    return side+"fairing","shield","shell",2


def ring(points,faces):
    """Return angular boundary samples; verify that no internal edge escaped."""
    edges = Counter(tuple(sorted((a,b))) for f in faces for a,b in zip(f,(*f[1:],f[0])))
    rim = {i for e,n in edges.items() if n==1 for i in e}
    return sorted(rim,key=lambda i: atan2(points[i][1]-4.815,points[i][0]))


def compile_stock(points,normals,faces):
    """Return ordered regions and little-endian bytes with zero runtime OBJ parsing."""
    islands = labels(points,faces)
    groups = defaultdict(list)
    backing = []
    for f,i in zip(faces,islands):
        coords = [points[v] for v in f]
        centre = [sum(v)/3 for v in zip(*coords)]
        # This single coplanar fan is a sealed face behind the separate nose
        # dome. Keep its perimeter; rebuild only its interior as a lined opening.
        if i==0 and all(2.91<y<6.81 and abs(z+.562*y-14.87)<.017 for x,y,z in coords):
            backing.append(f)
        else:
            groups[region(i,centre)].append(f)
    frame = ring(points,backing)
    cap = ring(points,[t for t,i in zip(faces,islands) if i==23])
    if (len(backing),len(frame),len(cap))!=(21,23,20):
        raise ValueError(f"Unrecognized hatch: {len(backing)}/{len(frame)}/{len(cap)}")
    data = bytearray()
    for p,n in zip(points,normals):
        data += pack("<6f",*p,*n)
    directory = []
    for key,triangles in sorted(groups.items(),key=lambda item:(item[0][0].count("."),item[0])):
        directory.append([*key,len(triangles)])
        for t in triangles:
            data += pack("<3H",*t)
    return directory,frame,cap,data


def export(archive,dest):
    """Emit checked UTF-8 TypeScript deterministically, including a geometry-only digest."""
    directory,frame,cap,data = compile_stock(*source(archive))
    import json
    rows = ",\n".join("  "+json.dumps(row) for row in directory)
    payload = base64.b64encode(data).decode("ascii")
    lines = " +\n".join('  "'+payload[j:j+128]+'"' for j in range(0,len(payload),128))
    dest.write_text(
        '// Generated by tools/mtt-remake/extract.py from the private MTT archive.\n'
        '// Only normalized positions, split normals and typed region faces; no maps or scripts.\n'
        f'export const stockDigest = "{sha256(data).hexdigest()}";\n'
        'export const vertexCount = 4820;\n'
        f'export const throat = {json.dumps(frame)};\n'
        f'export const edge = {json.dumps(cap)};\n'
        f'export const directory = [\n{rows}\n] as const;\n'
        f'export const packed =\n{lines};\n',encoding="utf8",newline="\n")
    print(len(directory),"regions;",len(data),"bytes;",sha256(data).hexdigest())


if __name__=="__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive",type=Path)
    parser.add_argument("output",type=Path)
    args = parser.parse_args()
    export(args.archive,args.output)
