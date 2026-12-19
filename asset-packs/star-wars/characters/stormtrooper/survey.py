"""Read one known Stormtrooper GLB into a private geometry-only survey.

This pin is deliberately not a general source importer. Immutable topology
does not grant rights to distribute the output. Keep generated JSON and
source binary on the authorized Windows PC until provenance is recorded.
"""
from pathlib import Path
import argparse
import collections
import hashlib
import json
import math
import struct

PIN = "047cae519ab933b875323e88a1c6da20b3e9f299a93ea7295b5c32b0c11e25f3"
# Explicit draw aliases stop dismemberment caps from becoming visible body
# surfaces simply because the original glTF includes every node in Scene.
INTACT = {
    0:"waist-plates", 1:"hips-fabric", 2:"left-leg", 3:"left-knee-lining",
    4:"right-leg", 5:"right-knee-lining", 6:"torso-plates", 7:"collar-trim",
    8:"helmet", 9:"left-arm-lining", 10:"left-arm-plates",
    12:"left-glove", 13:"left-hand-plate", 16:"left-shoulder",
    17:"right-arm-lining", 18:"right-shoulder", 19:"right-arm-plates",
    21:"right-glove", 22:"right-hand-plate", 26:"collar-fabric", 30:"torso-fabric",
}
CAPS = frozenset((11,14,15,20,23,24,25,27,28,29,31,32))
TYPE = {5121:"B", 5123:"H", 5125:"I", 5126:"f"}
WIDTH = {"SCALAR":1, "VEC3":3, "VEC4":4, "MAT4":16}

