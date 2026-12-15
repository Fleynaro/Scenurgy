"""Compile the pinned Lambda GLB to an offline-owned indexed triangle library."""
import argparse
from base64 import b64encode
from collections import defaultdict
import hashlib
import json
import math
from pathlib import Path
import struct

from scene import LICENSE, PIN, SOURCE, Source, apply, require


def islands(positions, faces):
    """Discover connected details, closing UV and smoothing seams for ownership ONLY.

    Face order and original split normals are preserved in the emitted buffers.
    The weld key is never used as a vertex index. Number islands by first face
    in the pinned input, not set iteration or machine floating-point ordering.
    """
    keys = [tuple(round(x, 5) for x in v) for v in positions]
    roots = {}

    def root(k):
        while k != roots.get(k, k):
            roots[k] = roots.get(roots[k], roots[k])
            k = roots[k]
        return k

    for face in faces:
        connect = [root(keys[i]) for i in face]
        for k in connect:
            roots[k] = min(connect)
    groups = {}
    return [groups.setdefault(root(keys[face[0]]), len(groups)) for face in faces]


def region(m, shell, joint, tri):
    """Assign the pinned shell and a physical finish. No imported image or baked light.

    IDs follow engineering coordinates, NOT the artist's screen-relative .L/.R.
    The two recessed aft strips are part of hull island zero, while the observer
    seats and the full pilot cushion/back are disconnected upholstery islands.
    """
    x, y, z = (sum(c)/3 for c in zip(*tri))
    side = "port" if x < 0 else "starboard"
    if m == 0:
        if not shell:
            if all(abs(v[2] + 7.448) < .001 and abs(v[1]) < .21 for v in tri):
                return f"{side}.drive{int(y > 0)}", "drive", "drive", 2
            if z > 6.4 and min(v[2] for v in tri) > 3.:
                return "bow", "prow", "ivory", 2
            return "body", "hull", "ivory", 2
        if shell in (1, 12):
            return side+".hub", "hub", "grey", 2
        if shell in (2, 3, 13, 14):
            return side+(".outer" if abs(x) > 5.17 else ".inner"), "rim", "dark", 2
        if shell in (6, 17):
            return side+".pod", "pod", "grey", 2
        return f"hull.detail{shell}", "panel", ("metal", "primer", "grey")[shell%3], 1
    hand = "starboard" if joint in (3, 4, 5, 6, 7, 15) else "port"
    if m == 1:
        if shell in (0, 4):
            return hand+".wing", "wing", "ivory", 2
        if shell in (1, 2, 3, 5, 6, 7):
            return hand+".bearing"+str(shell%4), "hinge", "grey", 2
        return f"{hand}.rib{shell}", "rib", "metal", 1
    if m == 2:
        if shell == 1:
            return "dorsal", "fin", "ivory", 2
        return f"fin.rib{shell}", "rib", "grey", 2 if shell == 0 else 1
    if m == 3:
        return f"{hand}.fairing{shell}", "pod", "dark" if shell in (1, 2, 5, 6) else "grey", 2
    if m in (4, 5, 12):
        return hand + {4: ".door.front", 5: ".door.back", 12: ".bay"}[m], "hatch", "grey", 2
    if m == 6:
        return hand+(".foot" if shell < 2 else ".strut"), ("foot" if shell < 2 else "strut"), "metal", 2
    if m == 7:
        return "windshield", "pane", "glass", 2
    if m == 8:
        return f"aft.cover{shell}", "pod", "grey" if shell in (0, 1) else "dark", 1
    if m == 9:
        return ("ramp" if joint == 13 else "apron"), "ramp", "primer", 2
    if m == 10:
        if shell in (2, 3, 4, 5):
            return {2:"observer.right", 3:"copilot", 4:"observer.left", 5:"pilot"}[shell], "seat", "seat", 1
        if shell == 0:
            if y < .25 and z > 7.5 and x < 0:
                return "port.catwalk", "floor", "primer", 2
            return "salon", "wall", "sand", 2
        if shell == 1:
            return "instrument", "console", "dark", 1
        return f"cabin.rib{shell}", "rib", "primer", 0
    require(m == 11, "Unclassified source mesh")
    return f"prow.duct{shell}", "pipe", "metal", 1


