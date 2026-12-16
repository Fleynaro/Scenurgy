"""Admit modular Ara/MakeHuman lower-body pieces from the signed CC0 archive.

The common converter owns canonical positions, masks, proxies and atlas
compaction. This file adds only pinned source component recipes and
identity tests. No authoring application, texture, animation or mesh
regeneration is required.
"""
from argparse import ArgumentParser
from hashlib import file_digest, sha256
from json import dumps, loads
from math import isfinite
from pathlib import Path
from zipfile import ZipFile

from convert import ARCHIVE, MEMBERS, PIN, SAMPLES, VISIBLE, check, compact, coords, groups, masks, unpack

# In the verified base chart, +Y is up and these lower pieces end above
# the original soles. Both rows of an outfit are inspected, but only
# its lower piece is exported into the catalog.
OUTFITS = {
    "female_casualsuit02": {
        "id": "casual02-shorts",
        "sha256": "10c5d17bc165b51a65ac9d46e09a1a9afb0cef4fa06be377bceb03e79e11b707",
        "components": {0: 1262, 391: 220, 1482: 1262},
        "top": (1482,), "bottom": (0, 391),
        "slot": "body:legs", "shape": "button-front shorts",
    },
}


def member(bundle, file, digest):
    """Read one allowlisted exact archive member into memory; no path extraction."""
    entries = [row for row in bundle.infolist() if row.filename == file]
    check(len(entries) == 1 and 0 < entries[0].file_size < 8 * 1024**2, "Bad pinned member " + file)
    raw = bundle.read(entries[0])
    check(sha256(raw).hexdigest() == digest, "Unconfirmed source " + file)
    return raw


def by_component(faces, n):
    """Use the earliest face ID of each original connectivity island as its label."""
    return {min(island): sorted(island) for island in groups(faces, n)}


