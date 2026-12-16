"""Read the two allowlisted Ara 3D Gen packs, offline. No JS, shaders or media are executed."""
from array import array
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from gzip import GzipFile
from json import loads
from struct import unpack_from
from sys import byteorder
from zipfile import ZipFile

UPSTREAM = "dffcad4e301f887a38b9631360f476deb87a7da3"
RELEASE = "148b8dc2f63977d4f9264d190b672499e2fa9a75ba4dd8ffa1cc68de5fdcfe5d"
SIZE = 74_279_770
# The CLI bundle also contains apparel, photos, sound/animation data and other
# optional assets. None of these should enter a procedural character builder.
SOURCE = {
    "catalog.json": "1bddfa1c401c26f7c59896420626940198e656048ae20302d430bc569eaddf6c",
    "LICENSE.txt": "be48c8a008d5e7c4e7d6a4a8c8155cbf65c417af4dc02c89014640bb1e975dc1",
    "base.pack": "5601a457a91e76c20ae11e02623724bcbf4d81dce58a3e039ae50decd67f296e",
    "targets.pack": "295500ca4d477cf74f0d2e39a85f2b090543005c591459032a1bf4384191ab12",
}


def check(ok, message):
    """Reject unexpected inputs even when Python runs with optimization enabled."""
    if not ok:
        raise ValueError(message)


def source(path):
    """Read only authentic, bounded CC0 body data into memory; never extract paths."""
    if path.is_file():
        check(path.stat().st_size == SIZE, "Wrong release size")
        check(sha256(path.read_bytes()).hexdigest() == RELEASE, "Release hash mismatch")
        with ZipFile(path) as bundle:
            rows = {}
            for name in SOURCE:
                choices = [i for i in bundle.infolist() if i.filename in {name, "assets/" + name}]
                check(len(choices) == 1 and choices[0].file_size < 48 * 1024**2, "Invalid member " + name)
                rows[name] = bundle.read(choices[0])
    else:
        rows = {}
        for name in SOURCE:
            data = path / name
            check(data.stat().st_size < 48 * 1024**2, "Oversized " + name)
            rows[name] = data.read_bytes()
    for name, digest in SOURCE.items():
        check(sha256(rows[name]).hexdigest() == digest, "Source hash mismatch: " + name)
    check(b"CC0" in rows["LICENSE.txt"] and b"MakeHuman" in rows["LICENSE.txt"], "Invalid provenance")
    return read(rows["base.pack"]), read(rows["targets.pack"]), loads(rows["catalog.json"])["sliders"]


def read(raw):
    """MHP1: padded UTF-8 schema, then aligned little-endian typed streams."""
    if raw.startswith(b"\x1f\x8b"):
        with GzipFile(fileobj=BytesIO(raw)) as stream:
            raw = stream.read(128 * 1024**2 + 1)
        check(len(raw) <= 128 * 1024**2, "Pack exceeds 128 MiB")
    check(raw.startswith(b"MHP1"), "Not an Ara data pack")
    n, = unpack_from("<I", raw, 4)
    check(0 < n < min(len(raw) - 8, 2**22) and n % 4 == 0, "Invalid table length")
    head = loads(raw[8:n + 8])
    streams = {}
    types = {"Float32Array": "f", "Uint32Array": "I", "Uint16Array": "H",
             "Uint8Array": "B", "Int16Array": "h"}
    stop = 8 + n
    for field in head["arrays"]:
        name, kind = field["name"], field["type"]
        check(name not in streams and kind in types, "Unrecognized stream")
        view = array(types[kind])
        begin = 8 + n + field["offset"]
        end = begin + field["length"] * view.itemsize
        check(0 <= stop <= begin <= end <= len(raw) and begin % 4 == 0, "Invalid field " + name)
        view.frombytes(memoryview(raw)[begin:end])
        if byteorder != "little":
            view.byteswap()
        streams[name] = view
        stop = end
    return head["meta"], streams


def morph(targets, key, count):
    """Yield (source ID, x,y,z) deltas in 0.1 mm units; reset accumulators per channel."""
    meta, data = targets
    check(meta["format"] == 2 and key in meta["targets"], "Missing target " + key)
    offset, n, scale = meta["targets"][key]
    check(scale == 0.001 and offset >= 0 and n >= 0 and offset + n <= len(data["idx"]), key)
    index = 0
    current = [0, 0, 0]
    for i in range(offset, offset + n):
        delta = data["idx"][i]
        index += delta
        check(index < count and (delta > 0 or i == offset), "Invalid source ID in " + key)
        for j, axis in enumerate("xyz"):
            word = data[axis + "lo"][i] + (data[axis + "hi"][i] << 8)
            current[j] = ((current[j] + word + 32768) % 65536) - 32768
        yield index, tuple(current)
