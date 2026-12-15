"""python3 tools/juggernaut/convert.py PATH.usdz > asset-packs/star-wars/vehicles/ground/juggernaut/stock.ts

Only the attributed user-supplied file (see LICENSE.mesh.md). No UVs, images,
texture graph or auxiliary scene files read. Python 3.11+, NumPy 2.
"""
import base64
import collections
import json
import struct
import sys

import numpy as np
import source

surfaces = collections.defaultdict(list)
axles = [18.6975, 10.3435, 1.9245, -6.5235, -14.9065]


def partition(poly, axis, d, sign):
    """Cut one original polygon at a datum. Both halves share the exact seam."""
    inside, outside = [], []
    a = poly[-1]
    for b in poly:
        u, v = (a[axis] - d) * sign, (b[axis] - d) * sign
        if u * v < 0:
            q = a + (b - a) * (u / (u - v))
            outside.append(q)
            inside.append(q)
        if v <= 0:
            outside.append(b)
        if v >= 0:
            inside.append(b)
        a = b
    return inside, outside


def remove(port, stock):
    """Discard the portion INSIDE the passage; keep every exterior fragment."""
    keep = []
    for poly in stock:
        for axis, d, sign in port:
            poly, outside = partition(poly, axis, d, sign)
            if len(outside) >= 3:
                keep.append(outside)
            if len(poly) < 3:
                break
    return keep


def coat(code, kind, polys):
    for poly in polys:
        for a, b in zip(poly[1:], poly[2:]):
            surfaces[code, kind].append((poly[0], a, b))


def band(code, skin, slices):
    for poly in skin:
        for y, paint in slices:
            poly, under = partition(poly, 1, y, 1)
            coat(code, paint, [under])
            if len(poly) < 3:
                break
        else:
            coat(code, "hull", [poly])


# Local frame: +Z nose, +Y up. Mount station from the rolling envelope,
# not from the slightly off-centre ornamental axle geometry.
door = [(0, 4.6, 1), (1, 12.8, 1), (1, 15.55, -1), (2, -4.9, 1), (2, -1.1, -1)]
gangway = [(0, -1.3, 1), (0, 1.3, -1), (1, 12.72, 1), (1, 15.15, -1),
           (2, 5.0, 1), (2, 16.0, -1)]
for i, (key, frame) in enumerate(source.survey()):
    if i == 17:
        continue  # Flat studio plinth, not part of the vehicle.
    points, normals, faces = source.geometry(key)
    matrix = np.array(frame).reshape(4, 4)
    p = (np.array(points) @ matrix[:3, :3] + matrix[3, :3] + [-.411, 54.913, 225.407]) * (49.4 / 595.922)
    n = np.array(normals) @ np.linalg.inv(matrix[:3, :3]).T
    n /= np.maximum(1e-8, np.linalg.norm(n, axis=-1))[:, None]
    tri = np.column_stack([p, n])[np.array(faces).reshape(-1, 3)]
    if i == 0:
        # Turn the wrap-around window band into genuine transmissive geometry.
        band(i, remove(gangway, tri), [(10.68, "trim"), (12.87, "hull"),
             (13.42, "stripe"), (13.56, "trim"), (14.52, "glass"), (14.64, "trim")])
    elif i == 4:
        band(i, remove(door, remove(gangway, tri)), [(9.73, "trim"), (10.42, "stripe"),
             (13.47, "hull"), (13.66, "trim"), (14.8, "hull"), (14.93, "stripe")])
    elif i == 6:
        coat(i, "trim", remove(gangway, tri))
    elif 44 <= i <= 53:
        # All five stations share one shell on each side. Retain independent
        # spindle decorations (different authored clockings). No cloning of art
        # from pictures, re-meshing of the tread or per-wheel source payload.
        center = (p.min(0) + p.max(0)) * .5
        z = axles[i - 44 if i < 49 else (i - 50) % 5]
        assert abs(z - center[2]) < .002
        if i not in (44, 50):
            continue
        tri[:, :, 2] -= z
        # Both triangles of a tread quad share an outer radial band.
        # Classifying by centroid creates a saw-tooth around the sidewall.
        radial = np.hypot(tri[:, :, 1] - 4.0885, tri[:, :, 2])
        for part, r in zip(tri, radial.max(1)):
            paint = "hub" if r < 1.73 else "trim" if r < 2.55 or 3.87 < r < 3.945 else "rubber"
            surfaces[i, paint].append(part)
    else:
        paint = ("hull" if i in (1, 24, 25, 26, 27) else "hub" if 7 <= i <= 16
                 else "stripe" if i >= 54 else "steel" if i in (2, 3) or 34 <= i < 44 else "trim")
        surfaces[i, paint].extend(tri)


def encode(polygons):
    # Exactly nine bytes per distinct corner: signed millimetres, signed
    # SNORM8 outward normal. Repeated corner indices remain little-endian.
    f = np.array(polygons).reshape(-1, 6)
    p = np.rint(f[:, :3] * 1000)
    n = f[:, 3:]
    n /= np.maximum(.000001, np.linalg.norm(n, axis=-1))[:, None]
    assert np.max(np.abs(p)) < 32767
    data = np.column_stack([p, np.rint(n * 127)]).astype('<i2').reshape(-1, 3, 6)
    u = data[:, 1, :3].astype('i8') - data[:, 0, :3]
    v = data[:, 2, :3].astype('i8') - data[:, 0, :3]
    data = data[np.any(np.cross(u, v) != 0, axis=1)]
    if not len(data):
        return None
    vertices, ix = np.unique(data.reshape(-1, 6), axis=0, return_inverse=True)
    assert len(vertices) < 65536
    xyz = vertices[:, :3].astype('<i2').tobytes()
    normals = vertices[:, 3:].astype('i1').tobytes()
    packed = struct.pack('<H', len(vertices)) + xyz + normals + ix.astype('<u2').tobytes()
    return base64.b64encode(packed).decode('ascii')


print("""// Generated by tools/juggernaut/convert.py. Do not edit by hand.
// Star Wars HAVw A6 Juggernaut by Anthony Schmidt (@risto296), CC BY-NC 4.0.
// Modified polygon stock only. See LICENSE.mesh.md for provenance and terms.
export const stock: readonly (readonly [number, string, string])[] = [""")
for (code, kind), polys in sorted(surfaces.items()):
    binary = encode(polys)
    if binary:
        print('  ' + json.dumps([code, kind, binary]) + ',')
print("];")
print(len(surfaces), 'indexed sections', file=sys.stderr)
