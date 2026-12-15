"""Emit a transparent, inspectable geometry-only record of the submitted model.

Python >=3.10, no third-party modules. Only position, triangle connectivity,
geometry normals, skin ownership and joint origins leave this script. No UVs, colour maps,
lighting, source textures, scene graph or unused rig actions are copied.
"""
import base64
import collections
import gzip
import hashlib
import json
import math
import pathlib
import struct
import sys

if not __debug__:
    raise RuntimeError("Run without -O so the invariants remain active.")
digest = "6bf2011dee05e48f08f9443026dada8636dae422aef029e2c71ec55bb8129517"
with pathlib.Path(sys.argv[1]).open("rb") as source:
    assert hashlib.sha256(source.read()).hexdigest() == digest
    source.seek(12)
    length, kind = struct.unpack("<II", source.read(8))
    document = json.loads(source.read(length))
    source.seek(8, 1)
    # Ignore the four image views at the end of the binary chunk.
    raw = source.read(document["bufferViews"][6]["byteOffset"])


def array(index):
    """Only named accessor types used by this mesh and its bind hierarchy."""
    spec = document["accessors"][index]
    assert spec["bufferView"] < 6
    block = document["bufferViews"][spec["bufferView"]]
    start = spec.get("byteOffset", 0) + block.get("byteOffset", 0)
    cols = dict(SCALAR=1, VEC3=3, VEC4=4, MAT4=16)[spec["type"]]
    fmt = "<" + str(cols) + {5121: 'B', 5123: 'H', 5125: 'I', 5126: 'f'}[spec["componentType"]]
    stride = block.get("byteStride", struct.calcsize(fmt))
    return [struct.unpack_from(fmt, raw, start + i * stride) for i in range(spec["count"])]


nodes = document["nodes"]
skin, = document["skins"]
palette = skin["joints"]
inverse = array(skin["inverseBindMatrices"])
parents = {c: i for i, n in enumerate(nodes) for c in n.get("children", [])}
limbs = ["left.aft", "left.fore", "right.aft", "right.fore"]
suffixes = ["socket", "turn", "barLower", "pinLower", "barUpper", "pinUpper",
            "hip", "knee", "ankle", "foot", "brace", "sleeve"]
names = ["root", "carrier"] + [f"{side}.{part}" for side in limbs for part in suffixes]
names += ["orb", "keel", "skirt", "crown", "crest"]
assert len(names) == len(palette) == 55 and not document.get("animations")
bind = []
for b, node in enumerate(palette):
    # Skin matrices in the source are translation-only. Discard the display
    # transform above the skin, not a joint. A half-turn around Y in the SDK
    # will make the model face +Z without mirroring the winding.
    inv = inverse[b]
    assert all(abs(inv[i] - (1 if i % 5 == 0 else 0)) < 1e-5 for i in range(12))
    parent = palette.index(parents[node]) if b else -1
    assert parent < b
    bind.append([names[b], parent, [-v for v in inv[12:15]], node])


def delta(a, b):
    return tuple(x - y for x, y in zip(a, b))


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def normal(t):
    a, b, c = (points[i] for i in t)
    x, y, z = delta(b, a)
    u, v, w = delta(c, a)
    return (y*w - z*v, z*u - x*w, x*v - y*u)


def bounds(vertices):
    return tuple((min(v), max(v)) for v in zip(*(points[k] for k in vertices)))


def pretty(vertices):
    return " ".join(f"{a*1000:.3f}..{b*1000:.3f}" for a, b in bounds(vertices))


points, weights, owners, origins, tris, normals = [], [], [], [], [], []
for m, mesh in enumerate(document["meshes"]):
    primitive, = mesh["primitives"]
    attrs = primitive["attributes"]
    xyz, indices, values = (array(attrs[k]) for k in ("POSITION", "JOINTS_0", "WEIGHTS_0"))
    start = len(points)
    normals.extend(array(attrs["NORMAL"]))
    for p, joints, coeff in zip(xyz, indices, values, strict=True):
        assert abs(sum(coeff)-1) < 1e-5 and min(coeff) >= 0 and max(joints) < 55
        assert max(coeff) == coeff[0]
        points.append(p)
        weights.append((joints, coeff))
        owners.append(joints[0])
        origins.append(m)
    idx = [start + i for i, in array(primitive["indices"])]
    assert len(idx) % 3 == 0
    tris.extend(zip(idx[::3], idx[1::3], idx[2::3]))
