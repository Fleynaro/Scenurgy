"""Offline compiler for the specifically licensed distributions in README.md.

This is not an importer for untrusted runtime uploads. Neither source mesh nor
source archive is contained in the outputs. Contact flags are donor landmarks,
not statements about the feet of any retargeted character.
"""
from __future__ import annotations

import argparse
import base64
from hashlib import sha256
import json
from pathlib import Path
from zipfile import ZipFile

import numpy as np

from sources import R, Skeleton, Track, bvh, gltf, order_roles

ROOT = Path(__file__).resolve().parents[2] / "asset-packs" / "animations-clips"
ACCAD = "accad"
UAL = "quaternius"
PINS = {
    ACCAD: ("accad-male1-bvh.zip", "1cd26aeac2ee7f20e3c0fe5082e633201bb136a714ae8f684a4f34c4421f4627"),
    UAL: ("quaternius-ual-standard.zip", "18ff1a7215f4852b320203e8aaf02a1578b5c8eef9027fbaedfcedc7b85a3ac2"),
}
GLB = "Animation Library[Standard]/Godot/AnimationLibrary_Godot_Standard.glb"
REFERENCE = "Male1_A1_Stand.bvh"

# Windows are original inclusive frames. Right-foot low-velocity contacts in
# each retained periodic gait set the common initial phase. Nonperiodic clips
# keep their recorded progress: no time warping or invented root trajectories.
ACCAD_CATALOG = [
    ("walk", "Walk", "locomotion", "loop", "B3", 107, 143),
    ("run", "Run", "locomotion", "loop", "C03", 12, 31),
    ("stand-captured", "Quiet stand", "idle", "once", "A1", 35, 140),
    ("look-around", "Look around", "acting", "once", "A4", 20, 173),
    ("pick-up-box", "Pick up box", "acting", "once", "A5", 0, 119),
    ("crouch-recover", "Crouch and stand", "acting", "once", "A7", 0, 159),
    ("crawl-short", "Crawl forward", "locomotion", "once", "A11", 34, 160),
    ("stand-to-walk", "Start walking", "transition", "once", "B1", 60, 119),
    ("walk-to-stand", "Stop walking", "transition", "once", "B2", 114, 195),
    ("walk-left", "Walking corner · left", "turn", "once", "B9", 111, 201),
    ("walk-right", "Walking corner · right", "turn", "once", "B12", 98, 187),
    ("walk-reverse", "Walking about-face", "turn", "once", "B15", 114, 224),
    ("start-running", "Start running", "transition", "once", "C01", 22, 82),
    ("stop-running", "Stop running", "transition", "once", "C02", 9, 97),
    ("run-to-walk", "Transition · run to walk", "transition", "once", "C04", 8, 77),
    ("walk-to-run", "Transition · walk to run", "transition", "once", "C05", 12, 72),
    ("run-left", "Running corner · left", "turn", "once", "C11", 0, 66),
    ("run-right", "Running corner · right", "turn", "once", "C14", 0, 67),
    ("run-reverse", "Running about-face", "turn", "once", "C17", 0, 90),
    ("running-leap", "Running leap and recovery", "air", "once", "C20", 16, 70),
    ("quick-step-left", "Quick step · left", "locomotion", "once", "C24", 11, 72),
    ("quick-step-right", "Quick step · right", "locomotion", "once", "C25", 13, 78),
]
UAL_CATALOG = [
    ("relaxed-idle", "Relaxed idle", "idle", "loop", "Idle_Loop"),
    ("formal-walk", "Formal walk", "locomotion", "loop", "Walk_Formal_Loop"),
    ("jog-stylized", "Light jog", "locomotion", "loop", "Jog_Fwd_Loop"),
    ("sprint-stylized", "Sprint", "locomotion", "loop", "Sprint_Loop"),
    ("crouch-walk", "Crouched walk", "locomotion", "loop", "Crouch_Fwd_Loop"),
    ("crouch-idle", "Crouched idle", "idle", "loop", "Crouch_Idle_Loop"),
    ("jump-start", "Jump takeoff", "air", "once", "Jump_Start"),
    ("jump-air", "Jump airborne hold", "air", "loop", "Jump_Loop"),
    ("jump-land", "Jump landing", "air", "once", "Jump_Land"),
    ("sit-enter", "Sit down", "acting", "once", "Sitting_Enter"),
    ("sit-idle", "Seated idle", "acting", "loop", "Sitting_Idle_Loop"),
    ("sit-exit", "Stand from seat", "acting", "once", "Sitting_Exit"),
    ("talk-standing", "Talk while standing", "acting", "loop", "Idle_Talking_Loop"),
    ("talk-seated", "Talk while seated", "acting", "loop", "Sitting_Talking_Loop"),
    ("kneel-work", "Kneel and work", "acting", "once", "Fixing_Kneeling"),
    ("interact", "Reach to interact", "acting", "once", "Interact"),
    ("dance", "Dance", "acting", "loop", "Dance_Loop"),
    ("swim", "Swim forward", "locomotion", "loop", "Swim_Fwd_Loop"),
    ("relaxed-stage-prop", "Fictional prop · hold", "performance", "loop", "Spell_Simple_Idle_Loop"),
    ("stage-prop-pulse", "Fictional prop · light pulse", "performance", "once", "Spell_Simple_Shoot"),
    ("stage-prop-enter", "Fictional prop · raise", "performance", "once", "Spell_Simple_Enter"),
    ("stage-prop-exit", "Fictional prop · lower", "performance", "once", "Spell_Simple_Exit"),
    ("tumble", "Stylized tumble", "performance", "once", "Roll_RM"),
]

