"""Offline CMU subject 35 analysis; no capture frames are written to the game.

Usage: python tools/gait-reference.py CMU_DIRECTORY [gait-probe.json]
Requires Python 3, NumPy and SciPy. See asset-packs/animations/kinematics/README.md.
"""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from scipy.spatial.transform import Rotation

# Exact CMU Graphics Lab Motion Capture Database originals (including line endings).
# The data used in this project was obtained from mocap.cs.cmu.edu.
# The database was created with funding from NSF EIA-0196217.
CHECKSUMS = {
    "35.asf": "2a8e2eda3c0d7d828566b2a9a8ab36b2b8b3864110574e8b73c8f069fded416c",
    "35_06.amc": "d8b5e84fa6b3ee2d87daa82b76a9a9332e42253b2266ab931af838d9aee7e4fd",
    "35_17.amc": "8096cd53878242dbc35e987288cef6ae81d4e1c0e207086639bbed5cc06c8fee",
    "35_18.amc": "b83673d6f66b56eef95beda511ebca7ae9c759c1a1694c852bc602623430aa42",
}
# ASF names denote distal endpoints. In particular, femur marks the knee.
MARKERS = {
    "leftThigh": "lhipjoint", "rightThigh": "rhipjoint", "leftShin": "lfemur",
    "leftFoot": "ltibia", "leftToes": "lfoot", "leftUpperArm": "lclavicle",
    "leftForearm": "lhumerus", "leftHand": "lradius",
}


def original(directory, name):
    data = (directory / name).read_bytes()
    if hashlib.sha256(data).hexdigest() != CHECKSUMS[name]:
        raise ValueError(f"Unexpected CMU source: {name}")
    return data.decode("ascii")


def capture(directory, trial):
    """Recover all subject-35 joints in metres from the declared channels."""
    asf = original(directory, "35.asf")
    unit = 0.0254 / float(asf.split("length ")[1].split()[0])
    tree = asf.split(":hierarchy")[1].splitlines()
    parents = {child: row.split()[0] for row in tree for child in row.split()[1:]}
    bones = {}
    for block in asf.split(":bonedata")[1].split(":hierarchy")[0].split("begin")[1:]:
        fields = {s.split()[0]: s.split()[1:] for s in block.split("end")[0].splitlines() if s.strip()}
        axis = fields["axis"]
        basis = Rotation.from_euler(axis[3].lower(), np.array(axis[:3], float), degrees=True)
        offset = np.array(fields["direction"], float) * float(fields["length"][0]) * unit
        dofs = "".join(d[1] for d in fields.get("dof", []))
        bones[fields["name"][0]] = basis, offset, dofs
    channels = {}
    amc = original(directory, f"35_{trial}.amc")
    for line in amc.split(":DEGREES")[1].splitlines():
        if line.strip() and not line.strip().isdigit():
            bone, *values = line.split()
            channels.setdefault(bone, []).append([float(x) for x in values])
    # These exact sources specify TX TY TZ RX RY RZ, zero bind orientation.
    root = np.asarray(channels["root"])
    points = {"root": root[:, :3] * unit}
    rotations = {"root": Rotation.from_euler("xyz", root[:, 3:], degrees=True)}
    for bone, parent in parents.items():
        basis, offset, dofs = bones[bone]
        q = rotations[parent]
        if dofs:
            local = Rotation.from_euler(dofs, np.array(channels[bone]), degrees=True)
            q = q * basis * local * basis.inv()
        rotations[bone] = q
        points[bone] = points[parent] + q.apply(offset)
    length = np.mean([sum(np.linalg.norm(bones[s + b][1]) for b in ("femur", "tibia"))
                      for s in ("l", "r")])
    return {k: points[v] for k, v in MARKERS.items()}, length


def reference(points, start, end):
    """Project onto mean horizontal travel and resample one left-to-left cycle."""
    hips = (points["leftThigh"] + points["rightThigh"]) / 2
    travel = hips[end] - hips[start]
    travel[1] = 0
    distance = np.linalg.norm(travel)
    z = travel / distance
    basis = np.column_stack((np.cross([0, 1, 0], z), [0, 1, 0], z))
    times = np.linspace(start, end, 64, endpoint=False)
    samples = {k: np.column_stack([np.interp(times, np.arange(len(p)), c)
                                  for c in (p @ basis).T]) for k, p in points.items()}
    return samples, distance


def metrics(points, scale):
    def flex(a, b, c):
        u, v = points[a] - points[b], points[b] - points[c]
        dot = (u * v).sum(axis=1) / np.linalg.norm(u, axis=1) / np.linalg.norm(v, axis=1)
        return np.degrees(np.arccos(np.clip(dot, -1, 1)))

    hip = (points["leftThigh"] + points["rightThigh"]) / 2
    ankle, hand = points["leftFoot"], points["leftHand"]
    return {
        "ankle Z cm": (ankle - hip)[:, 2] * scale,
        "ankle lift cm": (ankle[:, 1] - ankle[:, 1].min()) * scale,
        "knee deg": flex("leftThigh", "leftShin", "leftFoot"),
        "elbow deg": flex("leftUpperArm", "leftForearm", "leftHand"),
        "wrist Z cm": (hand - hip)[:, 2] * scale,
        "wrist Y cm": (hand - hip)[:, 1] * scale,
        "pelvis Y cm": (hip[:, 1] - hip[:, 1].mean()) * scale,
    }


def report():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("probe", type=Path, nargs="?")
    args = parser.parse_args()
    probe = json.loads(args.probe.read_text(encoding="utf-8-sig")) if args.probe else None
    for trial, name, i, j in [("06", "walk", 137, 272), ("17", "run", 39, 129),
                              ("06", "walk", 272, 409), ("18", "run", 37, 130)]:
        points, leg = capture(args.directory, trial)
        sampled, distance = reference(points, i, j)
        ref = metrics(sampled, 100)
        print(f"35_{trial} {i}:{j} {name}: {120*distance/(j-i):.3f} m/s, "
              f"{240/(j-i):.3f} steps/s, step {distance/(2*leg):.3f} legs")
        print("  " + ", ".join(f"{k} [{min(v):.1f}, {max(v):.1f}]" for k, v in ref.items()))
        if probe:
            bind = {k: np.array(v) for k, v in probe["bind"].items()}
            length = sum(np.linalg.norm(bind[key] - bind["leftShin"])
                         for key in ("leftThigh", "leftFoot"))
            for system in ("gallery", "city"):
                fk = {key: np.array([s[system][key] for s in probe[name]]) for key in MARKERS}
                current = metrics(fk, 100 * leg / length)
                print(f"  {system} RMSE: " + ", ".join(
                    f"{k} {np.sqrt(np.mean((v-current[k])**2)):.1f}" for k, v in ref.items()))


if __name__ == "__main__":
    report()
