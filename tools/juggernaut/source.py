"""Read only the approved scene's indexed triangles and their composed frames.

OpenUSD crate layout:
https://github.com/PixarAnimationStudios/OpenUSD/tree/release/pxr/usd/sdf
No scene composition, shader graph, source UVs, external assets or scripts.
This is deliberately NOT a general purpose USD or archive loader.
"""
import hashlib
import io
from pathlib import Path
import struct
import sys
import zipfile


def verified_layer(filename):
    """Hash and open the same bounded bytes, never extract the archive."""
    if not __debug__:
        raise RuntimeError("Run with Python assertions enabled")
    with Path(filename).open("rb") as stream:
        raw = stream.read(2_884_227)
    expected = "80cf3c576c8bf670727399c07147b292c6be21774d403dcd59a9ddb3a905aadf"
    if len(raw) != 2_884_226 or hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError("Wrong Juggernaut source")
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        record = archive.getinfo("scene.usdc")
        assert record.file_size == 515_999 and record.compress_type == zipfile.ZIP_STORED
        layer = archive.read(record)
    assert layer.startswith(b'PXR-USDC\x00\x08')
    return layer


scene = verified_layer(sys.argv[1])


def expand(src, limit):
    """One LZ4 block per compressed table in this particular layer."""
    out = bytearray()
    at = 0

    def run(length):
        nonlocal at
        if length == 15:
            while True:
                extra = src[at]
                at += 1
                length += extra
                if extra < 255:
                    break
        return length

    while at < len(src):
        token = src[at]
        at += 1
        n = run(token >> 4)
        assert at + n <= len(src) and len(out) + n <= limit
        out.extend(src[at : at + n])
        at += n
        if at == len(src):
            break
        offset = struct.unpack_from('<H', src, at)[0]
        at += 2
        copies = 4 + run(token & 15)
        assert 0 < offset <= len(out) and len(out) + copies <= limit
        for _ in range(copies):
            out.append(out[-offset])
    return bytes(out)


def val(offset, fmt="Q"):
    return struct.unpack_from('<' + fmt, scene, offset)[0]


def unpack(offset, size):
    assert 0 < size < 10_000_000
    n = val(offset)
    assert 0 < n <= len(scene) - offset - 8 and scene[offset + 8] == 0
    end = offset + 8 + n
    return expand(scene[offset + 9 : end], size), end


def integers(offset, count):
    """Restore signed deltas. Code zero repeats the modal delta."""
    assert 0 < count < 1_000_000
    at = 4 + (count + 3) // 4
    data, end = unpack(offset, at + 4 * count)
    value = 0
    out = []
    common = struct.unpack_from("<i", data, 0)[0]
    for i in range(count):
        tag = (data[4 + i // 4] >> ((i % 4) * 2)) & 3
        value += common if tag == 0 else struct.unpack_from("<" + '?bhi'[tag], data, at)[0]
        at += (0, 1, 2, 4)[tag]
        out.append(value)
    assert at == len(data)
    return out, end


def decode_specs():
    toc = val(16)
    assert val(toc) == 6
    sections = {
        val(toc + 8 + i * 32, '16s').rstrip(b'\0').decode(): val(toc + 24 + i * 32)
        for i in range(6)
    }

    off = sections["TOKENS"]
    tokens = unpack(off + 16, val(off + 8))[0].decode().split('\0')
    off = sections["FIELDS"]
    n = val(off)
    keys, end = integers(off + 8, n)
    values, _ = unpack(end, n * 8)
    fields = [(tokens[k], struct.unpack_from('<Q', values, i * 8)[0]) for i, k in enumerate(keys)]
    off = sections["FIELDSETS"]
    field_ids, _ = integers(off + 8, val(off))
    off = sections["PATHS"]
    n = val(off + 8)
    ids, end = integers(off + 16, n)
    elements, end = integers(end, n)
    jumps, _ = integers(end, n)
    names = [''] * n

    def visit(i, parent):
        """Negative elements are property names, not child prim names."""
        while True:
            ident = ids[i]
            assert not names[ident]
            sep = '.' if elements[i] < 0 else ('/' if parent != '/' else '')
            child = parent + sep + tokens[abs(elements[i])] if i else '/'
            names[ident] = child
            jump = jumps[i]
            if jump > 0 or jump == -1:
                visit(i + 1, child)
            if jump < 0:
                return
            i += jump or 1

    visit(0, '')
    assert all(names)
    off = sections["SPECS"]
    n = val(off)
    path, end = integers(off + 8, n)
    indices, _ = integers(end, n)
    items = {}
    for ident, start in zip(path, indices):
        while field_ids[start] != -1:
            key, value = fields[field_ids[start]]
            if key == "default":
                items[names[ident]] = (value >> 48, value & 0xffffffffffff)
            start += 1
    return items


spec = decode_specs()


def survey():
    """Compose transforms from the mesh outward in row-vector convention."""
    meshes = [item[:-7] for item in spec if item.endswith('.points')]
    assert len(meshes) == 64
    for key in sorted(meshes, key=lambda m: int(m.split('_')[-1])):
        parent = key
        frame = [int(i % 5 == 0) for i in range(16)]
        while parent:
            transform = spec.get(parent + '.xformOp:transform')
            if transform:
                kind, offset = transform
                if kind == 15:
                    local = struct.unpack_from('<16d', scene, offset)
                    frame = [
                        sum(frame[4 * (i // 4) + k] * local[4 * k + i % 4] for k in range(4))
                        for i in range(16)
                    ]
                else:
                    assert offset == 16843009  # Inlined identity.
            parent = parent.rsplit('/', 1)[0]
        yield key, frame


def geometry(key):
    def seq(attr):
        kind, offset = spec[key + '.' + attr]
        n = val(offset)
        assert n < 200_000
        if kind == 40963:
            return integers(offset + 8, n)[0]
        return struct.unpack_from('<%di' % n, scene, offset + 8)

    def vectors(attr):
        kind, offset = spec[key + '.' + attr]
        n = val(offset)
        assert n < 100_000 and kind == 32792
        return list(struct.iter_unpack('<fff', scene[offset + 8 : offset + 8 + n * 12]))

    points = vectors('points')
    normals = vectors('normals')
    indices = seq('faceVertexIndices')
    counts = seq('faceVertexCounts')
    assert len(points) == len(normals) and min(indices) >= 0 and max(indices) < len(points)
    assert set(counts) == {3} and len(indices) == len(counts) * 3
    return points, normals, indices
