"""Rebuild the native adult atlas from an exact Ara CLI release; no network."""
from collections import defaultdict
from pathlib import Path
from struct import pack
from base64 import b64encode
from json import dumps
from hashlib import sha256
from itertools import product
from argparse import ArgumentParser
from math import isfinite
from source import check, source, morph, UPSTREAM, SOURCE, RELEASE
from topology import reduce_levels

SIDES = ("left", "right")
FINGERS = ("Thumb", "Index", "Middle", "Ring", "Little")
ORIGINS = ("african", "asian", "caucasian")
STEPS = ("min", "average", "max")
# Only authored shape controls used in the runtime. The maps include both
# sides of paired channels. Names, not the order of sliders, are the ABI.
SHAPE = {
    "faceWidth":"head/head-scale-horiz", "faceDepth":"head/head-scale-depth",
    "jawWidth":"chin/chin-bones", "chinLength":"chin/chin-height",
    "chinWidth":"chin/chin-width", "chinProjection":"chin/chin-prominent",
    "cheekbones":"cheek/cheek-bones", "cheeks":"cheek/cheek-volume",
    "earSize":"ears/ear-scale", "earAngle":"ears/ear-wing",
    "eyeSize":"eyes/eye-scale", "eyeSpacing":"eyes/eye-trans",
    "eyeTilt":"eyes/eye-corner1", "eyeOpening":"eyes/eye-height2",
    "browHeight":"eyebrows/eyebrows-trans:down|up", "browArch":"eyebrows/eyebrows-angle",
    "lidFold":"eyes/eye-eyefold", "noseWidth":"nose/nose-scale-horiz",
    "noseLength":"nose/nose-scale-vert", "noseBridge":"nose/nose-scale-depth",
    "noseTip":"nose/nose-point", "mouthWidth":"mouth/mouth-scale-horiz",
    "mouthHeight":"mouth/mouth-trans:down|up",
    "lipVolume":"mouth/mouth-lowerlip-volume mouth/mouth-upperlip-volume",
    "chestSize":"torso/torso-scale-depth", "hipWidth":"hip/hip-scale-horiz",
    "handSize":"armslegs/hand-scale", "footSize":"armslegs/foot-scale",
    "armLength":"armslegs/upperarm-scale-vert armslegs/lowerarm-scale-vert",
    "armSize":"armslegs/upperarm-scale-horiz armslegs/upperarm-scale-depth armslegs/lowerarm-scale-horiz armslegs/lowerarm-scale-depth",
    "thighSize":"armslegs/upperleg-scale-horiz armslegs/upperleg-scale-depth",
    "calfSize":"armslegs/lowerleg-scale-horiz armslegs/lowerleg-scale-depth",
    "legLength":"armslegs/upperlegs-height armslegs/lowerlegs-height",
}


def selection(catalog):
    sliders = {s["id"]: s for group in catalog for s in group["sliders"]}
    for sex, age in product(("female","male"), ("young","old")):
        for origin in ORIGINS:
            yield f"{origin}:{sex}:{age}", [f"macrodetails/{origin}-{sex}-{age}"]
        for m, f in product(STEPS,repeat=2):
            if m != "average" or f != "average":
                yield f"{sex}:{age}:{m}:{f}", [f"macrodetails/universal-{sex}-{age}-{m}muscle-{f}weight"]
    for channel, group in SHAPE.items():
        for index, op in enumerate(("min", "max")):
            pairs = [pair for name in group.split() for pair in sliders[name]["targets"]]
            check(all(len(pair)==2 and pair[index] for pair in pairs), channel)
            yield f"{channel}:{op}", [pair[index] for pair in pairs]
    expressions = {
        "eyeBlink":"eye-{}-closure", "eyeWide":"eye-{}-opened-up",
        "eyeSquint":"eye-{}-slit", "browDown":"eyebrows-{}-down",
        "browOuterUp":"eyebrows-{}-extern-up", "noseSneer":"nose-{}-elevation",
    }
    for origin in ORIGINS:
        prefix = f"expression/units/{origin}/"
        for name, unit in expressions.items():
            for side in SIDES:
                yield f"{origin}:{name}{side.title()}", [prefix+unit.format(side)]
        yield origin+":browInnerUp", [prefix+f"eyebrows-{s}-inner-up" for s in SIDES]
        yield origin+":mouthPucker", [prefix+"mouth-pursing"]
        yield origin+":mouthFunnel", [prefix+"mouth-protusion"]