CORE = ("hips", "spine", "lumbar", "chest", "neck", "head")
LIMBS = ("Shoulder", "UpperArm", "Forearm", "Hand", "Thigh", "Shin", "Foot", "Toes")
DIGITS = ("Thumb", "Index", "Middle", "Ring", "Little")
SIDES = ("left", "right")
MAPPING = {
    ACCAD: dict(zip(CORE, ("Hips", "ToSpine", "Spine", "Spine1", "Neck", "Head"), strict=True)),
    UAL: dict(zip(CORE, ("DEF-hips", "DEF-spine.001", "DEF-spine.002", "DEF-spine.003",
                        "DEF-neck", "DEF-head"), strict=True)),
}
for side in SIDES:
    side_initial = side[0].upper()
    for role, b, g in zip(LIMBS, ("Shoulder", "Arm", "ForeArm", "Hand", "UpLeg", "Leg", "Foot", "ToeBase"),
                          ("shoulder", "upper_arm", "forearm", "hand", "thigh", "shin", "foot", "toe"), strict=True):
        MAPPING[ACCAD][side+role] = side.title()+b
        MAPPING[UAL][side+role] = f"DEF-{g}.{side_initial}"
    for digit, name in zip(DIGITS, ("thumb", "f_index", "f_middle", "f_ring", "f_pinky"), strict=True):
        for i in (1, 2, 3):
            MAPPING[UAL][side+digit+str(i)] = f"DEF-{name}.{i:02}.{side_initial}"

def heading(s: Skeleton, t: Track) -> np.ndarray:
    # Both archives use right-handed coordinates but neither promises common
    # start orientation. The vector toward the left hip is canonical +X.
    lr = t.xyz[:, s.at(next(v["leftThigh"] for v in MAPPING.values() if v["leftThigh"] in s.names))]
    lr = lr - t.xyz[:, s.at(next(v["rightThigh"] for v in MAPPING.values() if v["rightThigh"] in s.names))]
    return -np.unwrap(np.arctan2(lr[:, 2], lr[:, 0]))

def direction_axes(source: str, s: Skeleton, aligned: np.ndarray) -> list[list[float] | None]:
    mapping = MAPPING[source]
    spine_child = "lumbar" if source == ACCAD else "spine"
    child = dict(zip(CORE, (spine_child, "lumbar", "chest", "neck", "head", None), strict=True))
    for side in SIDES:
        for limb_list in (LIMBS[:4], LIMBS[4:]):
            child.update({side+a: side+b for a, b in zip(limb_list, limb_list[1:])})
        for digit in DIGITS:
            for i in (1, 2):
                child[side+digit+str(i)] = side+digit+str(i+1)
        if source == UAL:
            child[side+"Hand"] = side+"Middle1"
    axes = []
    for role, bone in mapping.items():
        target = mapping.get(child.get(role, ""))
        if target is None and source == ACCAD and role.endswith(("Hand","Toes")):
            target = bone+"End"
        if target is None:
            axes.append(None)
            continue
        axis = aligned[s.at(target)] - aligned[s.at(bone)]
        length = np.linalg.norm(axis)
        if length < .005:
            raise ValueError(f"Degenerate rest direction: {source}/{role}")
        axes.append([round(float(x), 7) for x in axis / length])
    return axes

