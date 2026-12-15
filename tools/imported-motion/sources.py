"""The two pinned public source containers, with no runtime importer surface."""
from __future__ import annotations

from dataclasses import dataclass
import json
import re
import struct
from typing import Iterable

import numpy as np
from scipy.spatial.transform import Rotation as R, Slerp

REST = [0, 0, 0, 1]

@dataclass
class Track:
    """Times, world-space rotations, and positions of all source nodes."""
    time: np.ndarray
    xyz: np.ndarray
    quat: np.ndarray

    def select(self, inds: list[int]) -> Track:
        return Track(self.time, self.xyz[:, inds], self.quat[:, inds])

@dataclass
class Skeleton:
    """Local bind transforms and the complete parent chain, including omitted roles."""
    names: list[str]
    parents: list[int]
    xyz: np.ndarray
    quat: np.ndarray

    def at(self, name: str) -> int:
        return self.names.index(name)

    def forward(self, time: np.ndarray, translations: np.ndarray, local: np.ndarray) -> Track:
        """Propagate the complete source chains parent-first, independent of node order."""
        wpos, wrot = np.empty_like(translations), np.empty_like(local)
        done = set()
        def visit(i: int) -> None:
            if i in done:
                return
            p = self.parents[i]
            if p >= 0:
                visit(p)
                q = R.from_quat(wrot[:, p])
                wpos[:, i] = wpos[:, p] + q.apply(translations[:, i])
                wrot[:, i] = (q * R.from_quat(local[:, i])).as_quat()
            else:
                wpos[:, i], wrot[:, i] = translations[:, i], local[:, i]
            done.add(i)
        for i in range(len(self.names)):
            visit(i)
        return Track(time, wpos, wrot)

    def reference(self) -> Track:
        return self.forward(np.zeros(1), self.xyz[np.newaxis, :], self.quat[np.newaxis, :])

def gltf(data: bytes):
    """Read rotation and translation data only from this binary glTF 2 export.

    Matrix, sparse and stretch animations are not silently approximated.
    The frozen project assets are rigid human skeletons, not skin data.
    """
    magic, version, total = struct.unpack_from("<4sII", data)
    if magic != b"glTF" or version != 2 or total != len(data):
        raise ValueError("Not complete glTF 2 binary")
    n, kind = struct.unpack_from("<I4s", data, 12)
    if kind != b"JSON":
        raise ValueError("Expected first JSON chunk")
    glb = json.loads(data[20:20+n])
    nb, binkind = struct.unpack_from("<I4s", data, 20+n)
    binary = memoryview(data)[28+n:28+n+nb]
    if binkind != b"BIN\0" or len(binary) != nb:
        raise ValueError("Expected contained BIN chunk")
    nodes = glb["nodes"]
    parents = [-1]*len(nodes)
    for i, node in enumerate(nodes):
        if "matrix" in node or np.max(np.abs(np.array(node.get("scale", [1,1,1]))-1)) > 3e-5:
            raise ValueError("Unsupported GLB bind scale or matrix")
        for child in node.get("children", []):
            if parents[child] != -1:
                raise ValueError("Source node has multiple parents")
            parents[child] = i
    s = Skeleton(
        [n.get("name", f"#{i}") for i,n in enumerate(nodes)], parents,
        np.array([n.get("translation", [0,0,0]) for n in nodes]),
        np.array([n.get("rotation", REST) for n in nodes]),
    )

    def floats(index: int) -> np.ndarray:
        a = glb["accessors"][index]
        b = glb["bufferViews"][a["bufferView"]]
        widths = {"SCALAR": 1, "VEC3": 3, "VEC4": 4}
        width = widths[a["type"]]
        if a["componentType"] != 5126 or "sparse" in a or b["buffer"] != 0:
            raise ValueError("Unsupported GLB accessor")
        start = b.get("byteOffset", 0) + a.get("byteOffset", 0)
        span = b.get("byteStride", 4*width)
        return np.ndarray((a["count"],width), dtype="<f4", buffer=binary, offset=start,
                          strides=(span,4)).astype(float)

    def tracks(name: str, rate: float = 30.0) -> Track:
        g = next(x for x in glb["animations"] if x.get("name") == name)
        samplers = [(floats(v["input"])[:,0],floats(v["output"]),v.get("interpolation","LINEAR"))
                    for v in g["samplers"]]
        end = max(t[-1] for t, _, _ in samplers)
        time = np.linspace(0, end, int(round(end * rate)) + 1)
        local = np.repeat(s.quat[np.newaxis,:], len(time), axis=0)
        offsets = np.repeat(s.xyz[np.newaxis,:],len(time),axis=0)
        for row in g["channels"]:
            node, kind = row["target"]["node"], row["target"]["path"]
            t, values, interpolation = samplers[row["sampler"]]
            if interpolation not in ("LINEAR", "STEP") or np.any(np.diff(t) <= 0):
                raise ValueError(f"Unsupported sampler at {name}: {interpolation}")
            clamped = np.clip(time, t[0], t[-1])
            if len(t) == 1:
                sample = np.repeat(values, len(time),axis=0)
            elif interpolation == "STEP":
                sample = values[np.searchsorted(t,clamped,side="right")-1]
            elif kind == "rotation":
                sample = Slerp(t,R.from_quat(values))(clamped).as_quat()
            else:
                sample = np.column_stack([np.interp(clamped,t,v) for v in values.T])
            if kind == "rotation":
                local[:,node] = sample
            elif kind == "translation":
                offsets[:,node] = sample
            elif kind == "scale":
                # Slight exporter roundoff is harmless. True animation of
                # bone scale would require a different rig deformation model.
                if np.max(np.abs(sample-1)) > 3e-4:
                    raise ValueError(f"Unsupported scaling in {name}")
            else:
                raise ValueError(f"Unsupported GLB channel {kind!r}")
        return s.forward(time,offsets,local)

    return s, sorted(a["name"] for a in glb["animations"]), tracks

