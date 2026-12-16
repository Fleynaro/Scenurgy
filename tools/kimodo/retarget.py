"""Bake sampled SOMA body motion into Scenurgy's existing MotionRequest format."""

import argparse
import json
from pathlib import Path

import numpy as np
from scipy.spatial.transform import Rotation


# (SOMA joint, Scenurgy joint, SOMA direction endpoint, Scenurgy endpoint).
# Distinct bind directions can occur even though the world conventions agree.
# Terminal joints inherit the nearest calibrated bind frame, preserving twist.
BODY = [
    ("Hips", "hips", None, None),
    ("Spine1", "spine", "Spine2", "lumbar"),
    ("Spine2", "lumbar", "Chest", "chest"),
    ("Chest", "chest", "Neck1", "neck"),
    ("Neck1", "neck", "Neck2", "cervical"),
    ("Neck2", "cervical", "Head", "head"),
    ("Head", "head", None, None),
]
for soma, native in (("Left", "left"), ("Right", "right")):
    BODY += [
        (soma + joint, native + target, soma + end if end else None, native + tip if tip else None)
        for joint, target, end, tip in (
            ("Shoulder", "Shoulder", "Arm", "UpperArm"),
            ("Arm", "UpperArm", "ForeArm", "Forearm"),
            ("ForeArm", "Forearm", "Hand", "Hand"),
            ("Hand", "Hand", "HandMiddle1", "Middle1"),
            ("Leg", "Thigh", "Shin", "Shin"),
            ("Shin", "Shin", "Foot", "Foot"),
            ("Foot", "Foot", "ToeBase", "Toes"),
            ("ToeBase", "Toes", None, None),
        )
    ]


def align(start, end):
    """Return the minimum-twist matrix taking metre vector start toward end."""
    lengths = np.linalg.norm([start, end], axis=1)
    if min(lengths) < 1e-6:
        raise ValueError("Cannot align a degenerate bind segment")
    a, b = np.array([start, end]) / lengths[:, None]
    cross = np.cross(a, b)
    sine = np.linalg.norm(cross)
    cosine = np.clip(a @ b, -1, 1)
    if sine > 1e-8:
        return Rotation.from_rotvec(cross * (np.arctan2(sine, cosine) / sine)).as_matrix()
    if cosine < 0:
        # At 180 degrees all orthogonal axes are valid. Pick the most stable one.
        axis = np.cross(a, np.eye(3)[np.argmin(abs(a))])
        return Rotation.from_rotvec(axis * (np.pi / np.linalg.norm(axis))).as_matrix()
    return np.eye(3)


def curves(values, tolerance):
    """Encode T×3 samples as linear XYZ curves with bounded axis-wise error.

    Values and tolerance use the same units. Keep final samples so playback
    and independent seeking agree at the right endpoint.
    """
    end = len(values) - 1
    output = []
    for axis in values.T:
        keep = {0, end}
        pending = [(0, end)]
        while pending:
            first, last = pending.pop()
            if last - first < 2:
                continue
            middle = axis[first + 1 : last]
            ramp = np.arange(1, last - first) / (last - first)
            error = abs(middle - (axis[first] + ramp * (axis[last] - axis[first])))
            worst = int(np.argmax(error))
            if error[worst] > tolerance:
                split = first + 1 + worst
                keep.add(split)
                pending.extend([(first, split), (split, last)])
        output.append({"keys": [[round(i / end, 7), round(float(axis[i]), 6)] for i in sorted(keep)]})
    return output