class Survey:
    """Only copies indexed vertex attributes, weights and rest landmarks."""
    def __init__(self, source):
        self.data = source.read_bytes()
        if hashlib.sha256(self.data).hexdigest() != PIN:
            raise ValueError("The source does not match the surveyed geometry pin")
        magic, version, size, length, kind = struct.unpack_from("<4sIIII", self.data)
        if (magic,version,size,kind) != (b"glTF",2,len(self.data),0x4e4f534a):
            raise ValueError("Invalid GLB JSON prefix")
        self.header = json.loads(self.data[20:20+length])
        length_bin, kind_bin = struct.unpack_from("<II", self.data, 20+length)
        self.start = 28+length
        if kind_bin != 0x004e4942 or self.start+length_bin != len(self.data):
            raise ValueError("Invalid GLB binary prefix")
        self.binary_end = self.start+length_bin
        self.skin, = self.header["skins"]
        self.names = [self.header["nodes"][i]["name"] for i in self.skin["joints"]]
        if len(set(self.names)) != 53: raise ValueError("Ambiguous source joints")

    def read(self, key, component, shape):
        """Read a pinned typed accessor; image buffer views are never read."""
        a = self.header["accessors"][key]
        v = self.header["bufferViews"][a["bufferView"]]
        if a["componentType"] not in component or a["type"] != shape or v["buffer"] != 0 or a.get("normalized") or "sparse" in a:
            raise ValueError("Unexpected source accessor")
        spec = struct.Struct("<"+TYPE[a["componentType"]]*WIDTH[shape])
        lo = self.start+v.get("byteOffset",0)
        off = lo+a.get("byteOffset",0)
        stride = v.get("byteStride",spec.size)
        hi = off+(a["count"]-1)*stride+spec.size
        if not (lo <= off <= hi <= lo+v["byteLength"] <= self.binary_end and stride >= spec.size):
            raise ValueError("Invalid source accessor bounds")
        return [spec.unpack_from(self.data,off+i*stride) for i in range(a["count"])]

    def binds(self):
        """Invert IBind column-major translation with orthogonal equal-length axes.
        A_B^-1 = A_B^T / s^2. Scale^2, not scale, is required for this source:
        Blender made the inverse joint transforms ten times larger.
        """
        rows = self.read(self.skin["inverseBindMatrices"],(5126,),"MAT4")
        joints = {}
        for name,row in zip(self.names,rows,strict=True):
            columns = [row[i:i+3] for i in (0,4,8)]
            t = row[12:15]
            normsq = sum(v*v for v in columns[0])
            if not (99.99 < normsq < 100.01): raise ValueError("Unexpected source basis")
            joints[name] = [-sum(x*y for x,y in zip(b,t))/normsq for b in columns]
        return joints

    def stock(self):
        """Keep UV-split vertices with original normals and weights.
        For *semantic components only*, group edge-connected triangles
        using position weld at 0.0001 source units (approximately 30 um
        after stature normalisation). Never use this weld on live skin.
        """
        result=[]
        meshes=self.header["meshes"]
        if len(meshes)!=33 or set(range(33)) != set(INTACT)|CAPS:
            raise ValueError("Unexpected source mesh inventory")
        for mid,m in enumerate(meshes):
            (pr,)=m["primitives"]
            is_cap="_cap_" in m["name"] and pr["material"]==3
            if is_cap != (mid in CAPS):
                raise ValueError("Unexpected source cap")
            if is_cap: continue
            if pr.get("mode",4)!=4: raise ValueError("Only indexed triangles")
            a=pr["attributes"]
            p=self.read(a["POSITION"],(5126,),"VEC3")
            n=self.read(a["NORMAL"],(5126,),"VEC3")
            js=self.read(a["JOINTS_0"],(5121,5123),"VEC4")
            weights=self.read(a["WEIGHTS_0"],(5126,),"VEC4")
            ix=[i for (i,) in self.read(pr["indices"],(5121,5123,5125),"SCALAR")]
            if not (len(p)==len(n)==len(js)==len(weights)) or len(ix)%3 or any(i>=len(p) for i in ix):
                raise ValueError("Invalid source mesh cardinality")
            if any(not math.isfinite(x) for v in p+n for x in v):
                raise ValueError("Nonfinite position or normal")
            grouped=collections.defaultdict(list)
            for j,w in zip(js,weights,strict=True):
                if not all(0<=v<=1 for v in w) or abs(sum(w)-1)>1e-5 or max(j)>=len(self.names):
                    raise ValueError("Invalid source weight")
            parent=list(range(len(p)))
            def find(i):
                while parent[i]!=i:
                    i=parent[i]
                return i
            def join(a,b):
                a,b=find(a),find(b)
                parent[max(a,b)]=min(a,b)
            welded={}
            for i,xyz in enumerate(p):
                key=tuple(round(x,4) for x in xyz)
                join(i,welded.setdefault(key,i))
            for off in range(0,len(ix),3):
                i,j,k=ix[off:off+3]
                join(i,j)
                join(i,k)
            for off in range(0,len(ix),3):
                face=ix[off:off+3]
                grouped[find(face[0])].extend(face)
            def rank(faces):
                bounds=zip(*(p[v] for v in set(faces)))
                return (-len(faces),*(min(c) for c in bounds))
            result.append(dict(id=INTACT[mid], positions=p, normals=n, joints=js,
                               weights=weights, sections=sorted(grouped.values(),key=rank)))
        tris=sum(len(s)//3 for m in result for s in m["sections"])
        if tris!=2729: raise ValueError("Intact geometry reference count changed")
        return result

def main():
    """With no --out, audit only. Output may not overwrite any existing file."""
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source",type=Path)
    parser.add_argument("--out",type=Path)
    opts=parser.parse_args()
    survey=Survey(opts.source)
    stock=survey.stock()
    print(json.dumps(dict(sourcePin=PIN, intact=len(stock), excludedCaps=len(CAPS),
                          triangles=2729, components={m["id"]:len(m["sections"]) for m in stock})))
    if opts.out:
        with opts.out.open("x",encoding="utf-8") as f:
            json.dump(dict(version=1, sourcePin=PIN, joints=survey.names,
                           binds=survey.binds(), stock=stock),f,separators=(",",":"),allow_nan=False)

if __name__=="__main__":
    main()
