"""Repack only pinned Ara CC0 garment proxies. No renderer or texture imports."""
from base64 import b64encode
from collections import defaultdict
from gzip import GzipFile
from hashlib import file_digest, sha256
from io import BytesIO
from json import dumps, loads
from math import isfinite
from pathlib import Path
from struct import pack, unpack_from
from sys import argv
from zipfile import ZipFile

ARCHIVE = "148b8dc2f63977d4f9264d190b672499e2fa9a75ba4dd8ffa1cc68de5fdcfe5d"
PIN = "dffcad4e301f887a38b9631360f476deb87a7da3"
MEMBERS = {
    "LICENSE.txt": "be48c8a008d5e7c4e7d6a4a8c8155cbf65c417af4dc02c89014640bb1e975dc1",
    "catalog.json": "1bddfa1c401c26f7c59896420626940198e656048ae20302d430bc569eaddf6c",
    "base.pack": "5601a457a91e76c20ae11e02623724bcbf4d81dce58a3e039ae50decd67f296e",
    "proxies/outfit_male_casualsuit01.pack": "b4d58f202cfcfd3468f362cc15b89731a0a6dd06d79740593b2a94b3bf3ffdce",
    "proxies/outfit_toigo_halter_dress_midi.pack": "94497ca9a260f9a52d83421b72060a3d569e773022d932a9539bfe1a41b7634b",
    "proxies/shoes_shoes01.pack": "42a44adcfc72c6d14082a31eabea8641adb7fc1253e0ed53d4e02355c2e4a21f",
    "proxies/hat_fedora01.pack": "15448dc2a4a12713e16e90ef59578b1e882d0ea686b87506940d113fcae15291",
}
ENTRIES = {
    "male_casualsuit01": ("outfit", ("male-casual01-shirt", "male-casual01-jeans")),
    "toigo_halter_dress_midi": ("outfit", ("toigo-halter-midi",)),
    "shoes01": ("shoes", ("shoes01",)),
    "fedora01": ("hat", ("fedora01",)),
}
TYPES = {"Uint8Array": ("B", 1), "Uint16Array": ("H", 2), "Uint32Array": ("I", 4), "Float32Array": ("f", 4)}
VISIBLE, SAMPLES = 13380, 19158

def check(ok, detail):
    if not ok: raise ValueError(detail)

def member(z, name):
    matches = [info for info in z.infolist() if info.filename == name]
    check(len(matches) == 1 and name in MEMBERS and not matches[0].is_dir() and
          matches[0].file_size < 5 * 1024 * 1024, "Invalid allowed member: " + name)
    raw = z.read(matches[0])
    check(sha256(raw).hexdigest() == MEMBERS[name], "Unknown revision of " + name)
    return raw

def unpack(raw):
    with GzipFile(fileobj=BytesIO(raw)) as src:
        data = src.read(8*1024*1024+1)
    check(8 < len(data) <= 8*1024*1024 and data[:4] == b"MHP1", "Invalid format")
    n = unpack_from("<I", data, 4)[0]
    check(0<n<256*1024 and n%4==0 and n+8<=len(data), "Invalid header")
    h = loads(data[8:8+n])
    a = {}
    for row in h["arrays"]:
        key, (f,size) = row["name"], TYPES[row["type"]]
        start, count = row["offset"], row["length"]
        check(key not in a and start>=0 and start%4==0 and count>=0 and
             8+n+start+count*size<=len(data), "Invalid packed array")
        a[key] = unpack_from(f"<{count}{f}", data, 8+n+start)
    return h["meta"], a

def groups(faces, count):
    parent = list(range(count))
    def root(x):
        while parent[x]!=x:
            parent[x]=parent[parent[x]]
            x=parent[x]
        return x
    for face in faces:
        for j in face[1:]: parent[root(j)] = root(face[0])
    out = defaultdict(list)
    for i, face in enumerate(faces): out[root(face[0])].append(i)
    return list(out.values())

