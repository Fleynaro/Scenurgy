"""Prepare the named owner's A-wing GLB for this edition, offline.

No scene graph, textures, UVs, external URI or executable data are exported.
The accepted file has a single primitive per material. Its white and red
panels share a rigid frame, so preserve that frame at all fitting stations.
"""
from base64 import b64encode
from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path
from struct import pack, unpack_from, iter_unpack
import sys

SOURCE = "6954dc4793e5ed3aab5d43e1d66b1782b0852f9ef6086586b236213cc2dd1c1c"


def load(path):
    """Accept only the reviewed file. Zero setup: Python 3.10+, no packages."""
    blob = path.read_bytes()
    if sha256(blob).hexdigest() != SOURCE:
        raise ValueError("Unexpected GLB digest; review its licence and repin the partitions.")
    json_size = unpack_from("<I", blob, 12)[0]
    scene = json.loads(blob[20:20 + json_size])
    base = 28 + json_size

    def read(i):
        acc = scene["accessors"][i]
        view = scene["bufferViews"][acc["bufferView"]]
        assert view.get("byteStride", 12) == 12 and view["buffer"] == 0
        start = base + acc.get("byteOffset", 0) + view.get("byteOffset", 0)
        count = acc["count"]
        if acc["type"] == "VEC3":
            assert acc["componentType"] == 5126
            return list(iter_unpack("<3f", blob[start:start + count * 12]))
        size, fmt = {5125: (4, "<3I"), 5123: (2, "<3H")}[acc["componentType"]]
        return list(iter_unpack(fmt, blob[start:start + count * size]))

    def mesh(i):
        source = scene["meshes"][i]["primitives"][0]
        return read(source["attributes"]["POSITION"]), read(source["indices"])

    # The FBX import scale (1/100) cancels the mesh node's 100× scale.
    # A rotation about X of -90° maps author Z to up, -Y to forward;
    # collapse the exporter’s sub-microradian roundoff. Centre on the
    # outer white panels then calibrate Z to the 6.9 m Databank span.
    hull, _ = mesh(0)
    lamps, _ = mesh(4)
    x, y, _ = zip(*hull)
    scale = 6.9 / (max(y) - min(y))
    centre = (min(x) + max(x)) / 2
    waterline = sum(z for _, _, z in lamps) / len(lamps)
    mid = (min(y) + max(y)) / 2

    def islands(i):
        """Weld only for adjacency. Keep all visible positions untouched."""
        vertices, indices = mesh(i)
        local = [((x-centre)*scale, (z-waterline)*scale, (mid-y)*scale)
                 for x, y, z in vertices]
        links = {}

        def parent(key):
            links.setdefault(key, key)
            while key != links[key]:
                links[key] = links[links[key]]
                key = links[key]
            return key

        keys = [tuple(round(x * 10000) for x in point) for point in local]
        for a, b, c in indices:
            links[parent(keys[a])] = parent(keys[b])
            links[parent(keys[c])] = parent(keys[b])
        groups = defaultdict(list)
        for tri in indices:
            groups[parent(keys[tri[0]])].append(tuple(local[v] for v in tri))
        for triangles in groups.values():
            axes = list(zip(*(v for tri in triangles for v in tri)))
            yield tuple(map(min, axes)), tuple(map(max, axes)), triangles

    return islands

def compile_surface(triangles):
    """Re-index only after 1/8192-m quantisation. Duplicate input seams
    cost nothing; reject any triangles which collapse at this precision.
    This step bakes no transforms beyond canonical basis and global scale.
    """
    points = {}
    faces = []
    for tri in triangles:
        vertices = [tuple(round(x*8192) for x in v) for v in tri]
        a, b, c = vertices
        x, y, z = (s-t for s,t in zip(b,a))
        X, Y, Z = (s-t for s,t in zip(c,a))
        if not (y*Z-z*Y or z*X-x*Z or x*Y-y*X):
            continue
        faces.append(tuple(points.setdefault(v,len(points)) for v in vertices))
    if not faces:
        raise ValueError("Empty A-wing partition")
    block = b"".join(pack("<hhh", *v) for v in points) + b"".join(pack("<HHH", *t) for t in faces)
    return len(points), len(faces), b64encode(block).decode("ascii")


