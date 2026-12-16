#!/usr/bin/env python3
"""Restore only the source-connected pilot-chair islands of the signed v9 Near kit."""
import argparse
import base64
import collections
import gzip
import hashlib
import pathlib
import re
import struct
import json

EXPECTED_SOURCE = "00848ef5912969b7f59e7e9d3408f5bcbefadf279ae1f8082eb24d52459247f0"
SEAT = {
    # Seat base/backrest, hidden rider-side stretchers and thin supports.
    49:36, 83:28, 97:24, 274:24, 275:32, 276:36, 289:24, 290:32,
    # Author's shallow horizontal pads and ribs, each a separate island.
    **{i:8 for i in range(84,97)}, **{i:8 for i in range(98,103)},
    161:8, 163:8,
    # Actual mirror side braces and bolsters. No controls or nearby shells.
    268:68,281:68,278:22,279:22,285:22,286:22,288:96,291:96,
}
OLD = {49,83,97,274,275,276,289,290}
FRAME = {268,281,278,279,285,286}
CENTRAL_RIBS = {*range(84,97),161,163}
MAX = 16400

def vec(data, offset):
    return struct.unpack_from("<3f",data,offset)

def input_geometry(path):
    raw=path.read_bytes()
    if hashlib.sha256(raw).hexdigest()!=EXPECTED_SOURCE:
        raise ValueError("Wrong artist source file")
    magic,version,length,jlen,jtype=struct.unpack_from("<4sIIII",raw)
    if (magic,version,length,jtype)!=(b"glTF",2,len(raw),0x4e4f534a):
        raise ValueError("Bad glTF header")
    data=json.loads(raw[20:20+jlen])
    blen,bkind=struct.unpack_from("<II",raw,20+jlen)
    if bkind!=0x004e4942: raise ValueError("Missing geometry chunk")
    # Use no material, texture, UV, tangent, image or source droid accessor.
    node=data["nodes"][0]["matrix"]
    if tuple(round(a) for a in node)!=(1,0,0,0,0,0,-1,0,0,1,0,0,0,0,0,1):
        raise ValueError("Unexpected recorded source frame")
    buffers=memoryview(raw)[28+jlen:28+jlen+blen]
    mesh=data["meshes"][1]["primitives"][0]
    def get(k,n):
        a=data["accessors"][k]; view=data["bufferViews"][a["bufferView"]]
        fmt={5126:'f',5125:'I',5123:'H'}[a["componentType"]]*n
        length=struct.calcsize("<"+fmt); start=view.get("byteOffset",0)+a.get("byteOffset",0)
        return [struct.unpack_from("<"+fmt,buffers,start+i*view.get("byteStride",length)) for i in range(a["count"])]
    points=[(x,z,-y) for x,y,z in get(mesh["attributes"]["POSITION"],3)]
    normals=[(x,z,-y) for x,y,z in get(mesh["attributes"]["NORMAL"],3)]
    idx=[i for (i,) in get(mesh["indices"],1)]
    tris=[tuple(idx[i:i+3]) for i in range(0,len(idx),3)]
    if len(tris)!=10343: raise ValueError("Wrong skin mesh")
    # Weld for connected-component discovery only. Export the original
    # position and hard normal corners using their original separate indices.
    pids={}
    proxy=[pids.setdefault(tuple(round(a,6) for a in x),len(pids)) for x in points]
    parent=list(range(len(pids)))
    def root(a):
        while parent[a]!=a:
            parent[a]=parent[parent[a]]; a=parent[a]
        return a
    for a,b,c in tris:
        r=root(proxy[a])
        parent[root(proxy[b])]=r
        parent[root(proxy[c])]=r
    group={}
    for t in tris:group.setdefault(root(proxy[t[0]]),[]).append(t)
    groups=list(group.values())
    if len(groups)!=301: raise ValueError("Wrong connected geometry")
    return points,normals,groups

def original_kit(path):
    text=path.read_text("utf-8")
    payload="".join(re.findall(r'"([A-Za-z0-9+/=]{4,})"',text.split("].join",1)[0]))
    decoded=gzip.decompress(base64.b64decode(payload,validate=True))
    ck=re.search(r'export const sha256 = "([a-f0-9]{64})";',text).group(1)
    if hashlib.sha256(decoded).hexdigest()!=ck or decoded[:6]!=b"E2V9\x00\x10":
        raise ValueError("Wrong signed Near kit")
    p=200; parsed={}
    for k in range(struct.unpack_from("<H",decoded,6)[0]):
        i,g,oo,cc,v,ix=struct.unpack_from("<BHBBxHI",decoded,p)
        owner=decoded[p+12:p+12+oo].decode("ascii"); coat=decoded[p+12+oo:p+12+oo+cc].decode("ascii")
        q=p+12+oo+cc
        points=[vec(decoded,q+12*j) for j in range(v)]
        faces=[struct.unpack_from("<HHH",decoded,q+v*24+2*j) for j in range(0,ix,3)]
        nxt=q+v*24+ix*2
        if (i,g) in parsed:raise ValueError("Repeated source detail group")
        parsed[i,g]=(owner,coat,points,faces,decoded[p:nxt])
        p=nxt
    if p!=len(decoded) or len(parsed)!=175 or sum(len(k[3]) for k in parsed.values())!=15197:
        raise ValueError("Unexpected Near archive")
    return decoded[:200],parsed