def partition(name, fv, fu, vertices, uvs):
    # Match pinned authored islands by their smallest original face ID. Do
    # not split triangles or crop geometry to a guessed horizontal plane.
    if name == "male_casualsuit01":
        by_first = {min(g): g for g in groups(fu,uvs)}
        check(set(by_first) == {0,43,2091,2095,6325,7131}, "Unexpected male wardrobe atlas")
        pieces = [[i for k in [0,43,6325,7131] for i in by_first[k]],
                  [i for k in [2091,2095] for i in by_first[k]]]
        check(tuple(map(len,pieces)) == (4006,4330), "Unexpected male waist ownership")
    else:
        pieces = [list(range(len(fv)))]
    check(sorted(i for g in pieces for i in g)==list(range(len(fv))), "Face was duplicated/lost")
    return [sorted(g) for g in pieces]

def coords(a, scale, body):
    ratio = [abs(body[3*p[0]+d]-body[3*p[1]+d])/p[2] if p else 1 for d,p in enumerate(scale)]
    return [tuple(sum(a["weights"][3*i+j]*body[3*a["refs"][3*i+j]+d] for j in range(3))
                   +a["offsets"][3*i+d]*ratio[d] for d in range(3)) for i in range(len(a["refs"])//3)]

def sub(a,b):return tuple(x-y for x,y in zip(a,b))
def dot(a,b):return sum(x*y for x,y in zip(a,b))
def vlerp(a,b,t):return tuple(x+t*(y-x) for x,y in zip(a,b))

def distance2(p,a,b,c):
    # Orthogonal projection lies in the triangle iff its barycentric
    # weights are nonnegative. Otherwise an edge is nearest.
    u,v,q=sub(b,a),sub(c,a),sub(p,a)
    uu,uv,vv=dot(u,u),dot(u,v),dot(v,v)
    uq,vq=dot(u,q),dot(v,q)
    determinant=uu*vv-uv*uv
    if determinant>1e-14:
        x,y=(uq*vv-vq*uv)/determinant,(vq*uu-uq*uv)/determinant
        if x>=0 and y>=0 and x+y<=1:
            d=tuple(x0-x*x1-y*x2 for x0,x1,x2 in zip(q,u,v))
            return dot(d,d)
    def edge(a,b):
        d,q=sub(b,a),sub(p,a); k=dot(d,d)
        e=sub(p,vlerp(a,b,max(0,min(1,dot(d,q)/k)))) if k>1e-14 else q
        return dot(e,e)
    return min(edge(a,b),edge(b,c),edge(c,a))

def masks(kind, old, base_faces, faces, pieces, positions, base):
    d=set(old)
    check(all(0<=i<SAMPLES for i in d), "Invalid mask sample")
    if kind=="outfit":
        # Ara's own body rule keeps the inner mask only: the edge of
        # the archive's deletion chart is wider than the actual garment.
        edge={j for face in base_faces if any(i not in d for i in face) for j in face}
        d-=edge
    d=sorted(i for i in d if i<VISIBLE)
    if len(pieces)==1: return [d]
    tris=[]
    for ids in pieces:
        rows=[]
        for index in ids:
            a,b,c,e=(positions[j] for j in faces[index])
            rows += [(a,b,c),(a,c,e)]
        tris.append([(min(t[1] for t in row),max(t[1] for t in row),row) for row in rows])
    lo=[min(x[0] for x in group) for group in tris]
    hi=[max(x[1] for x in group) for group in tris]
    # Most data is far from the sewing seam and can be placed by the
    # garments' spans. The shared waist band tests actual proxy triangles.
    out=[[],[]]
    for index in d:
        p=base[3*index:3*index+3]; y=p[1]
        if y>hi[1]+0.12: k=0
        elif y<lo[0]-0.12: k=1
        else:
            best=[]
            for group in tris:
                score=float("inf")
                for ymin,ymax,tr in group:
                    if max(0,ymin-y,y-ymax)**2 >= score:continue
                    a,b,c=tr
                    score=min(score,distance2(p,a,b,c))
                best.append(score)
            k=0 if best[0]<=best[1] else 1
        out[k].append(index)
    check(sorted(out[0]+out[1])==d, "Split mask failed to round-trip")
    return out

def compact(a, faces, uvfaces, ids, mask):
    points=sorted({i for f in ids for i in faces[f]})
    mapping={v:i for i,v in enumerate(points)}
    rawuv=sorted({i for f in ids for i in uvfaces[f]})
    uvmapping={v:i for i,v in enumerate(rawuv)}
    selected=lambda a,rows,n: [a[i*n+j] for i in rows for j in range(n)]
    arrays={
        "refs":("H",selected(a["refs"],points,3)),
        "weights":("f",selected(a["weights"],points,3)),
        "offsets":("f",selected(a["offsets"],points,3)),
        "faces":("H",[mapping[i] for f in ids for i in faces[f]]),
        "faceUVs":("H",[uvmapping[i] for f in ids for i in uvfaces[f]]),
        "uvs":("f",selected(a["uvs"],rawuv,2)),
        "mask":("H",mask),
        "sourceFaces":("H",ids),
        "sourceVertices":("H",points),
        "sourceUVs":("H",rawuv),
    }
    return {k:b64encode(pack(f"<{len(v)}{kind}",*v)).decode("ascii") for k,(kind,v) in arrays.items()}

def run(src,dst):
    with src.open("rb") as file:
        check(src.stat().st_size==74279770 and file_digest(file,"sha256").hexdigest()==ARCHIVE,
              "Not the pinned Ara archive")
    dst.mkdir(parents=True,exist_ok=False)
    with ZipFile(src) as z:
        license_text=member(z,"LICENSE.txt")
        check(b"clothes and proxy meshes" in license_text and b"CC0 1.0 Universal" in license_text,
              "Missing CC0 proxy license")
        catalog=loads(member(z,"catalog.json"))
        bm, ba=unpack(member(z,"base.pack"))
        check(bm["vertexCount"]==SAMPLES and bm["faceCount"]==13378,"Unknown base")
        body=ba["positions"]
        base_faces=[ba["faceVerts"][i:i+4] for i in range(0,len(ba["faceVerts"]),4)]
        report=[]
        for name,(kind,ids) in ENTRIES.items():
            path="proxies/"+kind+"_"+name+".pack"
            group={"outfit":"outfits","shoes":"shoes","hat":"hats"}[kind]
            entry=next((e for e in catalog[group] if e["id"]==name and e["file"]==path),None)
            check(entry is not None,"Missing catalog proxy: "+name)
            h,a=unpack(member(z,path))
            n=h["vertexCount"]
            check(h["kind"]==kind and h["id"]==name and 0<n<65536,"Mismatched proxy identity")
            check(all(len(a[k])==3*n for k in ("refs","offsets","weights")) and
                  all(0<=i<SAMPLES for i in a["refs"]) and all(0<=v<n for v in a["faceVerts"]) and
                  all(isfinite(v) for key in ("weights","offsets","uvs") for v in a[key]) and
                  all(abs(sum(a["weights"][i:i+3])-1)<0.002 for i in range(0,3*n,3)),"Invalid authored fit")
            uvs=len(a["uvs"])//2; quad_count=len(a["faceSizes"])
            check(all(n==4 for n in a["faceSizes"]) and len(a["faceVerts"])==len(a["faceUVs"])==4*quad_count
                  and all(0<=i<uvs for i in a["faceUVs"]),"Unexpected proxy topology")
            faces=[a["faceVerts"][i:i+4] for i in range(0,4*quad_count,4)]
            uf=[a["faceUVs"][i:i+4] for i in range(0,4*quad_count,4)]
            parts=partition(name,faces,uf,n,uvs)
            cover=masks(kind,a["deleteVerts"],base_faces,faces,parts,coords(a,h["scale"],body),body)
            for key,f,mask in zip(ids,parts,cover):
                row={"id":key,"source":name,"part":len(f),"scale":h["scale"],
                     "arr":compact(a,faces,uf,f,mask)}
                (dst/(key+".ts")).write_text(
                    "// Generated from pinned Ara CC0 proxies; see provenance.json.\nexport default "+
                    dumps(row,separators=(",",":"))+";\n",encoding="utf-8")
                report.append({"id":key,"source":path,"sha256":MEMBERS[path],"quads":len(f),
                               "mask":len(mask),"authoredUV":True,"textureCopied":False})
        (dst/"provenance.json").write_text(dumps({"upstream":PIN,"archive":ARCHIVE,"license":"CC0-1.0",
          "licenseSha256":MEMBERS["LICENSE.txt"],"entries":report},indent=2)+"\n",encoding="utf-8")
        (dst/"LICENSE.txt").write_bytes(license_text)

if __name__=="__main__":
    check(len(argv)==3,"Usage: python3 -B convert.py PINNED_ARA_ZIP NEW_OUTPUT_DIR")
    run(Path(argv[1]),Path(argv[2]))