def compile_partitions(scene):
    """Bind every indexed corner once, retaining authored split normals and winding."""
    flight, parked = scene.endpoint(0), scene.endpoint(-1)
    partitions = defaultdict(list)
    source = {}
    survey = {}
    for m, mesh in enumerate(scene.doc["meshes"]):
        p, = mesh["primitives"]
        a = p["attributes"]
        require(p.get("mode", 4) == 4, "Non-triangle primitive")
        xyz = scene.read(a["POSITION"])
        normals = scene.read(a["NORMAL"])
        weights = scene.read(a["WEIGHTS_0"])
        bones = scene.read(a["JOINTS_0"])
        indices = scene.read(p["indices"])
        require(len(indices)%3 == 0, "Partial face")
        faces = [tuple(j[0] for j in indices[i:i+3]) for i in range(0, len(indices), 3)]
        for i, (v, n, weight, bone) in enumerate(zip(xyz, normals, weights, bones, strict=True)):
            require(weight == (1., 0., 0., 0.) and abs(math.hypot(*n)-1.) < .001,
                    "Expected one rigid owner and unit normals")
            frame = flight[bone[0]]
            source[m, i] = (*apply(frame, v), *apply(frame, n, 0.))
            survey[m, i] = apply(parked[bone[0]], v)
        for shell, face in zip(islands(xyz, faces), faces, strict=True):
            joint, = {bones[i][0] for i in face}
            owner = region(m, shell, joint, [xyz[i] for i in face])
            partitions[owner, joint].extend((m, i) for i in face)
    require(len(source) == 27816 and sum(map(len, partitions.values())) == 3*24484,
            "Changed reference topology")
    return partitions, source, survey


def split_normals(points, faces):
    """Split only contradictory smooth normals; do not flip triangles.

    Two skinny prow faces and two tiny console faces already have opposite
    half-edges to their neighbours. Reversing the index order would break
    that pairing. Give just these three corners their own face normal and
    preserve every coordinate, face, wound edge and neighbouring normal.
    """
    splits = 0
    for first in range(0, len(faces), 3):
        a, b, c = (points[k] for k in faces[first:first+3])
        x, y, z = (b[i]-a[i] for i in range(3))
        p, q, r = (c[i]-a[i] for i in range(3))
        normal = (y*r-z*q, z*p-x*r, x*q-y*p)
        size = math.hypot(*normal)
        require(size > 0, "Degenerate reference triangle")
        alignment = sum(t*(a[i]+b[i]+c[i]) for i, t in enumerate(normal, start=3))
        if alignment > 0:
            continue
        splits += 1
        for i, v in enumerate((a, b, c)):
            faces[first+i] = len(points)
            points.append((*v[:3], *(t/size for t in normal)))
    return splits


def convert(scene):
    """Produce a packed private module and a separate human-readable verification report."""
    parts, vertices, parked = compile_partitions(scene)
    binary = bytearray()
    rows = []
    probes = {}
    normal_splits = {}
    counts = [0, 0, 0]
    for (info, joint), indices in parts.items():
        name, role, coat, last = info
        lut = {key: i for i, key in enumerate(dict.fromkeys(indices))}
        require(name not in probes and len(lut) < 65536, "Ambiguous part or index overflow")
        for i in range(last+1):
            counts[i] += len(indices)//3
        points = [vertices[key] for key in lut]
        faces = [lut[k] for k in indices]
        splits = split_normals(points, faces)
        if splits:
            normal_splits[name] = splits
        require(len(points) < 65536, "Too many split corners")
        rows.append([name, role, coat, last, joint, len(points), len(indices)])
        for v in points:
            binary.extend(struct.pack("<6f", *v))
        binary.extend(struct.pack(f"<{len(indices)}H", *faces))
        # A vertex farthest from the origin is more sensitive to rotation errors.
        key = max(lut, key=lambda k: math.hypot(*vertices[k][:3]))
        probes[name] = [lut[key], *[round(v, 6) for v in parked[key]]]
    require(all(f"{s}.drive{i}" in probes for i in (0, 1) for s in ("port", "starboard")),
            "Missing a recessed engine surface")
    require(normal_splits == {"bow": 2, "instrument": 2}, "Check split-corner regression")
    report = dict(source=PIN, triangles=counts, parts=len(rows), bytes=len(binary), splitFaces=normal_splits,
                  geometry=hashlib.sha256(binary).hexdigest(), parkedSamples=probes)
    text = (f'// Quiznos323, Imperial Shuttle (Lambda-class T-4a) - Star Wars, {LICENSE}\n'
            f'// {SOURCE}\n// https://creativecommons.org/licenses/by-nc-sa/4.0/\n'
            '// Modified: authoring frame, rigid bind, regrouping, no maps or animation clip.\n'
            'import type { Partition } from "./contract";\n'
            'export const directory: readonly Partition[] = [\n' +
            ''.join('  ' + json.dumps(row) + ',\n' for row in rows) +
            '];\nexport const packed =\n  "' + b64encode(binary).decode("ascii") + '";\n')
    return text, report


def main():
    """Write only to newly named local files outside any public overlay."""
    cli = argparse.ArgumentParser()
    cli.add_argument("glb", type=Path)
    cli.add_argument("out", type=Path)
    args = cli.parse_args()
    text, report = convert(Source(args.glb))
    args.out.mkdir(parents=True, exist_ok=True)
    with (args.out/"stock.ts").open("x", encoding="utf-8", newline="\n") as out:
        out.write(text)
    sizes = report.pop("parkedSamples")
    with (args.out/"stock-check.json").open("x", encoding="utf-8", newline="\n") as out:
        out.write(json.dumps(sizes, sort_keys=True))
    print(json.dumps(report))


if __name__ == "__main__":
    main()
