"""Admit only the verified genuine original Ara visible eyewear topology."""
from base64 import b64decode
from hashlib import sha256
from json import dumps, loads
from pathlib import Path
from struct import iter_unpack, pack
from base64 import b64encode
from math import isfinite, hypot
from sys import argv

COMPACT = "10ef8e5add3700bef4ea4926f4873038b77e62a725e31a88291298c48898d572"
REFERENCE = "2de0208e450a03e9affdfc9e6cabe476fa56a0a544940e615257dcf26d1577b3"
ORIGINAL = "d080fad345d6d2a5b4635e06dbfe98d25fcb20c8bb71ef849bc12ce3f8bf8483"
PANELS = {
    "Aviators frame": [("rim.left",0,343,0,576,0),("rim.right",343,343,576,576,0),
        ("temple.left",686,28,1152,36,0),("temple.right",714,28,1188,36,0),
        ("bridge",742,21,1224,24,0),("top.bar",763,21,1248,24,0),
        ("nose.pad.left",784,40,1272,64,16),("nose.pad.right",824,40,1336,64,16)],
    "Aviators lenses": [("lens.left",0,245,0,384,48),("lens.right",245,245,384,384,48)],
}

def guard(ok, why):
    if not ok: raise ValueError(why)

def pinned(path,sha):
    raw=path.read_bytes()
    guard(0<len(raw)<=100000 and sha256(raw).hexdigest()==sha,"Unexpected original eyewear evidence")
    return loads(raw)

def install(extracted,reference,path):
    c=pinned(extracted,COMPACT);ref=pinned(reference,REFERENCE)
    guard(c["glbSha256"]==ref["glbSha256"]==ORIGINAL,"Not the registered authentic original source")
    guard(set(c["components"])==set(PANELS) and c["originalTextureImported"] is False and
          ref["textureImagesExported"] is False and ref["bodyGeometryExported"] is False,
          "Original asset contains something outside the authorized optical component")
    material=[]
    for name,spec in PANELS.items():
        src=c["components"][name]
        xyz=list(iter_unpack("<fff",b64decode(src["positions"])))
        normals=list(iter_unpack("<fff",b64decode(src["normals"])))
        uv=list(iter_unpack("<ff",b64decode(src["uv"])))
        triangles=list(iter_unpack("<HHH",b64decode(src["triangles"])))
        guard(len(xyz)==len(normals)==len(uv)==src["vertexCount"] and
              len(triangles)==sum(row[4] for row in spec)==src["trianglesCount"],"Changed source streams")
        guard(all(all(isfinite(v) for v in row) for row in xyz+normals+uv) and
              all(abs(hypot(*row)-1)<1e-4 for row in normals),"Nonfinite source geometry")
        native=[];panels=[]
        for key,begin,count,first,n,expected in spec:
            idx=len(native);dropped=0
            for a,b,z in triangles[first:first+n]:
                guard(all(begin<=i<begin+count for i in (a,b,z)),"Authored component lost its identity")
                x=[j-i for i,j in zip(xyz[a],xyz[b])];y=[j-i for i,j in zip(xyz[a],xyz[z])]
                area=[x[(d+1)%3]*y[(d+2)%3]-x[(d+2)%3]*y[(d+1)%3] for d in range(3)]
                if area==[0,0,0]:
                    dropped+=1;continue
                guard(sum(area[d]*(normals[a][d]+normals[b][d]+normals[z][d]) for d in range(3))>0,
                      "Unexpected original nonzero winding")
                native.extend((a,b,z))
            guard(dropped==expected,"Unexpected authored zero-area pole count")
            panels.append({"id":key,"vertex":begin,"vertices":count,"start":idx,"count":len(native)-idx,
                "authoredTriangles":n,"degenerateIgnored":dropped})
        pixels=b64encode(pack(f"<{len(native)}H",*native)).decode("ascii")
        material.append({"name":name,"positions":src["positions"],"normals":src["normals"],"uv":src["uv"],
            "indices":pixels,"sourceIndicesSha256":src["sourceIndicesSha256"],"parts":panels})
    result={"reference":ref["reference"],"upstream":ref["upstream"],"source":ORIGINAL,"materials":material}
    guard(not path.exists(),"Use a new eyewear output directory")
    path.mkdir(parents=True)
    (path/"original-aviators.ts").write_text("// Exact original Ara Aviators, visible authored topology only.\nexport default "+
        dumps(result,separators=(",",":"))+";\n",encoding="utf-8")
    manifest={"upstream":ref["upstream"],"source":ORIGINAL,"compacted":COMPACT,"reference":REFERENCE,
      "license":"Ara MIT source and upstream character-export grant",
      "visibleTriangles":{"frame":1368,"lenses":672},
      "droppedZeroArea":{"frame":32,"lenses":96},"copiedTextures":False,"copiedBody":False,
      "parts":[{"material":m["name"],"components":m["parts"]} for m in material]}
    (path/"aviators-provenance.json").write_text(dumps(manifest,indent=2)+"\n",encoding="utf-8")

if __name__=="__main__":
    guard(len(argv)==4,"Usage: install-original-aviators.py EXACT_COMPACT_JSON EXACT_REFERENCE_JSON NEW_OUTPUT_DIR")
    install(*map(Path,argv[1:]))