def reference(source: str, s: Skeleton, t: Track, frame: int):
    mapping = MAPPING[source]
    roles = list(mapping)
    inds = order_roles(s, mapping, roles)
    canonical = R.from_rotvec([0, -heading(s,t)[frame], 0])
    aligned = canonical.apply(t.xyz[frame])
    stature = float(aligned[s.at("HeadEnd"), 1]) if source == ACCAD else 1.75
    foot_rest = []
    for side in SIDES:
        foot_index = s.at(mapping[side+"Foot"])
        toes = mapping[side+"Toes"]
        toe_index = s.at(toes + "End" if source == ACCAD else toes)
        ankle, toe = t.xyz[frame, [foot_index, toe_index]]
        heel = ankle - .37*(toe - ankle)
        # The BVH includes no skin or heel channel. Calibrate a virtual rear
        # sole marker against the donor's own neutral forefoot floor; record
        # no physical contact claim about this inferred landmark.
        heel[1] = toe[1]
        foot_rest.append((R.from_quat(t.quat[frame, foot_index]).inv().apply(heel-ankle),
                          float(toe[1])))
    return {
        "roles": roles, "axes": direction_axes(source,s,aligned),
        "footRest": foot_rest,
        "stature": round(stature, 6),
        "hipsHeight": float(aligned[s.at(mapping["hips"]), 1]),
    }, (canonical * R.from_quat(t.quat[frame, inds])), inds

def encode(a: np.ndarray, scale: float) -> bytes:
    rounded = np.rint(a*scale)
    if not np.all(np.isfinite(rounded)) or np.max(np.abs(rounded)) > 32767:
        raise ValueError("Packed stream exceeds signed 16-bit range")
    return rounded.astype("<i2").tobytes()

def compile_clip(source, row, s, track, ref, neutral, inds, name, first, last):
    key, label, family, mode = row
    t = Track(track.time[first:last+1], track.xyz[first:last+1], track.quat[first:last+1])
    n, m = (len(t.time),len(inds))
    yaw = heading(s,t)
    canonical = R.from_rotvec([0,-np.median(yaw[:min(4,n)]),0])
    root = canonical.apply(t.xyz[:,inds[0],:] - t.xyz[0,inds[0],:])
    root[:,1] += t.xyz[0,inds[0],1] - ref["hipsHeight"]
    # FK was performed BEFORE basis conversion and channel selection. The
    # stored quaternions are world deltas against this donor's neutral pose,
    # not rotations around a different rig's local axes.
    donor = canonical * R.from_quat(t.quat[:,inds].reshape(-1,4))
    rotations = (donor * R.from_quat(np.tile(neutral.inv().as_quat(), (n,1)))).as_quat().reshape(n,m,4)
    for i in range(1,n):
        rotations[i] *= np.where(np.sum(rotations[i-1]*rotations[i],axis=-1) < 0,-1,1)[:, None]
    yaw_relative = yaw - np.median(yaw[:min(4,n)])
    root_yaw = np.column_stack((root,np.unwrap(yaw_relative)))
    # Captured source toe speed plus height is useful stance evidence. An
    # in-place authored cycle has no physical world trajectory, so we leave
    # it explicitly unqualified rather than marking all stationary feet.
    contacts = np.zeros(n,dtype=np.uint8)
    if source == ACCAD:
        for side_i, side in enumerate(SIDES):
            toe = t.xyz[:,s.at(MAPPING[source][side+"Toes"]+"End")]
            speed = np.linalg.norm(np.gradient(toe[:,(0,2)],t.time,axis=0),axis=1)
            floor = np.quantile(toe[:,1],.15)
            planted = (speed < .42) & (toe[:,1] < floor + .04)
            contacts |= planted.astype(np.uint8) << side_i
    # A softly windowed stance-eligibility signal is separate from the
    # stricter low-speed contact hints. This covers the captured landing
    # compression even while the toe is rolling; it stays zero in flight.
    sole_weights = np.zeros((n,2), dtype=np.uint8)
    if key not in ("swim","tumble","crawl-short","jump-air"):
        for i,side in enumerate(SIDES):
            foot_index = s.at(MAPPING[source][side+"Foot"])
            toe_name = MAPPING[source][side+"Toes"]
            toe_index = s.at(toe_name + "End" if source == ACCAD else toe_name)
            heel_local, donor_toe_y = ref["footRest"][i]
            heel = t.xyz[:,foot_index] + R.from_quat(t.quat[:,foot_index]).apply(heel_local)
            floor = 0 if source == ACCAD else donor_toe_y
            height = np.minimum(t.xyz[:,toe_index,1],heel[:,1]) - floor
            frac = np.clip((.085-height)/.06,0,1)
            sole_weights[:,i] = np.rint(frac*frac*(3-2*frac)*255).astype(np.uint8)
    packed = encode(rotations,32767) + encode(root_yaw[:,:3],1000) + encode(root_yaw[:,3],4096) + contacts.tobytes() + sole_weights.tobytes()
    desc = {
        "id": key, "label": label, "family": family, "mode": mode, "source": source,
        "member": name, "frames": n, "first": first, "last": last,
        "seconds": round(float(t.time[-1]-t.time[0]),8),
        "path": [round(float(x),4) for x in root[-1]-root[0]],
        "turnDegrees": round(float(np.rad2deg(yaw_relative[-1])),2),
        "contactSource": "captured-toe" if source == ACCAD else "none",
        "phase": "right-contact" if key in ("walk","run") else "authored",
    }
    return desc, base64.b64encode(packed).decode("ascii")