def joints(meta):
    # Reproduce the exact Scenurgy joint order. Facial muscles are sparse
    # expression fields on head vertices, not a second superimposed rig.
    rig=[]
    remap={}
    by_name={b["name"]:b for b in meta["bones"]}
    def add(name, parent, source, *aliases):
        rig.append([name, parent, meta["joints"][by_name[source]["head"]]])
        for alias in (source,)+aliases:
            remap[alias]=name
    add("hips", None, "spine05", "root", "pelvis.L", "pelvis.R")
    add("spine", "hips", "spine04")
    add("lumbar", "spine", "spine03")
    add("chest", "lumbar", "spine02", "spine01", "breast.L", "breast.R")
    add("neck", "chest", "neck01", "neck02")
    add("cervical", "neck", "neck03")
    add("head", "cervical", "head")
    for side in SIDES:
        key = "."+side[0].upper()
        add(side+"Shoulder", "chest", "clavicle"+key, "shoulder01"+key)
        add(side+"UpperArm", side+"Shoulder", "upperarm01"+key)
        add(side+"Forearm", side+"UpperArm", "lowerarm01"+key)
        add(side+"Hand", side+"Forearm", "wrist"+key, *[f"metacarpal{i}"+key for i in range(1,5)])
        add(side+"Thigh", "hips", "upperleg01"+key)
        add(side+"Shin", side+"Thigh", "lowerleg01"+key)
        add(side+"Foot", side+"Shin", "foot"+key)
        add(side+"Toes", side+"Foot", "toe2-1"+key, *[n for n in by_name if n.startswith("toe") and n.endswith(key)])
        for bone,src in [("UpperArm","upperarm02"),("Forearm","lowerarm02"),("Thigh","upperleg02"),("Shin","lowerleg02")]:
            add(side+bone+"Roll", side+bone, src+key)
    for side in SIDES:
        for j,finger in enumerate(FINGERS,1):
            parent=side+"Hand"
            for i in (1,2,3):
                name=side+finger+str(i)
                add(name,parent,f"finger{j}-{i}."+side[0].upper())
                parent=name
    check(len(rig)==61,"Unexpected bind palette")
    names=[r[0] for r in rig]
    return rig,[names.index(remap.get(b["name"],"head")) for b in meta["bones"]]


def weights(n, visible, data, aliases):
    for i in range(n):
        merged=defaultdict(float)
        for j in range(data["wOff"][i],data["wOff"][i+1]):
            merged[aliases[data["wBone"][j]]]+=data["wVal"][j]
        top=sorted(merged.items(),key=lambda b:(-b[1],b[0]))[:4]
        total=sum(v for j,v in top)
        # Optional measuring marks may have no binding. Keep a zero row
        # only when the author supplied no influences; reject that point
        # at the fitting API, never invent a root/hip attachment.
        if not top and i >= visible:
            yield bytes(12)
            continue
        check(total>0 and isfinite(total),f"Unweighted vertex {i}")
        # Cumulative rounding makes every row sum to exactly 65535.
        value=0
        for j,v in top+[(0,0)]*(4-len(top)):
            begin=round(value)
            value+=v*65535/total
            yield pack("<BH",j,round(value)-begin)


def sparse(keys, targets, count):
    rows=defaultdict(lambda:[0,0,0])
    for key in keys:
        for index,xyz in morph(targets,key,count):
            for i in range(3):
                rows[index][i]+=xyz[i]
    check(rows,"Empty channel: "+keys[0])
    def encode(n):
        while n>127:
            yield (n & 127) | 128
            n>>=7
        yield n
    prev=0
    for i,xyz in sorted(rows.items()):
        yield from encode(i-prev)
        prev=i
        for n in xyz:
            yield from encode(n*2 if n>=0 else -2*n-1)


