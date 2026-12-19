"""Read the allowlisted Ara CC0 pair and compare its authored shell to both shipped pairs."""
from argparse import ArgumentParser
from hashlib import file_digest, sha256
from json import dumps, loads
from pathlib import Path
from zipfile import ZipFile
from importlib import import_module

from convert import ARCHIVE, MEMBERS, PIN, SAMPLES, VISIBLE, check, compact, coords, masks, member, unpack
catalog_tools = import_module("lower-catalog")

CANDIDATE = {
    "id":"shoes02", "sha256":"19d9cd5f66b65b0ec8b82369ec97dc51fa5588cbfa640828e8fd2b0648af97ed",
    "components":{0:640,1:640,1280:126,1406:126},
}
COMPARATORS = {
    "shoes01":MEMBERS["proxies/shoes_shoes01.pack"],
    "shoes03":catalog_tools.BOOTS["sha256"],
}
ALIASES = {s:catalog_tools.DUPLICATES[s][0] for s in ["shoes05","shoes06"]}

def shell(faces, points, groups):
    # Select the independently authored positive-X outer shell, not its paired
    # stock sock, and never fold any decorative source island into this profile.
    clusters=[]
    for rows in groups.values():
        selected = set(i for f in rows for i in faces[f])
        if sum(points[i][0] for i in selected)>0:
            clusters.append((rows,selected))
    rows,indices = max(clusters,key=lambda group:len(group[0]))
    return [faces[i] for i in rows],[points[i] for i in sorted(indices)]

def profile(faces, points, selected):
    def slice_at(y):
        hit=[]
        for f in faces:
            for j in range(4):
                a,b=points[f[j]],points[f[(j+1)%4]]
                if (a[1]-y)*(b[1]-y)>0 or a[1]==b[1]:continue
                t=(y-a[1])/(b[1]-a[1])
                hit.append(tuple(u+t*(v-u) for u,v in zip(a,b)))
        if not hit:return None
        return {
            "widthXmm":round(100*(max(p[0] for p in hit)-min(p[0] for p in hit)),2),
            "minZmm":round(100*min(p[2] for p in hit),2),
            "maxZmm":round(100*max(p[2] for p in hit),2),
        }
    return {
        "shellBoundsDecimetres":[[round(f(p[k] for p in selected),6) for f in (min,max)] for k in range(3)],
        "sections":{str(y):slice_at(y) for y in [-8.2,-8.05,-7.9,-7.6,-7.3,-7.15]},
    }