assert len(tris) == 11754
floor = min(p[1] for p in points)
mast = max(p[1] for p in points)

# Reconnect hard corners for measuring each physical stock island ONLY.
# Raw Near indices stay separate through extraction and skinning.
roots = list(range(len(points)))


def find(i):
    while i != roots[i]:
        roots[i] = roots[roots[i]]
        i = roots[i]
    return i


def union(i, j):
    a, b = find(i), find(j)
    roots[max(a, b)] = min(a, b)


seen = {}
for i, p in enumerate(points):
    union(i, seen.setdefault((origins[i], p), i))
for a, b, c in tris:
    union(a, b)
    union(a, c)
islands = collections.defaultdict(list)
for i in range(len(points)):
    islands[find(i)].append(i)

if len(sys.argv) == 2:
    print("islands", len(islands), "vertices", len(points), "triangles", len(tris),
          "zero triangles", sum(not any(normal(t)) for t in tris))
    print("skin", sorted(set(k for ji, wt in weights for k, v in zip(ji, wt) if v > 0)))
    for m in range(14):
        print(m, "bounds", pretty(i for i, j in enumerate(origins) if j == m))
        if m not in (0, 4, 5, 9, 10):
            continue
        for i, p in islands.items():
            if origins[i] != m:
                continue
            print(i, len(p), sorted(set(owners[j] for j in p)), pretty(p))
        if m == 10:
            print("heights", sorted({round(points[i][1]*1000, 1) for i, j in enumerate(origins) if j == m}))
    raise SystemExit()

# IDs here identify islands in the checksum-pinned neutral graph, not chunks
# of the uploaded raster. Distinct occurrences remain independently pickable.
def classify(index, slots):
    mesh = origins[index]
    b = collections.Counter(owners[k] for k in slots).most_common(1)[0][0]
    limits = bounds(slots)
    size = max(hi-lo for lo, hi in limits)
    x, y, z = (abs((lo + hi) * .5) for lo, hi in limits)
    # Most caps below 0.12 m at nominal scale can vanish at Mid. Keep each
    # pin or rod's entire closed island. Never cull arbitrary screen faces.
    last = 0 if size < .0055 else (1 if size < .0145 else 2)
    if mesh == 9:
        if index == 9264:
            return "orb.shell", 50, "enamel", 2
        if index in (10317, 10342, 10362):
            return "orb.indicator", 50, "lens", 2
        if index in (10387, 10407, 10422, 10442):
            return ("orb.aerial" if size > .02 else "orb.aerialSeat"), 50, "hinge", 2
        if index in (10707, 10779):
            return "crown.conduit", 53, "recess", 1
        if index == 10604:
            return "crest.dish", 54, "steel", 2
        if index == 10994:
            return "crest.spire", 54, "hinge", 2
        return "crown.yoke", b, "hinge", last
    if mesh == 4:
        if index == 5431:
            return "keel.flange", 51, "recess", 2
        if index == 6468:
            return "skirt.dish", 52, "steel", 2
        if index == 6800:
            return "skirt.spire", 52, "hinge", 2
        return ("keel.tie" if b == 51 else "skirt.rim"), b, ("steel" if size < .006 else "hinge"), last
    if mesh in range(5, 9):
        side = limbs[mesh - 5]
        if len(slots) > 150:
            return side + ".sole", b, "steel", 2
        if y > .010:
            return side + ".bushing", b, "recess", 2
        return side + ".tab", b, "hinge", last
    if mesh >= 10:
        side = limbs[mesh - 10]
        if size > .17:
            return side + ".shaft", b, "tube", 2
        if size > .07:
            return side + ".damper", b, "tube", 2
        return side + ".clamp", b, "hinge", 2
    # The four double links share the same pattern though some of their
    # disconnected bolts and sleeves have a different number of vertices.
    side = limbs[mesh]
    owner = (b - 2) % 12
    if owner == 0:
        return side + ".socketPlate", b, ("hinge" if y < .144 else "steel"), last
    if owner == 1:
        return side + ".pivot", b, ("hinge" if len(slots) > 40 else "steel"), last
    if owner in (2, 4):
        if size > .026:
            return side + (".rocker" if owner == 2 else ".rail"), b, "hinge", 2
        return side + ".rivet", b, ("steel" if size > .007 else "recess"), last
    raise ValueError((mesh, b, size))


def unit(v):
    size = math.sqrt(dot(v, v))
    return tuple(c / size for c in v)


