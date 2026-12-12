# Articulated motion in rig space

[Motion provider](../README.md) · [SDK rig](../../../packages/asset-sdk/rig.ts) · [Architecture §10.4](../../../docs/IMPLEMENTATION_PLAN.md#104-characters-animation-and-cameras)

The [entry point](index.ts) exposes deterministic numerical kernels used by the motion pack. These functions own no renderer, animation clock, actor state or world authority. Geometry, material slots, skinning and visual LOD remain with the rig provider. There is no mesh to simplify here.

## Frames and invariants

The SDK stores absolute bind landmarks in right-handed metres. Subtracting parent from child gives the local offset. Bind axes coincide. Positive X points towards the actor’s left, Y up and Z forward. [Rotation helpers](geometry.ts) use unit XYZW quaternions and active rotations on column vectors. Euler inputs are radians applied in XYZ order. A `multiply(parent, child)` result acts on the child first. The inverse of a unit rotation is its conjugate.

[Two-link IK](links.ts) accepts any two nonzero bind offsets, a maximum bend strictly between zero and π, a goal relative to the proximal pivot and a preferred bend direction. It clamps the target **radius** to the interval admitted by the hinge. It intersects two spheres at this radius, then transports the anatomical hinge axis to remove the otherwise unconstrained roll. A collinear pole chooses a deterministic perpendicular. Such a pole has no unique bend preference. Supply a pole away from the goal axis for smooth authored motion. Returned proximal rotation is absolute, distal rotation is relative. Only rotations change. The residual is radial error in metres. The constant-time kernel never uses geometry labels or preset IDs.

## What if?

A bent leg on a raised platform and a wrist following an offset handle can share the same distance and pole construction. Different limb lengths, bind orientations and translations only change inputs. An adjacent target inside the minimum bend radius must keep its residual. A new provider with compatible rest axes can supply its own bind offsets. This solves a local geometric problem and grants no semantic capability or gameplay success.

Run `npx vitest run tests/unit/motion-kinematics.test.ts` from the repository root. The [numerical tests](../../../tests/unit/motion-kinematics.test.ts) replay 128 independently constructed reaches through SDK transforms, including skewed rest bones and an off-origin parent. Further cases exercise collinear and opposed axes, bend signs, unreachable radii and the native angular convention.