def inspection(bundle, catalog, base, faces_base, reverse):
    candidate,cm,ca=catalog_tools.read_proxy(bundle,"shoes","shoes02",CANDIDATE,catalog)
    faces,uv,islands=catalog_tools.fits(cm,ca,CANDIDATE,reverse)
    point=coords(ca,cm["scale"],base)
    surface,selected=shell(faces,point,islands)
    envelope=profile(surface,point,selected)
    others={}
    for name,digest in COMPARATORS.items():
        _,meta,arr=catalog_tools.read_proxy(bundle,"shoes",name,{"sha256":digest},catalog)
        check((ca,cm["scale"]) != (arr,meta["scale"]), "Existing shoe geometry duplicate")
        sf=[arr["faceVerts"][i:i+4] for i in range(0,len(arr["faceVerts"]),4)]
        known=catalog_tools.by_component(sf,meta["vertexCount"])
        pts=coords(arr,meta["scale"],base)
        surface,selected=shell(sf,pts,known)
        others[name]=profile(surface,pts,selected)
    for name,digest in ALIASES.items():
        _,meta,arr=catalog_tools.read_proxy(bundle,"shoes",name,{"sha256":digest},catalog)
        check((ca,cm["scale"]) == (arr,meta["scale"]), "Palette alias unexpectedly changes stock geometry")
    narrower=envelope["shellBoundsDecimetres"][1][1]
    check(others["shoes01"]["shellBoundsDecimetres"][1][1]-narrower >=.09,"No useful lower-profile shell")
    check(envelope["sections"]["-8.2"]["widthXmm"]-others["shoes01"]["sections"]["-8.2"]["widthXmm"] >70,
          "No useful flat broad sole")
    check(all(envelope["sections"]["-7.9"]["widthXmm"]-p["sections"]["-7.9"]["widthXmm"]>10 for p in others.values()),
          "No useful shell cross-section difference")
    low=sorted([i for island in (1280,1406) for i in islands[island]])
    runs=[]
    for f in low:
        if runs and runs[-1][1]==f:runs[-1][1]+=1
        else:runs.append([f,f+1])
    sock_vertices={i for f in low for i in faces[f]}
    outer=set(range(len(faces)))-set(low)
    shell_vertices={i for f in outer for i in faces[f]}
    check((len(faces),len(low),len(outer),len(sock_vertices),len(shell_vertices))==(1532,252,1280,288,1306),
          "Unknown detached shell/sock geometry")
    check(not sock_vertices&shell_vertices, "Not independently authored socks")
    original=catalog_tools.member(bundle,"proxies/shoes_shoes01.pack",COMPARATORS["shoes01"])
    old_m,old_a=unpack(original)
    old_f=[old_a["faceVerts"][i:i+4] for i in range(0,len(old_a["faceVerts"]),4)]
    old_p=coords(old_a,old_m["scale"],base)
    old_island=catalog_tools.by_component(old_f,old_m["vertexCount"])
    # Detached original sock stock is close to the earlier pair, not
    # byte-identical; do not borrow any of its fit assertions or geometry.
    old_sock={old_p[i] for k in (1408,1534) for f in old_island[k] for i in old_f[f]}
    proper={point[i] for i in sock_vertices}
    check(len(old_sock)==len(proper)==288,"Unexpected neutral sock chart")
    gap=max(max(min(sum((a-b)**2 for a,b in zip(p,q)) for q in receiver) for p in start)
            for start,receiver in ((old_sock,proper),(proper,old_sock)))**0.5*100
    check(7.5 < gap < 7.8,"Unconfirmed nearest sock clearance against shoes01")
    mask,=masks("shoes",ca["deleteVerts"],faces_base,faces,[list(range(len(faces)))],None,base)
    check(mask==sorted(i for i in ca["deleteVerts"] if i<VISIBLE),"Unexpected source mask edits")
    geometry={"id":"shoes02","source":"shoes02","part":len(faces),"scale":cm["scale"],
              "arr":compact(ca,faces,uv,range(len(faces)),mask)}
    ts=("// Generated from pinned original Ara CC0 shoes02. See shoes02-provenance.json.\nexport default "
        + dumps(geometry,separators=(",",":"))+";\n").encode()
    role=("// Generated source face roles; original detached cloth, not guessed from leather height.\n"
          +"export const shoe02SockRanges = "+dumps(runs,separators=(",",":"))+" as const;\n").encode()
    receipt={
        "upstream":PIN,"archiveSha256":ARCHIVE,"license":"CC0-1.0","licenseSha256":MEMBERS["LICENSE.txt"],
        "source":candidate,"sourceSha256":CANDIDATE["sha256"],"geometrySha256":sha256(ts).hexdigest(),
        "roleSha256":sha256(role).hexdigest(),"exactMaterialAliases":{"shoes05":"shoes02","shoes06":"shoes02"},
        "authoredTopology":{"quads":len(faces),"vertices":len(point),"shellTris":len(outer)*2,
                            "sockTris":len(low)*2,"originalSockFaceRuns":runs,"visibleOriginalMaskIDs":len(mask),
                            "originalMaskIDs":len(ca["deleteVerts"]),"sockNeutralVsPublishedShoes01MaxNearestMm":round(gap,4)},
        "profiles":{"shoes02":envelope,**others},
        "authoredUV":True,"importedTexture":False,
    }
    return ts,role,(dumps(receipt,indent=2)+"\n").encode(),receipt

def run(archive, root):
    with archive.open("rb") as f:
        check(archive.stat().st_size==74_279_770 and file_digest(f,"sha256").hexdigest()==ARCHIVE,"Wrong archive")
    with ZipFile(archive) as z:
        license=member(z,"LICENSE.txt")
        check(b"clothes and proxy meshes" in license and b"CC0 1.0 Universal" in license,"Wrong CC0 grant")
        catalog=loads(member(z,"catalog.json"))
        meta,chart=unpack(member(z,"base.pack"))
        check(meta["vertexCount"]==SAMPLES and meta["faceCount"]==13378,"Unrecognized source body")
        base=chart["positions"]
        base_faces=[chart["faceVerts"][i:i+4] for i in range(0,len(chart["faceVerts"]),4)]
        a=inspection(z,catalog,base,base_faces,False)
        b=inspection(z,catalog,base,base_faces,True)
        check(a==b,"Source reverse enumeration changed the final stock, roles, or provenance")
    root.mkdir(parents=True,exist_ok=False)
    names=("shoes02.ts","roles.ts","shoes02-provenance.json")
    for name,data in zip(names,a[:3]):
        with (root/name).open("xb") as h:h.write(data)
    (root/"source.sha256").write_text("".join(sha256((root/name).read_bytes()).hexdigest()+"  "+name+"\n" for name in names))
    print(dumps({"asset":a[3]["authoredTopology"],"source":a[3]["sourceSha256"],
      "geometry":a[3]["geometrySha256"],"profiles":a[3]["profiles"]}))

if __name__=="__main__":
    parser=ArgumentParser(description=__doc__)
    parser.add_argument("archive",type=Path)
    parser.add_argument("output",type=Path)
    args=parser.parse_args()
    run(args.archive,args.output)