def new_record(i,g,owner,coat,points,normals,tris):
    # The same v9 ordering; no alternative material or runtime fallback.
    seen={}
    ix=bytearray()
    for t in tris:
        if len(set(t))!=3:raise ValueError("Degenerate seat triangle")
        for a in t:ix+=struct.pack("<H",seen.setdefault(a,len(seen)))
    ho=owner.encode("ascii"); hc=coat.encode("ascii")
    h=struct.pack("<BHBBxHI",i,g,len(ho),len(hc),len(seen),len(ix)//2)
    return h+ho+hc+b"".join(struct.pack("<3f",*points[i]) for i in seen)+b"".join(struct.pack("<3f",*normals[i]) for i in seen)+ix

def emit(base, glb, out):
    head,old=original_kit(base)
    points,normals,groups=input_geometry(glb)
    if {g for (i,g),v in old.items() if v[0]=="cockpit.seat" and i==1}!=OLD or sum(len(old[1,g][3]) for g in OLD)!=126:
        raise ValueError("Old chair owners differ")
    foreign=set()
    sig=lambda q:tuple(sorted(tuple(round(a,6) for a in x) for x in q))
    for k,(owner,coat,p,f,raw) in old.items():
        if k[0]==1 and k[1] in OLD:continue
        foreign.update(sig(p[j] for j in t) for t in f)
    added=set(); replacement={}
    for g,c in SEAT.items():
        ts=groups[g]
        if len(ts)!=c:raise ValueError(f"Unexpected seat component {g}")
        used={i for t in ts for i in t}
        s={points[i] for i in used}
        if g in OLD:
            if not set(old[1,g][2])<=s:raise ValueError(f"Chair {g} missing existing original corners")
        elif (1,g) in old:raise ValueError(f"Seat fixture {g} already emitted")
        if not all(abs(x)<=.226 and -.245<=y<=.497 and -1.037<=z<=-.747 for x,y,z in s):
            raise ValueError(f"Chair fixture {g} outside signed skin region")
        for t in ts:
            stamp=sig(points[j] for j in t)
            if stamp in foreign or stamp in added:raise ValueError(f"Duplicate visible seat geometry {g}")
            added.add(stamp)
        replacement[1,g]=new_record(1,g,"cockpit.seat","frame" if g in FRAME else "cushion",points,normals,ts)
    h=bytearray(head)
    struct.pack_into("<H",h,6,len(old)+len(SEAT)-len(OLD))
    records=[replacement[k] if k in replacement else v[4] for k,v in old.items()]
    records+=[v for k,v in replacement.items() if k not in old]
    expected=15197-126+sum(SEAT.values())
    if expected>MAX:raise ValueError("Seats exceed local Near budget")
    raw=bytes(h)+b"".join(records)
    payload=base64.b64encode(gzip.compress(raw,compresslevel=9,mtime=0)).decode("ascii")
    digest=hashlib.sha256(raw).hexdigest()
    text="// Generated from the attributed Eta-2 source. Indexed geometry only; no maps or stock DB.\n"
    text+='export const packed = [\n  '+',\n  '.join(json.dumps(payload[i:i+112]) for i in range(0,len(payload),112))
    text+=',\n].join("");\nexport const bytes = '+str(len(raw))+';\nexport const sha256 = '+json.dumps(digest)+';\n'
    with out.open("x",encoding="utf-8",newline="\n") as f:f.write(text)
    print(json.dumps({"originalTriangles":15197,"originalSeatTriangles":126,"newSeatTriangles":sum(SEAT.values()),
                      "restoredIslands":len(SEAT), "newTotalTriangles":expected,
                      "untouchedNearIslands":len(old)-len(OLD),"sha256":digest,"bytes":len(raw)}))

if __name__=="__main__":
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("baseline",type=pathlib.Path);ap.add_argument("source",type=pathlib.Path);ap.add_argument("output",type=pathlib.Path)
    args=ap.parse_args();emit(args.baseline,args.source,args.output)
