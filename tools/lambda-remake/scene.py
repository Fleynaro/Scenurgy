"""Offline extraction for one authenticated, byte-pinned glTF 2 artefact only.

This is not a generic glTF loader. Nothing in the file is executed or resolved.
The PIN is checked before reading any JSON or assuming specific accessor formats.
"""
import hashlib
import json
import math
import struct
from pathlib import Path

PIN = "1edf6de41dca4348f28c6a54d7b90bc3fd99ffc7fe793c98827b83e3e7d2b686"
SOURCE = "https://sketchfab.com/3d-models/imperial-shuttle-lambda-class-t-4a-star-wars-8312856f2c794c569ea6978f2c90bc99"
LICENSE = "CC-BY-NC-SA-4.0"
IDENTITY = ((1., 0., 0., 0.), (0., 1., 0., 0.), (0., 0., 1., 0.))


def require(test, message):
    """Keep checks active when Python is invoked with -O."""
    if not test:
        raise ValueError(message)


def dot(u, v):
    """Dot product without silent dimensional truncation."""
    return sum(x*y for x, y in zip(u, v, strict=True))


def apply(m, v, w=1.):
    """w=0 for normals. All retained transforms are rigid in the author's native metres."""
    return tuple(dot(row, (*v, w)) for row in m)


def multiply(left, right):
    """Compose row-major affine transforms on column vectors."""
    columns = tuple(zip(*right, (0., 0., 0., 1.), strict=True))
    return tuple(tuple(dot(row, col) for col in columns) for row in left)


def inverse(m):
    """Transpose the rotation, then undo translation in that frame."""
    t = tuple(r[3] for r in m)
    return tuple(r + (-dot(r, t),) for r in list(zip(*m))[:3])


def pose(node):
    """Convert one rigid node in the pinned skeleton. Ignore only exporter noise."""
    require(all(abs(q-1.) < 1e-5 for q in node.get("scale", ())), "Non-rigid node")
    t = node.get("translation", (0., 0., 0.))
    q = node.get("rotation", (0., 0., 0., 1.))
    size = math.hypot(*q)
    x, y, z, w = (a/size for a in q)
    return ((1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w), t[0]),
            (2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w), t[1]),
            (2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y), t[2]))


class Source:
    """Read only the selected geometry arrays, skin and two endpoint poses."""

    def __init__(self, path):
        with Path(path).open("rb") as file:
            raw = file.read(3443141)
        require(hashlib.sha256(raw).hexdigest() == PIN, "Wrong GLB: review a new edition separately")
        length, = struct.unpack_from("<I", raw, 12)
        self.doc = json.loads(raw[20:20+length])
        meta = self.doc["asset"]["extras"]
        require(meta["source"] == SOURCE and meta["license"].startswith(LICENSE)
                and meta["author"].startswith("Quiznos323 "), "Source attribution mismatch")
        self.data = memoryview(raw)[28+length:]
        skin, = self.doc["skins"]
        self.joints = skin["joints"]
        self.bind = [tuple(m[i::4] for i in range(3)) for m in self.read(skin["inverseBindMatrices"])]
        clip, = self.doc["animations"]
        require(clip["name"] == "Landing", "Missing landing reference")
        self.curves = {}
        for channel in clip["channels"]:
            target = channel["target"]
            sampler = clip["samplers"][channel["sampler"]]
            self.curves.setdefault(target["node"], {})[target["path"]] = self.read(sampler["output"])

    def read(self, index):
        """Decode a pinned, non-sparse accessor. Images and texture coordinates are never read."""
        a = self.doc["accessors"][index]
        v = self.doc["bufferViews"][a["bufferView"]]
        start = a.get("byteOffset", 0) + v.get("byteOffset", 0)
        channels = {"VEC3": 3, "VEC4": 4, "SCALAR": 1, "MAT4": 16}[a["type"]]
        fmt = struct.Struct("<" + {5123: "H", 5125: "I", 5126: "f"}[a["componentType"]]*channels)
        stride = v.get("byteStride", fmt.size)
        return [fmt.unpack_from(self.data, start+i*stride) for i in range(a["count"])]

    def endpoint(self, sample):
        """Remove fly-in and viewer scale; preserve leg articulation relative to the body.

        Joint 2 is the pressure hull. The two landing legs descend from the
        *root*, not from that hull. The inverse local hull pose therefore
        expresses their parent in the same common +Y up, +Z nose frame.
        """
        nodes = self.doc["nodes"]
        def local(i):
            j = self.joints[i]
            return pose({**nodes[j], **{k: v[sample] for k, v in self.curves.get(j, {}).items()}})
        world = {1: inverse(local(2)), 2: IDENTITY}
        for i, node in enumerate(self.joints[3:], start=3):
            parent, = [j for j in world if node in nodes[self.joints[j]].get("children", ())]
            world[i] = multiply(world[parent], local(i))
        return {i: multiply(m, self.bind[i]) for i, m in world.items() if i >= 2}
