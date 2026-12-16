"""Import distinct, source-authored Ara tops. Never copy a complete outfit or texture."""
from hashlib import file_digest, sha256
from json import loads, dumps
from math import isfinite
from pathlib import Path
from sys import argv
from zipfile import ZipFile

import convert as c

# Each partition signature maps the island's first source quad to its
# expected size. This is *vertex* connectivity, not a height/UV cutoff.
# Only one lower island per outfit. A component may own disjoint ranges.
CUTS = {
    "female_sportsuit01": ("sport-crop", "eb9f15c553465057d1f2719feb114836bf07d9ca1540e3e691c8981b86d2fe16",
                           {0: 862, 822: 856}, 822),
    "male_casualsuit04": ("crew-tee", "e58f1a51bce30b66f147f180374d57e061798ac8950c12dba76da4204bb6877c",
                          {0: 764, 764: 856}, 764),
    "male_casualsuit02": ("long-sleeve", "b18b4dd21c7c1123722fe579237d1b4cca403e6db7d647ab813034f19d058348",
                          {0: 856, 856: 1204}, 0),
}


def split(faces, n, expected, lower):
    by_id = {min(g): g for g in c.groups(faces, n)}
    c.check({k: len(v) for k, v in by_id.items()} == expected, "Unexpected original islands")
    bottom = by_id.pop(lower)
    top = sorted(i for group in by_id.values() for i in group)
    c.check(sorted(top + bottom) == list(range(len(faces))), "Missing/duplicated source quads")
    c.check({v for j in top for v in faces[j]}.isdisjoint(
        v for j in bottom for v in faces[j]), "Unapproved cut through shared seam")
    return [top, bottom]


def pinned(z, name, digest):
    files = [obj for obj in z.infolist() if obj.filename == name]
    c.check(len(files) == 1 and 0 < files[0].file_size <= 5 * 1024 * 1024, "Unexpected member")
    raw = z.read(files[0])
    c.check(sha256(raw).hexdigest() == digest, "Unknown revision of " + name)
    return c.unpack(raw)


def run(archive, dst, cuts=CUTS):
    with archive.open("rb") as stream:
        c.check(archive.stat().st_size == 74279770 and file_digest(stream, "sha256").hexdigest() == c.ARCHIVE,
                "Not the pinned Ara archive")
    dst.mkdir(parents=True, exist_ok=False)
    with ZipFile(archive) as z:
        license_text = c.member(z, "LICENSE.txt")
        c.check(b"clothes and proxy meshes" in license_text and b"CC0 1.0 Universal" in license_text,
                "Missing CC0 proxy license")
        catalog = loads(c.member(z, "catalog.json"))["outfits"]
        base = c.unpack(c.member(z, "base.pack"))[1]
        quads = lambda ids: [ids[k:k + 4] for k in range(0, len(ids), 4)]
        skin = quads(base["faceVerts"])
        report = []
        for name, (key, digest, expected, lower) in cuts.items():
            path = "proxies/outfit_" + name + ".pack"
            c.check(any(e["id"] == name and e["file"] == path for e in catalog), "Unlisted outfit")
            h, a = pinned(z, path, digest)
            n, uvs, count = h["vertexCount"], len(a["uvs"]) // 2, len(a["faceSizes"])
            c.check(h["kind"] == "outfit" and h["id"] == name and 0 < n < 65536 and 0 < uvs < 65536,
                    "Unexpected fit identity")
            c.check(all(len(a[k]) == 3 * n for k in ("refs", "offsets", "weights"))
                    and all(0 <= i < c.SAMPLES for i in a["refs"])
                    and all(isfinite(v) for k in ("weights", "offsets", "uvs") for v in a[k])
                    and all(abs(sum(a["weights"][i:i + 3]) - 1) < 0.002 for i in range(0, 3 * n, 3)),
                    "Invalid authored fit")
            c.check(all(size == 4 for size in a["faceSizes"])
                    and len(a["faceVerts"]) == len(a["faceUVs"]) == 4 * count
                    and all(0 <= i < n for i in a["faceVerts"]) and all(0 <= i < uvs for i in a["faceUVs"]),
                    "Unexpected topology")
            faces, corners = quads(a["faceVerts"]), quads(a["faceUVs"])
            parts = split(faces, n, expected, lower)
            points = c.coords(a, h["scale"], base["positions"])
            upper_mask, lower_mask = c.masks("outfit", a["deleteVerts"], skin, faces, parts, points, base["positions"])
            c.check(upper_mask and set(upper_mask).isdisjoint(lower_mask), "Bad upper mask")
            data = c.compact(a, faces, corners, parts[0], upper_mask)
            row = {"id": key, "source": name, "part": len(parts[0]), "scale": h["scale"], "arr": data}
            code = ("// Generated from pinned Ara CC0 proxies; see provenance.json.\nexport default "
                    + dumps(row, separators=(",", ":")) + ";\n").encode()
            (dst / (key + ".ts")).write_bytes(code)
            report.append({"id": key, "source": path, "sha256": digest, "moduleSha256": sha256(code).hexdigest(),
                           "quads": len(parts[0]), "omittedBottom": len(parts[1]), "mask": len(upper_mask),
                           "authoredUV": True, "textureCopied": False})
            print(key, len(parts[0]), "source quads;", len(upper_mask), "masked points;", len(code), "B", flush=True)
        receipt = {"upstream": c.PIN, "archive": c.ARCHIVE, "license": "CC0-1.0",
                   "licenseSha256": c.MEMBERS["LICENSE.txt"], "entries": report}
        (dst / "provenance.json").write_text(dumps(receipt, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    c.check(len(argv) == 3, "Usage: python3 -B tops.py PINNED_ARA_ZIP NEW_OUTPUT_DIR")
    run(Path(argv[1]), Path(argv[2]))
