"""Compile the fixed Mint Brown Horse GLB, never executed by the game.

Usage: python import-body.py brown-horse.glb   (see README for source and versions)
No vendor armature, scene state, JPEG or executable code is shipped. Preserve
only the indexed surface and a neutral pigment mask derived from the albedo.
"""
import base64
import hashlib
import io
import json
from pathlib import Path
import struct
import sys
import textwrap

import numpy as np
from PIL import Image

SHA = "4e583bef94d0a9c7b3135c60adb87abd22f8c68356f0592c4252c26111c092c5"


def source(path):
    raw = Path(path).read_bytes()
    if hashlib.sha256(raw).hexdigest() != SHA:
        raise ValueError("Wrong Mint GLB: this binding is calibrated to the pinned geometry")
    length = struct.unpack_from("<I", raw, 12)[0]
    doc = json.loads(raw[20:20 + length])
    payload = memoryview(raw)[28 + length:]

    def view(index):
        data = doc["bufferViews"][index]
        start = data.get("byteOffset", 0)
        return payload[start:start + data["byteLength"]]

    def read(index):
        accessor = doc["accessors"][index]
        width = {"SCALAR": 1, "VEC2": 2, "VEC3": 3}[accessor["type"]]
        return np.frombuffer(
            view(accessor["bufferView"]), count=accessor["count"] * width,
            dtype={5125: "<u4", 5126: "<f4", 5123: "<u2"}[accessor["componentType"]],
            offset=accessor.get("byteOffset", 0),
        ).reshape(-1, width)

    primitive = doc["meshes"][0]["primitives"][0]
    xyz = read(primitive["attributes"]["POSITION"])
    uv = read(primitive["attributes"]["TEXCOORD_0"])
    # Coincident UV corners MUST have identical animation weights. Weld once
    # by exact position, not by a tolerance that might attach the tail to a leg.
    xyz, inverse = np.unique(xyz, axis=0, return_inverse=True)
    inverse = inverse.ravel()
    faces = inverse[read(primitive["indices"]).reshape(-1, 3)]
    assert xyz.shape == (9506, 3) and faces.shape == (19016, 3)
    xyz[:, 1] -= xyz[:, 1].min()
    xyz *= 1.25  # 1.5 m withers in the canonical pose; +Z is forward.
    image = np.asarray(Image.open(io.BytesIO(view(doc["images"][0]["bufferView"]))))
    h, w = image.shape[:2]
    color = image[(uv[:, 1] * (h - 1)).astype(int), (uv[:, 0] * (w - 1)).astype(int)]
    # Retain the coat/points transition, not light levels or the artist's
    # painted eye. The builder recolours it and supplies physical eyelids.
    chroma = color[:, 0].astype(float) - color[:, 2]
    mask = np.bincount(inverse, chroma) / np.bincount(inverse)
    # The switch overlaps both hocks in profile. Find the connected locks
    # below the dock in the original topology, then carry that membership
    # through simplification. Bounding rectangles alone catch hind-leg skin.
    neighbors = [set() for _ in xyz]
    for a, b in edges(faces):
        neighbors[a].add(b)
        neighbors[b].add(a)
    tail = np.zeros(len(xyz), dtype=bool)
    todo = [np.argmin(xyz[:, 2])]
    while todo:
        i = todo.pop()
        if xyz[i, 1] < 1.17 and not tail[i]:
            tail[i] = True
            todo.extend(neighbors[i])
    tail |= (xyz[:, 1] >= 1.17) & (xyz[:, 2] < -.99) & (np.abs(xyz[:, 0]) < .12)
    assert 700 < int(tail.sum()) < 1100
    return xyz.astype(float), faces, np.clip((mask - 14) / 102, 0, 1), tail


def edges(faces):
    links = np.sort(np.column_stack((faces.ravel(), np.roll(faces, 1, axis=1).ravel())), axis=1)
    keys, counts = np.unique(links, axis=0, return_counts=True)
    assert np.all(counts == 2), "Open or non-manifold edge"
    return keys


