"""Rebuild the adult reference cages, offline in Blender. See human/base/README.md."""

from base64 import b64encode
from collections import Counter
from hashlib import sha256
from pathlib import Path
from struct import pack
import sys

import bpy
from mathutils import Vector

BLEND = "3c121505651140ceb4d69fd1d8923f7788ffadd81672f5be14845a5f2c75c137"
SEXES = ("male", "female")
SCALES = (64000, 36000, 150000)


def read_body(body):
    # Use the unsubdivided sculpt cage, *not* the masked viewport, animation or
    # multires displacement. Rotation (x,y,z) -> (x,z,-y) preserves winding.
    mesh = body.data
    world = [body.matrix_world @ v.co for v in mesh.vertices]
    x, _, z = zip(*world)
    middle, floor = (min(x) + max(x)) / 2, min(z)
    ratio = 1.76 / (max(z) - floor)
    points = [Vector((ratio * (p.x - middle), ratio * (p.z - floor), -ratio * p.y)) for p in world]
    faces = {}
    uv = mesh.uv_layers["UVMap"].uv
    for poly in mesh.polygons:
        corners = list(poly.vertices)
        texture = [tuple(uv[j].vector) for j in poly.loop_indices]
        # Cyclic corner rotation only. Sorting the vertex set would also match
        # reversed/crossed polygons, silently corrupting UVs or normals.
        i = corners.index(min(corners))
        key = tuple(corners[i:] + corners[:i])
        if key in faces:
            raise ValueError("Duplicate source polygon")
        faces[key] = texture[i:] + texture[:i]
    if len(points) != 10582 or Counter(map(len, faces)) != {3: 20, 4: 10570}:
        raise ValueError("Not the v1.4.1 realistic cage")
    return points, faces


def quality(vertices, tri):
    a, b, c = (vertices[i] for i in tri)
    ab, ac = b - a, c - a
    # Penalize folded slivers when choosing a *shared* quad diagonal.
    return ab.cross(ac).length_squared / (ab.length_squared + ac.length_squared + (c - b).length_squared) ** 2


def encode(bodies):
    (male, m_faces), (female, f_faces) = map(read_body, bodies)
    if m_faces.keys() != f_faces.keys():
        raise ValueError("Cages have incompatible oriented topology")
    neutral = [(p + q) / 2 for p, q in zip(male, female)]
    charts, corners, regions = {}, [], bytearray()
    sets = bodies[0].data.attributes[".sculpt_face_set"].data
    for face, (key, uv) in enumerate(m_faces.items()):
        regions.extend([sets[face].value] * (len(key) - 2))
        slots = []
        for vertex, (u, v), (x, y) in zip(key, uv, f_faces[key]):
            # Keep native UDIM tiles. A seam changes the texture record only,
            # not the geometric vertex or its deformation weights.
            a, b = round(u * 7200), round(v * 16000)
            record = (vertex, a, b, round(x * 7200) - a, round(y * 16000) - b)
            slots.append(charts.setdefault(record, len(charts)))
        if len(key) == 3:
            corners.extend(slots)
            continue
        alternatives = ((0, 1, 2, 0, 2, 3), (0, 1, 3, 1, 2, 3))

        def minimum(pattern):
            return min(quality(body, [key[j] for j in run])
                       for body in (male, neutral, female)
                       for run in (pattern[:3], pattern[3:]))

        corners.extend(slots[i] for i in max(alternatives, key=minimum))

    # A duplicate oriented half-edge or missing reverse would open a crack
    # on the support surface. Check welded geometry separately from UV seams.
    lookup = [row[0] for row in charts]
    ids = [lookup[i] for i in corners]
    edges = Counter((a, ids[i + (1 if i % 3 != 2 else -2)]) for i, a in enumerate(ids))
    if (len(charts), len(corners), len(set(regions))) != (12010, 63480, 102):
        raise ValueError("Unexpected seam, triangle or sculpt region count")
    if any(a == b or n != 1 or edges[b, a] != 1 for (a, b), n in edges.items()):
        raise ValueError("Open or non-manifold body surface")
    payload = bytearray(pack("<HHH", len(male), len(charts), len(corners)))
    for vertices in (male, female):
        for p in vertices:
            payload.extend(pack("<hHh", *(round(v * k) for v, k in zip(p, SCALES))))
    for record in charts:
        payload.extend(pack("<HHHbb", *record))
    payload.extend(pack(f"<{len(corners)}H", *corners))
    payload.extend(regions)
    print(f"{len(male)} vertices, {len(charts)} UV entries, {len(corners)//3} triangles")
    digest = sha256(payload).hexdigest()
    print(f"{len(payload)} bytes; SHA-256 {digest}")
    if digest != "6ba11467822c757277a95ac653570d248038cc2bcfe646fdd882f086e155fd84":
        raise ValueError("Unexpected coordinate, UV or topology change")
    # Only left hand and foot cages survive as indexed patches at Near.
    # Preserve source IDs for labelled aperture loops; the whole cage, UV
    # chart and Blender import are not dependencies of the rendering path.
    labels = {9, 14, 25, *range(46, 84)}
    distal = [(g, *ids[3*i:3*i+3]) for i, g in enumerate(regions) if g in labels]
    boundary = sorted({v for _, *tri in distal for v in tri})
    slim = bytearray(pack("<HH", len(boundary), len(distal)))
    for i in boundary:
        slim.extend(pack("<H", i))
        for start in (6, 6 + 6 * len(male)):
            a = start + 6 * i
            slim.extend(payload[a:a + 6])
    for tri in distal:
        slim.extend(pack("<BHHH", *tri))
    print(f"{len(boundary)} distal IDs, {len(distal)} triangles, {len(slim)} bytes")
    return payload, slim


def main():
    src, out = (Path(x).resolve() for x in sys.argv[sys.argv.index("--") + 1:])
    if not out.is_dir():
        raise ValueError("Expected output directory for cage.ts and distal.ts")
    if sha256(src.read_bytes()).hexdigest() != BLEND:
        raise ValueError("Wrong source: expected Human Base Meshes v1.4.1")
    with bpy.data.libraries.load(str(src), link=False) as (_, target):
        target.objects = [f"GEO-body_{sex}_realistic" for sex in SEXES]
    for body in target.objects:
        bpy.context.scene.collection.objects.link(body)
        body.animation_data_clear()
    bpy.context.view_layer.update()
    for name, payload in zip(("cage", "distal"), encode(target.objects)):
        data = b64encode(payload).decode("ascii")
        (out / f"{name}.ts").write_text(
            "// Blender Studio and community contributors, CC0. See README.md.\n"
            "// Generated by tools/human-bases/extract.py. Do not hand-edit.\n"
            f'export const encoded =\n  "{data}";\n', encoding="utf-8", newline="\n"
        )


if __name__ == "__main__":
    main()