def ensure(path: Path, content: str, check: bool) -> None:
    if check:
        if path.read_text(encoding="utf8") != content:
            raise ValueError(f"Generated asset mismatch: {path}")
    else:
        path.write_text(content,encoding="utf8")

def main():
    p = argparse.ArgumentParser()
    p.add_argument("source_directory",type=Path)
    p.add_argument("--output",type=Path,default=ROOT)
    p.add_argument("--check",action="store_true")
    args = p.parse_args()
    outputs, definitions, audit = {}, {}, []
    for source, (file, digest) in PINS.items():
        path = args.source_directory / file
        if sha256(path.read_bytes()).hexdigest() != digest:
            raise ValueError(f"Pinned source hash mismatch: {file}")
        rows = {}
        with ZipFile(path) as archive:
            if source == ACCAD:
                scene, neutral = bvh(archive.read(REFERENCE))
                definition, q, inds = reference(source,scene,neutral,len(neutral.time)//2)
                for key,label,family,mode,code,first,last in ACCAD_CATALOG:
                    name, = (n for n in archive.namelist() if n.startswith(f"Male1_{code}_"))
                    s, t = bvh(archive.read(name))
                    if s.names != scene.names or s.parents != scene.parents or last >= len(t.time):
                        raise ValueError(f"Unexpected BVH hierarchy/clip window: {name}")
                    desc, rows[key] = compile_clip(source,(key,label,family,mode),s,t,definition,q,inds,name,first,last)
                    audit.append(desc)
            else:
                s,names,load = gltf(archive.read(GLB))
                definition,q,inds = reference(source,s,load("A_TPose"),0)
                for key,label,family,mode,name in UAL_CATALOG:
                    if name not in names:
                        raise ValueError(f"Expected author animation: {name}")
                    t = load(name)
                    desc, rows[key] = compile_clip(source,(key,label,family,mode),s,t,definition,q,inds,name,0,len(t.time)-1)
                    audit.append(desc)
        definitions[source] = {k:v for k,v in definition.items() if k not in ("hipsHeight","footRest")}
        outputs[source] = rows
    if len({row["id"] for row in audit}) != len(audit):
        raise ValueError("Duplicate catalog ID")
    banner = "// Generated deterministically by tools/imported-motion/normalize.py; see README.md.\n"
    metadata = ("// prettier-ignore\nexport const clipCatalog = "+json.dumps(audit,indent=2,ensure_ascii=False)
                +" as const;\n\n// prettier-ignore\nexport const donors = "+json.dumps(definitions,indent=2)
                +" as const;\n")
    ensure(args.output/"catalog.generated.ts",banner+metadata,args.check)
    for source,pack in outputs.items():
        rows = "".join(f'  "{key}": "{data}",\n' for key,data in pack.items())
        ensure(args.output/f"{source}.generated.ts",banner+
               "const samples: Readonly<Record<string, string>> = {\n"+rows+"};\nexport default samples;\n",args.check)
    print(f"{'Verified' if args.check else 'Compiled'} {len(audit)} clips, {sum(row['frames'] for row in audit)} frames from 2 pinned sources")

if __name__ == "__main__":
    main()