def retarget(motion, rig, fps, seed):
    """Return a finite, height-relative score for a rig exported by rig.ts.

    motion contains named SOMA-77 global matrices and positions in Y-up,
    +Z-forward metres, including model bind pivots. fps is the source samples
    per second. seed retains model provenance and does not randomize curves.
    """
    names = list(motion["joint_names"])
    source_bind = np.asarray(motion["bind_joints"], dtype=float)
    source_world = np.asarray(motion["global_rot_mats"], dtype=float)
    source_pose = np.asarray(motion["posed_joints"], dtype=float)
    count = len(source_world)
    height = float(rig["stature"])
    if (
        not 2 <= count <= 512 or fps <= 0 or not np.isfinite(fps)
        or not np.isfinite(height) or height <= 0 or len(names) != len(set(names))
        or source_bind.shape != (len(names), 3)
        or source_world.shape != (count, len(names), 3, 3)
        or source_pose.shape != (count, len(names), 3)
        or not all(np.isfinite(a).all() for a in (source_bind, source_world, source_pose))
    ):
        raise ValueError("Invalid SOMA motion, rig stature or sample rate")
    if not np.allclose(source_world @ source_world.swapaxes(-2, -1), np.eye(3), atol=1e-3) or not np.allclose(
        np.linalg.det(source_world), 1, atol=1e-3
    ):
        raise ValueError("SOMA joint rotations must be proper orthonormal matrices")

    joints = rig["joints"]
    target = {joint["id"]: i for i, joint in enumerate(joints)}
    rig_bind = np.asarray([joint["at"] for joint in joints], dtype=float)
    mapping = {row[1]: row for row in BODY}
    required = {row[1] for row in BODY} | {row[3] for row in BODY if row[3]}
    source = {label: i for i, label in enumerate(names)}
    if not required <= target.keys() or not {row[0] for row in BODY} <= source.keys():
        raise ValueError("Motion requires the SOMA body and the Scenurgy human bind joints")
    if len(target) != len(joints) or not np.isfinite(rig_bind).all():
        raise ValueError("Rig bind pivots must be unique and finite")

    world = []
    correction = []
    positions = []
    rotations = {}
    for index, item in enumerate(joints):
        parent = item["parent"]
        if (parent != -1 and not 0 <= parent < index) or (parent == -1) != (item["id"] == "hips"):
            raise ValueError("Human rig must be ordered parent-first with hips as its sole root")
        par = world[parent] if parent >= 0 else np.broadcast_to(np.eye(3), (count, 3, 3))
        basis = correction[parent] if parent >= 0 else np.eye(3)
        if row := mapping.get(item["id"]):
            name, joint, endpoint, tip = row
            if endpoint and tip:
                if endpoint not in source:
                    raise ValueError(f"Missing SOMA calibration joint {endpoint}")
                basis = align(rig_bind[target[tip]] - rig_bind[index], source_bind[source[endpoint]] - source_bind[source[name]])
            absolute = source_world[:, source[name]] @ basis
            # Local SDK bind orientation is identity; intermediate roll bones
            # inherit the parent frame, so they need no redundant keyed track.
            local = par.swapaxes(-2, -1) @ absolute
            angles = Rotation.from_matrix(local).as_euler("xyz")
            rotations[joint] = curves(np.unwrap(angles, axis=0), 0.005)
        else:
            absolute = par
        world.append(absolute)
        correction.append(basis)
        positions.append(
            positions[parent] + par @ (rig_bind[index] - rig_bind[parent]) if parent >= 0
            else np.broadcast_to(rig_bind[index], (count, 3))
        )

    source_hips = source_bind[source["Hips"]]
    source_feet = [source[s + "ToeBase"] for s in ("Left", "Right")]
    target_feet = [target[s + "Toes"] for s in ("left", "right")]
    source_reach = source_hips[1] - min(source_bind[source_feet, 1])
    target_reach = rig_bind[target["hips"], 1] - min(rig_bind[target_feet, 1])
    if min(source_reach, target_reach) < 1e-6:
        raise ValueError("Hips must be above both feet in the bind pose")
    ratio = target_reach / source_reach
    root = source_pose[:, source["Hips"]]
    move = (root - root[0]) * ratio
    # Toe clearance follows the source relative to its lowest contact. The
    # target FK provides the corresponding floor offset for its leg lengths.
    # These pivots are preview floor references, not mesh contact constraints.
    source_floor = source_pose[:, source_feet, 1].min(axis=1)
    target_floor = np.minimum(*(positions[i][:, 1] for i in target_feet))
    move[:, 1] = min(rig_bind[target_feet, 1]) + (source_floor - source_floor.min()) * ratio - target_floor
    return {
        "version": 1,
        "duration": round((count - 1) / fps, 6),
        "seed": seed,
        "tracks": [
            {"id": "kimodo-body", "kind": "pose", "rotations": rotations},
            {"id": "kimodo-travel", "kind": "root", "move": curves(move / height, 0.001), "relative": True, "hard": True},
        ],
    }


def main():
    """Read a named SOMA archive and exported rig, then write one portable JSON score."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("motion", type=Path)
    parser.add_argument("rig", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--fps", type=float, required=True)
    parser.add_argument("--seed", type=int, required=True)
    args = parser.parse_args()
    with np.load(args.motion, allow_pickle=False) as motion:
        request = retarget(motion, json.loads(args.rig.read_text(encoding="utf-8-sig")), args.fps, args.seed)
    args.output.write_text(json.dumps(request, separators=(",", ":"), allow_nan=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