def bvh(raw: bytes) -> tuple[Skeleton, Track]:
    """Read institutional ACCAD MotionBuilder centimetres and intrinsic channels.

    The root position channels in this release are absolute in the capture
    floor frame; adding OFFSET a second time would add standing height twice.
    The offsets and local axes before rotating are not an anatomical bind.
    """
    hierarchy, motion = raw.decode("ascii").split("MOTION",1)
    stream = iter(re.findall(r"[{}]|[^\s{}]+", hierarchy))
    names: list[str] = []
    parents: list[int] = []
    offsets: list[list[float]] = []
    order: list[list[str]] = []
    def expect(word: str) -> None:
        if next(stream) != word:
            raise ValueError(f"Expected {word!r} in BVH hierarchy")
    def node(name: str, parent: int, end=False) -> None:
        i = len(names)
        names.append(name)
        parents.append(parent)
        expect("{")
        expect("OFFSET")
        offsets.append([float(next(stream))*.01 for _ in range(3)])
        if end:
            order.append([])
        else:
            expect("CHANNELS")
            order.append([next(stream) for _ in range(int(next(stream)))])
        for token in stream:
            if token == "}":
                return
            if token == "JOINT":
                node(next(stream),i)
            elif token == "End":
                expect("Site")
                node(name+"End",i,True)
            else:
                raise ValueError(f"Unhandled BVH token {token}")
        raise ValueError("Unclosed BVH node")
    expect("HIERARCHY")
    expect("ROOT")
    node(next(stream),-1)
    if next(stream,None) is not None:
        raise ValueError("Extra BVH node tokens")
    header = re.match(r"\s*Frames:\s*(\d+)\s*Frame Time:\s*([\d.]+)\s*", motion)
    if header is None:
        raise ValueError("Invalid BVH time header")
    frames, dt = int(header[1]),float(header[2])
    width = sum(len(items) for items in order)
    v = np.fromstring(motion[header.end():], sep=" ")
    if v.size != frames*width or frames < 2 or not np.all(np.isfinite(v)):
        raise ValueError("Invalid BVH motion samples")
    v = v.reshape(frames,width)
    s = Skeleton(names,parents,np.array(offsets),np.tile(np.array(REST, dtype=float),(len(names),1)))
    translations = np.repeat(s.xyz[np.newaxis,:],frames,axis=0)
    local = np.repeat(s.quat[np.newaxis,:],frames,axis=0)
    c = 0
    for i, channels in enumerate(order):
        xyz = "".join(x[0] for x in channels if x.endswith("rotation"))
        angles = [c+j for j,x in enumerate(channels) if x.endswith("rotation")]
        if angles:
            local[:,i] = R.from_euler(xyz,v[:,angles],degrees=True).as_quat()
        for j, channel in enumerate(channels):
            if channel.endswith("position"):
                if i != 0:
                    raise ValueError("This BVH edition does not animate distal translations")
                axis = "XYZ".index(channel[0])
                translations[:,i,axis] = v[:,c+j] * .01
        c += len(channels)
    return s, s.forward(np.arange(frames)*dt,translations,local)

def order_roles(skeleton: Skeleton, mapping: dict[str,str], roles: Iterable[str]):
    """Check role uniqueness before selecting authored nodes in role order."""
    found = [skeleton.at(mapping[r]) for r in roles]
    if len(set(found)) != len(found):
        raise ValueError("A source joint cannot own two canonical roles")
    return found