def fits(meta, arrays, recipe, reorder=False):
    """Validate the authored topology before selecting components. Reverse the
    scratch traversal as a determinism test; original face IDs stay fixed."""
    n = meta["vertexCount"]
    sizes = arrays["faceSizes"]
    check(0 < n < 65536 and len(sizes) < 65536 and set(sizes) == {4}, "Unexpected proxy primitives")
    check(all(len(arrays[k]) == 3*n for k in ("refs", "offsets", "weights")), "Unexpected guide count")
    check(all(0 <= i < SAMPLES for i in arrays["refs"]), "Source sample outside its chart")
    check(all(isfinite(v) for k in ("weights", "offsets", "uvs") for v in arrays[k]), "Nonfinite source row")
    weights = arrays["weights"]
    check(all(abs(sum(weights[i:i+3])-1) < 0.002 for i in range(0, len(weights), 3)), "Invalid source weights")
    count = len(sizes)*4
    check(len(arrays["faceVerts"]) == len(arrays["faceUVs"]) == count, "Unexpected corner count")
    check(all(0 <= i < n for i in arrays["faceVerts"]) and
          all(0 <= i < len(arrays["uvs"])//2 for i in arrays["faceUVs"]), "Proxy index outside its stream")
    faces = [arrays["faceVerts"][i:i+4] for i in range(0, count, 4)]
    uv = [arrays["faceUVs"][i:i+4] for i in range(0, count, 4)]
    if reorder:
        rev = by_component(list(reversed(faces)), n)
        restored = [sorted(len(faces)-1-id for id in last) for last in rev.values()]
        islands = {min(ids): ids for ids in restored}
    else:
        islands = by_component(faces, n)
    check({key: len(actual) for key, actual in islands.items()} == recipe["components"], "Unknown authored islands")
    return faces, uv, islands


def read_proxy(bundle, selector, recipe, catalog):
    """Only assets explicitly present in the pinned official catalog qualify."""
    path = f"proxies/outfit_{selector}.pack"
    check(any(e["id"] == selector and e["file"] == path for e in catalog["outfits"]), path)
    meta, arrays = unpack(member(bundle, path, recipe["sha256"]))
    check(meta["kind"] == "outfit" and meta["id"] == selector, "Unexpected source ID " + path)
    return path, meta, arrays


def emit(out, selector, recipe, path, meta, arrays, faces, uv, choice, mask, roles, positions):
    """Write one compact stock across sizes. The material surface is native;
    source face IDs, UVs, binding offsets and original weights round-trip."""
    ids = sorted(choice)
    row = {"id":recipe["id"], "source":selector, "part":len(ids), "scale":meta["scale"],
           "arr":compact(arrays, faces, uv, ids, mask)}
    pathout = out / (recipe["id"] + ".ts")
    with pathout.open("x", encoding="utf-8", newline="\n") as file:
        file.write("// Generated from pinned Ara CC0 proxies; see lower-bottoms-provenance.json.\n"
                   "export default " + dumps(row, separators=(",", ":")) + ";\n")
    indices = {vertex for f in ids for vertex in faces[f]}
    span = [[round(func(positions[i][axis] for i in indices), 5) for func in [min, max]] for axis in range(3)]
    return {"id":recipe["id"], "selector":selector, "source":path, "sourceSha256":recipe["sha256"],
            "moduleSha256":sha256(pathout.read_bytes()).hexdigest(), "sourceQuads":len(faces),
            "quads":len(ids), "vertices":len(indices), "mask":len(mask), "roles":roles, "boundsDecimetres":span,
            "slot":recipe["slot"], "shape":recipe["shape"], "authoredUV":True, "textureCopied":False}


def run(src, out, reorder, selection):
    """Convert trusted local archive to a fresh directory; no code execution from the archive."""
    with src.open("rb") as file:
        check(src.stat().st_size == 74_279_770 and file_digest(file, "sha256").hexdigest() == ARCHIVE,
              "Not the pinned Ara archive")
    out.mkdir(parents=True, exist_ok=False)
    with ZipFile(src) as bundle:
        license = member(bundle, "LICENSE.txt", MEMBERS["LICENSE.txt"])
        check(b"clothes and proxy meshes" in license and b"CC0 1.0 Universal" in license, "Missing source grant")
        catalog = loads(member(bundle, "catalog.json", MEMBERS["catalog.json"]))
        meta, geometry = unpack(member(bundle, "base.pack", MEMBERS["base.pack"]))
        positions = geometry["positions"]
        check(meta["vertexCount"] == SAMPLES and meta["faceCount"] == 13378, "Unexpected base chart")
        body_faces = [geometry["faceVerts"][i:i+4] for i in range(0, len(geometry["faceVerts"]), 4)]
        entries = []
        for selector, recipe in OUTFITS.items():
            path, h, a = read_proxy(bundle, selector, recipe, catalog)
            faces, uv, islands = fits(h, a, recipe, reorder)
            top, bottom = ([n for key in recipe[k] for n in islands[key]] for k in ("top", "bottom"))
            check(sorted(top + bottom) == list(range(len(faces))), "Lost or duplicated source face")
            fitted = coords(a, h["scale"], positions)
            top_mask, bottom_mask = masks("outfit", a["deleteVerts"], body_faces, faces,
                                           [top, bottom], fitted, positions)
            check(not (set(top_mask) & set(bottom_mask)) and all(0 <= i < VISIBLE for i in bottom_mask)
                  and 0 < len(bottom_mask) < len(a["deleteVerts"]), "Missing modular coverage")
            entries.append(emit(out, selector, recipe, path, h, a, faces, uv, bottom, bottom_mask,
                                {"bottom":list(recipe["bottom"]), "excludedTop":list(recipe["top"])}, fitted))

    (out/f"lower-{selection}-provenance.json").write_text(dumps({
        "upstream":PIN,"archiveSha256":ARCHIVE,"license":"CC0-1.0","licenseSha256":MEMBERS["LICENSE.txt"],
        "exactGeometryAliases":{},"entries":entries,
    }, indent=2)+"\n", encoding="utf-8")
    print([(e["id"], e["quads"], e["mask"]) for e in entries])


if __name__ == "__main__":
    args = ArgumentParser(description=__doc__)
    args.add_argument("archive", type=Path)
    args.add_argument("out", type=Path)
    args.add_argument("--reverse-component-order", action="store_true")
    args.add_argument("--selection", required=True, choices=("bottoms",))
    options = args.parse_args()
    run(options.archive, options.out, options.reverse_component_order, options.selection)
