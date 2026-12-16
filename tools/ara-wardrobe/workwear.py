"""Partition the original Ara workwear topology into the bib and its sleeve insert."""
from pathlib import Path
from sys import argv
from hashlib import file_digest, sha256
from json import dumps, loads
from zipfile import ZipFile
from math import isfinite
from tops import pinned
import convert as c


NAME = "male_worksuit01"
SOURCE = "proxies/outfit_" + NAME + ".pack"
DIGEST = "939423d31dc743aa9f82552dbed978f7c337653d6dfd458a84569d338bf210af"
# The source does not include a freestanding full T-shirt. Keep the
# 88-edge, bib-shaped opening on its actual sleeve panel just as authored.
ISLANDS = {0: 1048, 1048: 1, 1049: 2312, 3361: 44, 3405: 44, 3449: 44}


def run(archive, dst):
    with archive.open("rb") as handle:
        c.check(archive.stat().st_size == 74279770 and file_digest(handle, "sha256").hexdigest() == c.ARCHIVE,
                "Expected the pinned Ara archive")
    with ZipFile(archive) as z:
        license_text = c.member(z, "LICENSE.txt")
        c.check(b"clothes and proxy meshes" in license_text and b"CC0 1.0 Universal" in license_text, "No CC0 grant")
        items = loads(c.member(z, "catalog.json"))["outfits"]
        c.check(sum(i["id"] == NAME and i["file"] == SOURCE for i in items) == 1, "Missing workwear entry")
        base = c.unpack(c.member(z, "base.pack"))[1]
        h, a = pinned(z, SOURCE, DIGEST)
    n = h["vertexCount"]
    c.check(h["kind"] == "outfit" and h["id"] == NAME and n == 3763, "Invalid workwear stock")
    c.check(all(len(a[k]) == 3*n for k in ("refs", "weights", "offsets"))
            and all(isfinite(v) for k in ("weights", "offsets", "uvs") for v in a[k])
            and all(abs(sum(a["weights"][i:i+3])-1) < .002 for i in range(0, n*3, 3))
            and all(0 <= v < c.SAMPLES for v in a["refs"]), "Invalid proxy anchors")
    c.check(len(a["faceSizes"]) == 3493 and all(v == 4 for v in a["faceSizes"])
            and len(a["faceVerts"]) == len(a["faceUVs"]) == 4*3493
            and all(0 <= v < n for v in a["faceVerts"])
            and all(0 <= v < len(a["uvs"])//2 for v in a["faceUVs"]), "Invalid source faces")
    def quads(ids):
        return [ids[k:k+4] for k in range(0, len(ids), 4)]
    faces, uv = quads(a["faceVerts"]), quads(a["faceUVs"])
    by_first = {min(ids): ids for ids in c.groups(faces, n)}
    c.check({k:len(v) for k,v in by_first.items()} == ISLANDS, "Unknown workwear islands")
    for start, count in ISLANDS.items():
        c.check(by_first[start] == list(range(start, start+count)), "Island is no longer contiguous")
    v = [{i for f in by_first[start] for i in faces[f]} for start in ISLANDS]
    c.check(sum(map(len, v)) == len(set.union(*v)) == n, "Missing or shared workwear vertices")
    # Only one physical mask belongs to the entire original article. The
    # partial top is a sewn insert and never an independent article.
    mask, = c.masks("outfit", a["deleteVerts"], quads(base["faceVerts"]), faces,
                    [list(range(3493))], [], base["positions"])
    c.check(len(mask) > 0, "Missing workwear body mask")
    entries, modules = [], {}
    for cut, ids, hidden in [("work-bib", list(range(1048, 3493)), mask),
                             ("work-insert", by_first[0], [])]:
        data = c.compact(a, faces, uv, ids, hidden)
        record = {"id": cut, "source": NAME, "part": len(ids), "scale": h["scale"], "arr": data}
        code = ("// Indexed CC0 garment data only; see provenance.json.\nexport default "
                + dumps(record, separators=(",", ":")) + ";\n").encode()
        modules[cut] = code
        entries.append({"id":cut, "sha256":DIGEST, "source":SOURCE, "moduleSha256":sha256(code).hexdigest(),
                        "quads":len(ids), "mask":len(hidden), "authoredUV":True, "textureCopied":False})
    dst.mkdir(parents=True, exist_ok=False)
    receipt = {"upstream": c.PIN, "archive": c.ARCHIVE, "license": "CC0-1.0",
               "licenseSha256": c.MEMBERS["LICENSE.txt"], "entries": entries}
    for cut, code in modules.items():
        (dst/(cut+".ts")).write_bytes(code)
    (dst/"provenance.json").write_text(dumps(receipt,indent=2)+"\n", encoding="utf-8")
    print("Indexed CC0 workwear", len(mask), "mask points", sum(map(len,modules.values())), "bytes")


if __name__ == "__main__":
    if len(argv) != 3:
        raise SystemExit("Usage: python3 -B workwear.py PINNED_ARA_ZIP NEW_OUTPUT_DIR")
    run(Path(argv[1]), Path(argv[2]))