def simplify(xyz, faces, count):
    """Collapse disjoint one-rings on the original surface. Retaining original
    vertices preserves the pigment mask and all four support planes."""
    while len(faces) > count:
        links = edges(faces)
        neighbors = [set() for _ in xyz]
        for a, b in links:
            neighbors[a].add(b)
            neighbors[b].add(a)
        aa, bb, cc = xyz[faces].transpose(1, 0, 2)
        normals = np.cross(bb - aa, cc - aa)
        normals /= np.linalg.norm(normals, axis=1)[:, None]
        direction = np.zeros_like(xyz)
        for col in faces.T:
            np.add.at(direction, col, normals)
        direction /= np.maximum(np.linalg.norm(direction, axis=1)[:, None], 1e-10)
        a, b = links.T
        distance = np.linalg.norm(xyz[a] - xyz[b], axis=1)
        # Keep the profile, ears and muzzle; collapse flat broad areas first.
        crease = np.linalg.norm(direction[a] - direction[b], axis=1)
        score = distance * (1 + 3 * crease) * (1 + .45 * (xyz[a, 2] > .85))
        remap = np.arange(len(xyz))
        locked = set()
        remaining = (len(faces) - count) // 2
        for i in np.argsort(score, kind="stable"):
            a, b = links[i]
            if a in locked or b in locked or len(neighbors[a] & neighbors[b]) != 2:
                continue
            if (i % 2 == 0 and xyz[b, 1] > .015) or xyz[a, 1] <= .015:
                a, b = b, a
            remap[a] = b
            locked.update(neighbors[a] | neighbors[b])
            remaining -= 1
            if remaining == 0:
                break
        mapped = remap[faces]
        valid = (mapped != np.roll(mapped, 1, axis=1)).all(axis=1)
        assert not valid.all()
        faces = mapped[valid]
    edges(faces)
    return faces


def lips(xyz, faces, mask):
    """Cut an arc through actual muzzle triangles. On each cut edge the
    endpoints coincide in bind pose, but the lower rim can hinge down.
    Keep the two corners and rear throat welded, including at Far."""
    xyz = list(xyz)
    mask = list(mask)
    # Mouth corners to the median lower lip; this plane stays below both
    # infolded nares. A steeper line would enter the nasal recess and let
    # upper teeth pass through the muzzle in three-quarter views.
    depth = [v[1] - 1.635 - .185 * (v[2] - 1.01) for v in xyz]
    jaw = [d < 0 and v[2] > 1.06 for d, v in zip(depth, xyz)]
    paired, result, seam = {}, [], []

    def split(a, b):
        key = tuple(sorted((a, b)))
        if key not in paired:
            t = depth[a] / (depth[a] - depth[b])
            p = xyz[a] + t * (xyz[b] - xyz[a])
            upper = len(xyz)
            for lower in ([False, True] if p[2] > 1.06 else [False]):
                xyz.append(p)
                mask.append(0)
                jaw.append(lower)
            paired[key] = (upper, len(xyz) - 1)
        return paired[key]

    for tri in faces:
        if min(xyz[i][2] for i in tri) < .92 or len({depth[i] > 0 for i in tri}) == 1:
            result.append(tri)
            continue
        plus, minus = [], []
        for a, b in zip(tri, (tri[1], tri[2], tri[0])):
            (plus if depth[a] > 0 else minus).append(a)
            if (depth[a] > 0) != (depth[b] > 0):
                pair = split(a, b)
                if depth[a] > 0:
                    start = pair
                else:
                    end = pair
                plus.append(pair[0])
                minus.append(pair[1])
        # Winding on top goes from start to end; palate must reverse it.
        if start[0] != start[1] or end[0] != end[1]:
            seam.append((*start, *end))
        for polygon in (plus, minus):
            result.extend((polygon[0], b, c) for b, c in zip(polygon[1:], polygon[2:]))
    return np.asarray(xyz), np.asarray(result), mask, jaw, seam


def write(name, xyz, faces, mask, tail):
    used, remapped = np.unique(faces, return_inverse=True)
    p, f, c, jaw, seam = lips(xyz[used], remapped.reshape(-1, 3), mask[used])
    data = bytearray(struct.pack("<HHH", len(p), len(f), len(seam)))
    # XYZ precision 40 micrometres; only Y is unsigned. Check for collapsed
    # faces after rounding, not just in the floating-point importer.
    fixed = np.rint(p * 25000).astype(int)
    a, b, cpos = fixed[f].transpose(1, 0, 2)
    assert np.cross(b - a, cpos - a).any(axis=1).all()
    for i, (point, pigment, hinged) in enumerate(zip(fixed, c, jaw)):
        flags = int(hinged) | (2 if i < len(used) and tail[used[i]] else 0)
        data += struct.pack("<hHhBB", *point, round(255 * pigment), flags)
    data += f.astype("<u2").tobytes()
    data += np.array(seam, dtype="<u2").tobytes()
    chunks = textwrap.wrap(base64.b64encode(data).decode(), width=112)
    path = Path(__file__).with_name("compiled") / (name + ".ts")
    path.parent.mkdir(exist_ok=True)
    path.write_text("// Mint Brown Horse (CC0). Generated by import-body.py; see README.md.\n"
                    "export default `\n" + "\n".join(chunks) + "\n`;\n", encoding="ascii")
    print(name, len(p), len(f), len(seam), len(data), hashlib.sha256(data).hexdigest())


if __name__ == "__main__":
    positions, triangles, pigment, tail = source(sys.argv[1])
    for detail, target in (("near", 19016), ("mid", 7800), ("far", 2600)):
        write(detail, positions, simplify(positions, triangles, target), pigment, tail)
