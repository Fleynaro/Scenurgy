"""Rebuild AAT neutral mesh layers from one exact owner-supplied GLB.

Usage: python3 tools/aat-survey/extract.py INPUT.glb OUTPUT.ts
Only the POSITION / NORMAL / index accessor ranges are decoded. The hash
covers the original container; no bitmap, UV, source material or animation
accessor is decoded. See the credit notice alongside the generated output.
"""

from collections import defaultdict
from base64 import b64encode
import gzip
from hashlib import sha256
import json
from math import cos, hypot, pi, sin
from pathlib import Path
from struct import iter_unpack, pack, unpack
from sys import argv

SOURCE = "8b8e4ed376521745f8aec164ab369d308f0c7cc0b134b86f20bf0ec6912624da"


def islands(vertices, indices):
    """Join seam duplicates within the 0.1 mm survey grid for labels only.

    Preserve the original split indices and normals. Rounding is exclusively
    for deciding connectivity, not a coordinate or smoothing operation.
    """
    keys = [tuple(round(a, 4) for a in point) for point in vertices]
    ids = {xyz: i for i, xyz in enumerate(keys)}
    links = list(range(len(keys)))

    def find(i):
        i = ids[keys[i]]
        while links[i] != i:
            i = links[i]
        return i

    triangles = list(zip(*[iter(indices)] * 3, strict=True))
    for tri in triangles:
        a, b, c = map(find, tri)
        links[b] = links[c] = a
    result = defaultdict(list)
    for tri in triangles:
        result[find(tri[0])].append(tri)
    return result.values()


def source(path):
    """Read the four static surfaces in their shared Y-up bind frame.

    The six embedded image ranges never enter the polygon pipeline. The
    original scene scales for thumbnail framing and its motion tracks are
    not part of the metre drawing. The leading accessor is a byte offset
    into the GLB BIN payload, after both chunk headers.
    """
    with path.open("rb") as f:
        digest = sha256()
        for block in iter(lambda: f.read(65536), b""):
            digest.update(block)
        if digest.hexdigest() != SOURCE:
            raise ValueError("Unexpected AAT reference")
        f.seek(12)
        size, kind = unpack("<I4s", f.read(8))
        if kind != b"JSON":
            raise ValueError("No glTF header")
        data = json.loads(f.read(size))
        offsets = 28 + size

        def stream(index, fmt):
            accessor = data["accessors"][index]
            view = data["bufferViews"][accessor["bufferView"]]
            f.seek(offsets + view.get("byteOffset", 0) + accessor.get("byteOffset", 0))
            count = accessor["count"]
            width = 4 if fmt == "<I" else 12
            if view.get("byteStride", width) != width:
                raise ValueError("Unexpected stride")
            return list(iter_unpack(fmt, f.read(width * count)))

        for mesh, body in enumerate(data["meshes"]):
            raw, = body["primitives"]
            xyz = stream(raw["attributes"]["POSITION"], "<fff")
            normals = stream(raw["attributes"]["NORMAL"], "<fff")
            indices = [i for i, in stream(raw["indices"], "<I")]
            for island, faces in enumerate(islands(xyz, indices)):
                yield mesh, island, [[(*xyz[i], *normals[i]) for i in t] for t in faces]


def split(poly, distance):
    """Split a convex polygon on a signed half-space. Interpolate the normal
    at new vertices, then renormalize for storage. Interior is d <= 0.
    """
    inside, outside = [], []
    a = poly[-1]
    u = distance(a)
    for b in poly:
        v = distance(b)
        if u * v < 0:
            fraction = u / (u - v)
            cut = tuple(x + fraction * (y - x) for x, y in zip(a, b))
            inside.append(cut)
            outside.append(cut)
        if v <= 0:
            inside.append(b)
        if v >= 0:
            outside.append(b)
        u, a = v, b
    return inside, outside


def area(a, b, c):
    """Twice the physical area. Reject zero-area author seams and clipping
    slivers below the resolution admitted by the geometry checker.
    """
    u, v, w = (b[i] - a[i] for i in range(3))
    x, y, z = (c[i] - a[i] for i in range(3))
    return hypot(v * z - w * y, w * x - u * z, u * y - v * x)


