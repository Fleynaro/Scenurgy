"""Extract only exact original Aviators frame and lenses from a pinned GLB.
No renderer, texture inspection, or model reconstruction from a screenshot."""
from base64 import b64encode
from hashlib import sha256
from json import loads, dumps
from math import isfinite
from pathlib import Path
from struct import unpack_from, pack
from sys import argv

PARTS={"Aviators frame","Aviators lenses"}
FORMAT={5121:("B",1),5123:("H",2),5125:("I",4),5126:("f",4)}
NAMES={"SCALAR":1,"VEC2":2,"VEC3":3}

def check(ok, message):
    if not ok: raise ValueError(message)

def geometry(path, expected_hash):
    check(path.is_file() and 12<path.stat().st_size<=32*1024*1024, "Invalid local Ara GLB")
    raw=path.read_bytes()
    actual=sha256(raw).hexdigest()
    check(actual==expected_hash,"Mismatch: this is not the verified canonical Ara export")
    magic, version, length=unpack_from("<III",raw,0)
    check(magic==0x46546C67 and version==2 and length==len(raw),"Invalid GLB header")
    n,kind=unpack_from("<II",raw,12)
    check(kind==0x4E4F534A and 0<n<=2*1024*1024 and 28+n<=len(raw),"Invalid GLB metadata")
    h=loads(raw[20:20+n])
    m,k=unpack_from("<II",raw,20+n)
    check(k==0x004E4942 and 28+n+m==len(raw) and len(h["buffers"])==1 and "uri" not in h["buffers"][0],
      "External or missing canonical GLB binary")
    data=memoryview(raw)[28+n:]
    def accessor(index, t, component, ids=None):
        ac=h["accessors"][index]
        view=h["bufferViews"][ac["bufferView"]]
        check(ac["type"]==t and ac["componentType"] in component and view["buffer"]==0
              and not ac.get("normalized") and "sparse" not in ac,"Unexpected Ara accessor")
        f,size=FORMAT[ac["componentType"]]
        dim=NAMES[t]
        start,skip,count=view.get("byteOffset",0),ac.get("byteOffset",0),ac["count"]
        stride=view.get("byteStride",size*dim)
        check(0<count<=200000 and start>=0 and skip>=0 and stride>=size*dim and
           skip+(count-1)*stride+size*dim<=view["byteLength"] and start+view["byteLength"]<=len(data),
           "Array outside official GLB buffer")
        selected = range(count) if ids is None else ids
        check(all(isinstance(i,int) and 0<=i<count for i in selected),"Original aviator primitive outside shared streams")
        out=[v for i in selected for v in unpack_from(f"<{dim}{f}",data,start+skip+i*stride)]
        check(all(isfinite(q) for q in out),"Nonfinite original Aviators positions")
        return out
    check(h.get("asset",{}).get("generator")=="Ara 3D Gen character generator" and not h.get("animations"),
      "Expected exact Ara source exporter and no animation data")
    for node in h["nodes"]:
        if "mesh" not in node:continue
        # First export gate rejects transformed mesh islands instead of
        # guessing the source axis or silently applying a material offset.
        check(node.get("matrix",[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1])==[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]
            and node.get("rotation",[0,0,0,1])==[0,0,0,1] and node.get("translation",[0,0,0])==[0,0,0]
            and node.get("scale",[1,1,1])==[1,1,1], "Unexpected transformed Ara mesh")
    found={}
    for mesh in h["meshes"]:
        for p in mesh["primitives"]:
            name=h["materials"][p["material"]].get("name","")
            if name not in PARTS:continue
            check(p.get("mode",4)==4 and name not in found,"Unexpected original Aviators mesh partitions")
            attr=p["attributes"]
            tris=accessor(p["indices"],"SCALAR",{5121,5123,5125})
            check(0<len(tris)<=24000 and len(tris)%3==0,"Invalid original Aviators triangles")
            # Pinned Ara glb.ts #55–63,#89–97 uses the WHOLE dressed body
            # for the shared attribute accessors. Read only the original
            # vertices indexed by this material primitive; do not include
            # any skin/other clothing geometry in this offline output.
            author_ids=sorted(set(tris))
            vertices=len(author_ids)
            check(4<=vertices<=8000,"Invalid compact original Aviators material")
            remap={source:i for i,source in enumerate(author_ids)}
            tris=[remap[i] for i in tris]
            xyz=accessor(attr["POSITION"],"VEC3",{5126},author_ids)
            normal=accessor(attr["NORMAL"],"VEC3",{5126},author_ids)
            uv=accessor(attr["TEXCOORD_0"],"VEC2",{5126},author_ids)
            check(len(xyz)==vertices*3 and len(normal)==len(xyz) and len(uv)==vertices*2,"Invalid original Aviators attributes")
            bounds=[[min(xyz[i::3]),max(xyz[i::3])] for i in range(3)]
            spans=[hi-lo for lo,hi in bounds]
            check(0.085<spans[0]<0.29 and 0.03<spans[1]<.12 and spans[2]<0.21,
              "Material is not a head-sized original eyewear mesh in metres")
            encode=lambda format, values:b64encode(pack(f"<{len(values)}{format}",*values)).decode("ascii")
            found[name]={"positions":encode("f",xyz),"normals":encode("f",normal),"triangles":encode("H",tris),
              "uv":encode("f",uv),"vertexCount":vertices,"trianglesCount":len(tris)//3,
              "sourceIndicesSha256":sha256(pack(f"<{vertices}I",*author_ids)).hexdigest(),
              "bounds":bounds}
    check(set(found)==PARTS,"The exact two original Aviators materials were not exported")
    return {"source":"Ara aviators offline export","version":"0.29.1","commit":"dffcad4e301f887a38b9631360f476deb87a7da3",
      "glbSha256":actual,"components":found,"originalTextureImported":False}

if __name__=="__main__":
    check(len(argv)==4,"extract-aviators.py CANONICAL_GLB PROVEN_GLB_SHA256 NEW_OUTPUT_JSON")
    result=geometry(Path(argv[1]),argv[2])
    with Path(argv[3]).open("x",encoding="utf-8") as writer:
        writer.write(dumps(result,indent=2)+"\n")