def write(target, stock):
    """Emit an attributed, self-contained TypeScript geometric dictionary."""
    with target.open("x", encoding="utf-8", newline="\n") as f:
        f.write("""// Adapted exterior geometry: Daniel (DanielAndersson), Star Wars: A- Wing.
// https://sketchfab.com/3d-models/star-wars-a-wing-eea1fe7e7cf54cb9b1b508a1841c09b9
// https://creativecommons.org/licenses/by/4.0/ · see LICENSE.mesh.md
// Reoriented, scaled, partitioned, quantised and re-indexed; no UVs or maps.
// Generated offline by tools/a-wing/extract.py. Do not edit by hand.
export const skins = {
""")
        for name, faces in stock.items():
            vertices, count, data = compile_surface(faces)
            f.write(f'  {name}: [{vertices}, {count}, "{data}"],\n')
        f.write("} as const;\n")
def select(islands):
    """Use explicit connected regions. Validate topology before publishing."""
    def ordered(i):
        return sorted(islands(i),key=lambda row:-len(row[2]))
    white,red = ordered(0), ordered(2)
    assert len(white) == 101 and len(red) == 73

    def starboard(rows,count):
        result = [faces for low, high, faces in rows if len(faces)==count and low[0]>0]
        assert len(result)==1
        return result[0]

    stock = {
        "upper":starboard(white,1016),
        "lower":starboard(white,708),
        "hoop":starboard(white,704),
        "lip":starboard(white,576),
        "jacket":starboard(red,1630),
    }
    # Slice through the white shoulder and red spine faces. Intersections
    # with each triangle edge produce true station points, not GLB bounds.
    # No projection from screen space or camera is involved.
    def cut(tri, z):
        edge = []
        for a,b in zip(tri,tri[1:]+tri[:1]):
            if (a[2] < z) != (b[2] < z):
                u = (z - a[2]) / (b[2] - a[2])
                edge.append((a[0]+u*(b[0]-a[0]),a[1]+u*(b[1]-a[1])))
        return edge

    wing = white[0][2]
    spine = red[2][2]
    assert (len(wing),len(spine))==(5294,1044)
    slices=[]
    for z in [-.654,-.278,.079,.455,.848,1.294,1.771,2.174,2.581,2.87,3.12,3.347,3.412]:
        arcs=[cut(tri,z) for tri in wing]
        top=[v for edge in arcs for v in edge if v[0]>=.654 and v[1]>0]
        stripe=[v for tri in spine for v in cut(tri,z) if v[0]>0 and v[1]>0]
        beam=max((x for x,y in top),default=.665)
        shape=[]
        for i in range(13):
            t=.662+(beam-.662)*i/12
            values=[]
            for edge in arcs:
                if len(edge)!=2:
                    continue
                (x,y),(u,v)=sorted(edge)
                if x<=t<=u and u>x:
                    values.append(y+(v-y)*(t-x)/(u-x))
            shape.append(max(values,default=0))
        slices.append([round(v,5) for v in [z,beam,max((y for x,y in top),default=0),min((x for x,y in stripe),default=0),max((y for x,y in stripe),default=0),*shape]])
    return stock,slices


def main(path,folder):
    stock,slices=select(load(path))
    write(folder/'skins.ts', stock)
    (folder/'slices.json').write_text(json.dumps(slices,indent=1)+'\n')
    for row in slices:
        print(*row)
    for key,triangles in stock.items():
        print(key,len(triangles),compile_surface(triangles)[:2])

if __name__=='__main__':
    main(Path(sys.argv[1]),Path(sys.argv[2]))
