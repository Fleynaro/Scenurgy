"""Admit original modular Ara/MakeHuman lower-body pieces from the signed CC0 archive.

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

BOOTS = {
    "id": "shoes03",
    "sha256": "63f4bd49c3c5de6e6c9cb2d8ae5eb0e7f811f41d0e667ca5290c135bd30a093a",
    "components": {0: 126, 108: 40, 148: 40, 188: 40, 228: 40, 268: 746,
                   1032: 126, 1140: 40, 1180: 40, 1220: 40, 1260: 40, 1300: 746},
    "sockComponents": (0, 1032), "slot": "body:feet",
    "shape": "lug-sole lace-up boot stock, not the optional procedural tall shaft",
}

# These canonical decoded streams are identical despite different file/material
# metadata. Keep colour/pattern variation on one stock geometry instead.
DUPLICATES = {
    "shoes01": (MEMBERS["proxies/shoes_shoes01.pack"], "shoes01"),
    "shoes02": ("19d9cd5f66b65b0ec8b82369ec97dc51fa5588cbfa640828e8fd2b0648af97ed", "shoes02"),
    "shoes04": ("15584e102a39cb2d763c924a07b6b761d4788b6faa74f8192f37ccaf09af124c", "shoes01"),
    "shoes05": ("2aaf6b89347761c600b38b0d5a40fef5557ec4e16b5c6fc880a27a134fb24e2b", "shoes02"),
    "shoes06": ("bf615074481682e6dc91f1c7e3ece0ce8805e62a9c419618d40421f72c4fbdc7", "shoes02"),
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


def read_proxy(bundle, type, selector, recipe, catalog):
    """Only assets explicitly present in the pinned official catalog qualify."""
    path = f"proxies/{type}_{selector}.pack"
    check(any(e["id"] == selector and e["file"] == path for e in catalog[{"outfit": "outfits", "shoes": "shoes"}[type]]), path)
    meta, arrays = unpack(member(bundle, path, recipe["sha256"]))
    check(meta["kind"] == type and meta["id"] == selector, "Unexpected source ID " + path)
    return path, meta, arrays


def emit(out, selector, recipe, path, meta, arrays, faces, uv, choice, mask, roles, positions):
    """Write one compact stock across sizes. The material surface is native;
    source face IDs, UVs, binding offsets and original weights round-trip."""
    ids = sorted(choice)
    row = {"id":recipe["id"], "source":selector, "part":len(ids), "scale":meta["scale"],
           "arr":compact(arrays, faces, uv, ids, mask)}
    pathout = out / (recipe["id"] + ".ts")
    with pathout.open("x", encoding="utf-8", newline="\n") as file:
        ledger="boots" if selector == "shoes03" else "bottoms"
        file.write(f"// Generated from pinned Ara CC0 proxies; see lower-{ledger}-provenance.json.\n"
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
        for selector, recipe in (OUTFITS.items() if selection != "boots" else ()):
            path, h, a = read_proxy(bundle, "outfit", selector, recipe, catalog)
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

        if selection == "boots":
            verified = {}
            for name, (digest, canonical) in DUPLICATES.items():
                _, m, a = read_proxy(bundle, "shoes", name, {"sha256":digest}, catalog)
                verified[name] = (a, m["scale"])
                check(verified[name] == verified[canonical], "Expected exact shoe material alias")
            recipe = BOOTS
            path, h, a = read_proxy(bundle, "shoes", "shoes03", recipe, catalog)
            faces, uv, islands = fits(h, a, recipe, reorder)
            check(not any(a == material[0] and h["scale"] == material[1] for material in verified.values()),
                  "A duplicate shoe must be a palette preset, not a new mesh")
            mask, = masks("shoes", a["deleteVerts"], body_faces, faces, [list(range(len(faces)))], None, positions)
            sock = [islands[x] for x in recipe["sockComponents"]]
            # The same disconnected source island may have split UV panels
            # appearing in multiple index runs. Derive its exact runs instead
            # of taking a bounding span that would steal some leather faces.
            original_ranges = []
            for fid in sorted(i for island in sock for i in island):
                if not original_ranges or original_ranges[-1][1] != fid:
                    original_ranges.append([fid, fid+1])
                else:
                    original_ranges[-1][1] = fid+1
            check(sum(hi - lo for lo, hi in original_ranges) == 252, "Wrong original sock face count")
            (out/"lower-roles.ts").write_text(
                "// Generated original shoe component roles; see lower-boots-provenance.json.\n"
                "export const shoeSockRanges = "+dumps(original_ranges,separators=(",",":"))+" as const;\n",
                encoding="utf-8")
            entries.append(emit(out, "shoes03", recipe, path, h, a, faces, uv, range(len(faces)), mask,
                                {"sockFacesHalfOpen":original_ranges}, coords(a, h["scale"], positions)))

    (out/f"lower-{selection}-provenance.json").write_text(dumps({
        "upstream":PIN,"archiveSha256":ARCHIVE,"license":"CC0-1.0","licenseSha256":MEMBERS["LICENSE.txt"],
        "exactGeometryAliases":{k:v[1] for k,v in DUPLICATES.items() if k!=v[1]} if selection=="boots" else {},"entries":entries,
    }, indent=2)+"\n", encoding="utf-8")
    print([(e["id"], e["quads"], e["mask"]) for e in entries])


if __name__ == "__main__":
    args = ArgumentParser(description=__doc__)
    args.add_argument("archive", type=Path)
    args.add_argument("out", type=Path)
    args.add_argument("--reverse-component-order", action="store_true")
    args.add_argument("--selection", required=True, choices=("bottoms","boots"))
    options = args.parse_args()
    run(options.archive, options.out, options.reverse_component_order, options.selection)