def chart(p, paint):
    x, y, z = p
    # Azimuth seam of the new shell chart faces the rear of the model.
    # Its wrapping triangles are split at vertex output, never at skin level.
    if paint == "enamel":
        return (.5 + math.atan2(x, -z) / math.tau, .5 - (y - .14251) / .118)
    if paint == "tube":
        # Project distance along the surveyed diagonal, not straight world
        # height. This keeps collars perpendicular to a sloping leg.
        dy = .196
        dx, dz = abs(x)-.195, abs(z)-.120
        t = ((y-.013)*dy - dx*.039 - dz*.037) / (dy*dy+.039**2+.037**2)
        return ((abs(x)-abs(z)) / .033, .97 - .6*t)
    return ((x*.79 + z*.613) / .042, (z*.31 - y*.88 - x*.24) / .042)


# Protect every foot's measured support extremum and each outer projection.
# Hardware culled with a tab or collar cannot contribute to world dimensions.
protected = set()
for i in range(5, 9):
    protected.add(min((k for k, m in enumerate(origins) if i == m), key=lambda k: points[k][1]))
bbox = bounds(range(len(points)))
for i, (lo, hi) in enumerate(bbox):
    protected.update(k for k, p in enumerate(points) if p[i] in (lo, hi))
counter = collections.Counter()
directory, groups = [], collections.defaultdict(list)
for tri in tris:
    groups[find(tri[0])].append(tri)
assert len(groups) == len(islands)
encoded = [bytearray() for _ in range(3)]
for key, group in sorted(groups.items()):
    slots = islands[key]
    part, bone, paint, last = classify(key, slots)
    if any(k in protected for k in slots):
        last = 2
    counter[part] += 1
    if counter[part] > 1:
        part += "." + str(counter[part])
    coords, ids, faces = [], {}, []
    for t in group:
        uv = [chart(points[i], paint) for i in t]
        cross = (paint == "enamel" and max(u for u, v in uv)-min(u for u, v in uv) > .5)
        facet = unit(normal(t))
        # Source hard corners can meet the opposite face after anisotropic
        # scaling. For those rare corners, use this triangle's geometric
        # normal, without touching the index winding or the original pose.
        for i, (u, v) in zip(t, uv):
            if cross and u < .5:
                u += 1
            n = unit(normals[i])
            if dot(n, facet) < .32:
                n = facet
            token = (i, n, u, v)
            if token not in ids:
                ids[token] = len(coords)
                xyz = points[i]
                ji, wt = weights[i]
                coords.append(struct.pack("<3f3f4B4f2f", *xyz, *n, *ji, *wt, u, v))
            faces.append(ids[token])
    assert len(coords) <= 65535
    encoded[last].extend(b''.join(coords))
    encoded[last].extend(struct.pack("<%dH" % len(faces), *faces))
    directory.append([part, bone, paint, last, len(coords), len(faces)])
assert sum(r[5] for r in directory) == 11754 * 3
assert len({r[0] for r in directory}) == len(directory)


def emit(name, ts_type, value):
    print("export const " + name + ts_type + " = " + json.dumps(value, separators=(",", ":")) + ";", file=out)


dest = pathlib.Path(sys.argv[2])
for i, key in enumerate(("pins", "links", "structure")):
    with (dest / (key + ".ts")).open("w", encoding="utf8", newline="\n") as out:
        print("// Generated by tools/og-9-remake/extract.py. See LICENSE.mesh.md.", file=out)
        emit("size", "", len(encoded[i]))
        emit("data", ": string", base64.b64encode(gzip.compress(bytes(encoded[i]), mtime=0)).decode())
    print("LOD", i, "triangles", sum(row[5] // 3 for row in directory if row[3]>=i),
          "visible", sum(row[3]>=i for row in directory), "bytes (additive)", len(encoded[i]))
with (dest / "stock.ts").open("w", encoding="utf8", newline="\n") as out:
    print("// Generated by tools/og-9-remake/extract.py. See LICENSE.mesh.md.", file=out)
    print('import type { MotionVec as V } from "@scenurgy/asset-sdk";', file=out)
    print('import type { Paint } from "./paint";', file=out)
    print('export type Piece=readonly [id:string, owner:number, paint:Paint, last:0|1|2, vertices:number, indices:number];', file=out)
    emit("bind", ": readonly (readonly [string,number,V,number])[]", bind)
    emit("floor", "", floor)
    emit("mast", "", mast)
    emit("extents", ": readonly [V,V]", list(zip(*bbox)))
    emit("pieces", ": readonly Piece[]", directory)
