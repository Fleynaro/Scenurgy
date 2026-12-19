"""Original straight formal trousers. No upper, accessories, images or local edits."""
from hashlib import file_digest
from importlib.util import module_from_spec,spec_from_file_location
from json import dumps,loads
from pathlib import Path
from zipfile import ZipFile
from sys import argv

path=Path(__file__).resolve().with_name("lower-catalog.py")
spec=spec_from_file_location("ara_lower",path)
assert spec and spec.loader
lower=module_from_spec(spec)
spec.loader.exec_module(lower)

KEY="toigo_male_double-breasted_suit"
DIGEST="f82f19735e31c1cf5b33366f673e31b225d5429bbff03fa39150060b02dca891"
COMPONENTS={0:1672,**{1672+60*i:60 for i in range(10)},2272:1601,3873:436,4309:104,4413:474,4887:72,4959:72}
RECIPE={"id":"toigo-formal-trousers","shape":"Original full-length straight formal trousers",
        "sha256":DIGEST,"slot":"body:legs","components":COMPONENTS}

def openings(faces,ids):
    """Three signed open loops, not a guessed height crop. Return their sizes."""
    edges={}
    for idx in ids:
        q=faces[idx]
        for i,u in enumerate(q):
            k=tuple(sorted((u,q[(i+1)%4])))
            edges[k]=edges.get(k,0)+1
    border={}
    for (a,b),n in edges.items():
        if n==1:
            border.setdefault(a,[]).append(b)
            border.setdefault(b,[]).append(a)
    lower.check(all(len(row)==2 for row in border.values()),"Original openings must be loops")
    seen=set();sizes=[]
    for i in border:
        if i in seen:continue
        count=0
        stack=[i]
        while stack:
            j=stack.pop()
            if j in seen:continue
            count+=1
            seen.add(j);stack.extend(border[j])
        sizes.append(count)
    return sorted(sizes)

def run(archive,dst,reverse=False):
    with archive.open("rb") as stream:
        lower.check(archive.stat().st_size==74279770 and file_digest(stream,"sha256").hexdigest()==lower.ARCHIVE,
                    "Not the pinned upstream Archive")
    with ZipFile(archive) as z:
        license=lower.member(z,"LICENSE.txt",lower.MEMBERS["LICENSE.txt"])
        lower.check(b"CC0 1.0 Universal" in license and b"clothes and proxy meshes" in license,"Invalid CC0 receipt")
        catalog=loads(lower.member(z,"catalog.json",lower.MEMBERS["catalog.json"]))
        meta,base=lower.unpack(lower.member(z,"base.pack",lower.MEMBERS["base.pack"]))
        lower.check(meta["vertexCount"]==lower.SAMPLES and meta["faceCount"]==13378,"Unrecognized morph chart")
        source,h,a=lower.read_proxy(z,"outfit",KEY,RECIPE,catalog)
        faces,uv,components=lower.fits(h,a,RECIPE,reverse)
        own=components[0]
        other=sorted(i for k in sorted(components) if k!=0 for i in components[k])
        lower.check(own==list(range(1672)) and other==list(range(1672,5031)),"Unexpected signed trousers boundary")
        lower.check({u for i in own for u in faces[i]}.isdisjoint(u for i in other for u in faces[i]),
                    "Trousers share original top vertices")
        openings_pct=openings(faces,own)
        lower.check(openings_pct==[24,24,44],"Inexact original waistband or ankle edge")
        skeleton=lower.coords(a,h["scale"],base["positions"])
        body=[base["faceVerts"][i:i+4] for i in range(0,len(base["faceVerts"]),4)]
        exclusion,mask=lower.masks("outfit",a["deleteVerts"],body,faces,[other,own],skeleton,base["positions"])
        lower.check(mask and set(mask).isdisjoint(exclusion) and all(i<lower.VISIBLE for i in mask),"Invalid modular mask")
        # A mismatching source digest cannot become a lower recipe.
        try:
            lower.member(z,source,"0"*64)
        except ValueError as e:
            lower.check("Unconfirmed source" in str(e),"Wrong negative control")
        else:
            raise AssertionError("Wrong source hash was accepted")
        dst.mkdir(parents=True,exist_ok=False)
        entry=lower.emit(dst,KEY,RECIPE,source,h,a,faces,uv,own,mask,
                         {"waistCorners":44,"ankleCorners":[24,24],"upperOmittedQuads":3359},skeleton)
        receipt={"upstream":lower.PIN,"archive":lower.ARCHIVE,"license":"CC0-1.0",
            "licenseSha256":lower.MEMBERS["LICENSE.txt"],"entries":[entry]}
        (dst/"lower-bottoms-provenance.json").write_text(dumps(receipt,indent=2)+"\n")
        print("ORIGINAL FORMAL",dumps(entry,sort_keys=True),flush=True)

if __name__=="__main__":
    if len(argv) not in (3,4) or len(argv)==4 and argv[3]!="--reverse-component-order":
        raise SystemExit("Usage: python3 -B formal-trousers.py PINNED_ARA_ZIP NEW_OUTPUT_DIR [--reverse-component-order]")
    run(Path(argv[1]),Path(argv[2]),len(argv)==4)