def pack_stock(groups, destination):
    """Index actual cut edges, independent normals and semantic owners.

    Split the three retention tiers before encoding so a distant build
    never allocates the near-only surfaces. Normal quantization is signed
    16-bit, positions remain exact little-endian float32 metres.
    """
    payloads = [bytearray() for _ in range(3)]
    rows = []
    for (owner, role, paint, tier), triangles in sorted(groups.items()):
        buffer = payloads[tier]
        lookup = {}
        indices = []
        for tri in triangles:
            for vertex in tri:
                x, y, z, *normal = vertex
                length = hypot(*normal)
                point = pack("<fffhhh", x, y, z, *(round(n * 32767 / length) for n in normal))
                indices.append(lookup.setdefault(point, len(lookup)))
        if not indices:
            continue
        rows.append([owner, role, paint, tier, len(lookup), len(indices), len(buffer)])
        buffer.extend(b"".join(lookup))
        buffer.extend(pack("<" + "H" * len(indices), *indices))
    with destination.open("w", encoding="utf8", newline="\n") as target:
        print("// -Star Wars- AAT by ARKON-83, adapted. CC BY 4.0; see LICENSE.mesh.md.", file=target)
        print("// Geometry only. Generated by tools/aat-survey/extract.py.", file=target)
        print('import type { Region } from "./shell";', file=target)
        print("export const directory: readonly Region[] = [", file=target)
        for row in rows:
            print("  " + json.dumps(row) + ",", file=target)
        print("];", file=target)
        print("export const sizes = " + json.dumps(list(map(len, payloads))) + ";", file=target)
        print("export const layers = [", file=target)
        for payload in payloads:
            encoded = b64encode(gzip.compress(bytes(payload), 9, mtime=0)).decode("ascii")
            print('  "' + encoded + '",', file=target)
        print("];", file=target)
    print("triangles", [sum(row[5] // 3 for row in rows if row[3] >= k) for k in range(3)])
    print("regions", len(rows), "SHA256", sha256(destination.read_bytes()).hexdigest())


def subtract(poly, planes):
    """Remove an interior convex prism without changing unrelated facets.

    First reject disjoint triangles (including triangles outside a single
    plane). Then output only the pieces excluded by the current half-space;
    the still-unclassified remainder travels to the next clipping plane.
    """
    if any(all(test(p) >= 0 for p in poly) for test in planes):
        yield poly
        return
    for test in planes:
        poly, keep = split(poly, test)
        if len(keep) >= 3:
            yield keep
        if not poly:
            break


# The original observation cover has a 514.8 mm inner lid and a 589 mm
# radial flange on Z=-5.15. Leave ca. 20 mm overlap for the stationary rim.
ROOF = [lambda p: 3.50 - p[1]] + [
    lambda p, u=cos(i * pi / 12), v=sin(i * pi / 12): p[0] * u + (p[2] + 5.15) * v - 0.49
    for i in range(24)
]
# A second, rectangular opening links the interior levels across the three
# closed stock layers. It remains fully inside the overlapping neck outline.
DECK = [
    lambda p: 2.73 - p[1], lambda p: p[1] - 3.21,
    lambda p: p[0] - 0.29, lambda p: -p[0] - 0.29,
    lambda p: p[2] + 4.37, lambda p: -p[2] - 4.96,
]


def label(m, j, tri):
    """Stable editorial inventory for this exact neutral drawing only.
    Each island has an independent semantic path and last visible LOD.
    Preserve long silhouette edges even when their cross section is tiny.
    """
    if m == 0:
        return "roof.mast" + str(j), "mast", "strut", 2
    if m == 2:
        return [
            ("body.cabin", "hull", "shell", 2),
            ("body.apron", "panel", "trim", 2),
            ("body.keel", "base", "detail", 2),
            ("body.runner", "base", "joint", 2),
        ][j]
    if m == 3:
        if j == 10:
            # The dome and rim are welded. The movable cap starts just
            # above the horizontal land at 3.9683 m; the ring stays fixed.
            if max(p[1] for p in tri) > 3.969:
                return "roof.lid", "hatch", "shell", 2
            return "roof.rim", "rim", "detail", 2
        if j == 0:
            y = sum(p[1] for p in tri) / 3
            if y < 0.411:
                return "skirt.belly", "base", "joint", 2
            if y < 0.67:
                return "skirt.lip", "skirt", "trim", 2
            return "skirt.mantle", "skirt", "shell", 2
        if j == 1:
            return "roof.shell", "crown", "shell", 2
        if j in (2, 3, 4, 11, 12, 13):
            return "skirt.inlay" + str(j), "trim", "joint", 1
        return "roof.detail" + str(j), "trim", (
            "detail" if j in (6, 7) else "strut" if j == 9 else "trim"
        ), (1 if j in (8, 15) else 2)
    if j == 0:
        return "body.bridge", "spine", "detail", 2
    if j == 5:
        return "roof.belt", "collar", "joint", 2
    if j == 10:
        return "body.brow", "case", "shell", 2
    # Paired appendages are separate semantic owners, never a shared
    # left/right pick. LOD omissions remove complete islands, not random faces.
    k = j - 17 if j >= 28 else j - 18 if j >= 24 else j - 2 if j in (3, 4) else j
    side = "left" if j in (3, 4) or j >= 24 else "right"
    role = "pod" if k in (1, 2, 6, 22) else "trim"
    paint = "joint" if k in (7, 8, 9, 12, 13, 14, 15, 16, 17) else "trim"
    if k in (1, 6, 11, 21, 23):
        paint = "strut"
    if k in (2, 22):
        paint = "detail"
    tier = 0 if k in (8, 9, 13, 14, 15, 16, 17) else 1 if k in (11, 12, 18, 19, 20, 21, 23) else 2
    return side + ".moulding" + str(k), role, paint, tier


def main():
    """Use all four bind geometries; never bake the render scene's preview
    scale or posed transform into the native neutral model.
    """
    groups = defaultdict(list)
    total = unchanged = 0
    for mesh, index, tris in source(Path(argv[1])):
        for tri in tris:
            total += 1
            key = label(mesh, index, tri)
            clips = []
            if mesh == 3 and (index == 1 or key[0] == "roof.rim"):
                clips.append(ROOF)
            if (mesh, index) in ((3, 1), (1, 5), (2, 0)):
                clips.append(DECK)
            chunks = [tri]
            for planes in clips:
                chunks = [piece for poly in chunks for piece in subtract(poly, planes)]
            for poly in chunks:
                for j in range(2, len(poly)):
                    corners = (poly[0], poly[j - 1], poly[j])
                    if area(*corners) > 1e-8:
                        groups[key].append(corners)
                        unchanged += poly is tri
    if total != 14762 or unchanged < total * 0.97:
        raise ValueError((total, unchanged))
    print("original", total, "unchanged", unchanged)
    pack_stock(groups, Path(argv[2]))


if __name__ == "__main__":
    main()