def generate(path,dest):
    (meta,data), targets, catalog = source(path)
    n=meta["vertexCount"]
    xyz=data["positions"]
    points=list(zip(xyz[::3],xyz[1::3],xyz[2::3]))
    check(len(points)==n==19158 and all(isfinite(x) for x in xyz),"Unexpected vertex basis")
    quads=data["faceVerts"]
    visible=max(quads)+1
    check(visible==len(set(quads))==13380 and len(quads)==13378*4,"Unexpected body topology")
    triangles=[]
    for i in range(0,len(quads),4):
        a,b,c,d=quads[i:i+4]
        triangles.extend(((a,b,c),(a,c,d)))
    rig,aliases=joints(meta)
    marks={k: meta["joints"][k+"____head"] for k in ("eye.L","eye.R","oris01","jaw")}
    channels=dict(selection(catalog))
    data_set={
        "basis":b"".join(pack("<f",x) for x in xyz),
        "region":bytes(data["regions"][:visible]),
        "skin":b"".join(weights(n,visible,data,aliases)),
    }
    for i,tri in enumerate(reduce_levels(points,data["regions"],triangles)):
        data_set[f"level{i}"]=b"".join(pack("<3H",*f) for f in tri)
    for k,keys in channels.items():
        data_set[k]=bytes(sparse(keys,targets,n))
    dest.mkdir(parents=True,exist_ok=True)
    preamble="// Generated offline with tools/ara-geometry/convert.py. MakeHuman CC0; see provenance.json.\n"
    imports=[]
    stream=[]
    size=0
    def flush():
        module=f"data{len(imports):02}"
        name=module+".ts"
        (dest/name).write_text(preamble+"export default {\n"+"".join(stream)+"};\n",encoding="utf8",newline="\n")
        imports.append(module)
        stream.clear()
    for key,data in data_set.items():
        encoded=b64encode(data).decode("ascii")
        if len(encoded)+size>512000 and stream:
            flush()
            size=0
        stream.append(f'  "{key}": "{encoded}",\n')
        size+=len(encoded)
    flush()
    doc=preamble+"".join(f'import {name} from "./{name}";\n' for name in imports)
    doc+="export const buffers: Readonly<Record<string, string>> = { "+", ".join("..."+i for i in imports)+" };\n"
    doc+="export const joints: readonly (readonly [string,string|null,readonly number[]])[] = "+dumps(rig)+";\n"
    doc+="export const marks = "+dumps(marks)+";\n"
    doc+="export const controls = "+dumps(list(SHAPE))+" as const;\n"
    (dest/"index.ts").write_text(doc,encoding="utf8",newline="\n")
    manifest={"upstream":UPSTREAM,"source":"https://github.com/olatunde85/3d-gen/releases/download/cli-data/ara3d-data-"+RELEASE[:12]+".zip",
        "releaseSha256":RELEASE,"membersSha256":SOURCE,
        "license":"CC0-1.0","credits":"MakeHuman, Data Collection AB, Joel Palmius, Jonas Hauquier",
        "sourceVertices":n,"visibleVertices":visible,"quads":len(quads)//4,
        "triangles":[len(data_set[f"level{i}"])//6 for i in range(3)],
        "joints":len(rig),"channels":channels,
        "streamsSha256":{k:sha256(b).hexdigest() for k,b in data_set.items()}}
    (dest/"provenance.json").write_text(dumps(manifest,indent=2)+"\n",encoding="utf8",newline="\n")
    print(manifest["triangles"],len(channels),"native channels",sum(map(len,data_set.values())),"bytes",len(imports),"chunks")


if __name__=="__main__":
    parser=ArgumentParser(description=__doc__)
    parser.add_argument("archive",type=Path)
    parser.add_argument("dest",type=Path)
    args=parser.parse_args()
    generate(args.archive,args.dest)
