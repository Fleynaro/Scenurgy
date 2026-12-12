# Articulated motion in rig space

[Motion provider](../README.md) · [SDK rig](../../../packages/asset-sdk/rig.ts) · [Architecture §10.4](../../../docs/IMPLEMENTATION_PLAN.md#104-characters-animation-and-cameras)

The [entry point](index.ts) exposes deterministic numerical kernels used by the motion pack. These functions own no renderer, animation clock, actor state or world authority. Geometry, material slots, skinning and visual LOD remain with the rig provider. There is no mesh to simplify here.

## Frames and invariants

The SDK stores absolute bind landmarks in right-handed metres. Subtracting parent from child gives the local offset. Bind axes coincide. Positive X points towards the actor’s left, Y up and Z forward. [Rotation helpers](geometry.ts) use unit XYZW quaternions and active rotations on column vectors. Euler inputs are radians applied in XYZ order. A `multiply(parent, child)` result acts on the child first. The inverse of a unit rotation is its conjugate.

[Two-link IK](links.ts) accepts any two nonzero bind offsets, a maximum bend strictly between zero and π, a goal relative to the proximal pivot and a preferred bend direction. It clamps the target **radius** to the interval admitted by the hinge. It intersects two spheres at this radius, then transports the anatomical hinge axis to remove the otherwise unconstrained roll. A collinear pole chooses a deterministic perpendicular. Such a pole has no unique bend preference. Supply a pole away from the goal axis for smooth authored motion. Returned proximal rotation is absolute, distal rotation is relative. Only rotations change. The residual is radial error in metres. The constant-time kernel never uses geometry labels or preset IDs.

## What if?

A bent leg on a raised platform and a wrist following an offset handle can share the same distance and pole construction. Different limb lengths, bind orientations and translations only change inputs. An adjacent target inside the minimum bend radius must keep its residual. A new provider with compatible rest axes can supply its own bind offsets. This solves a local geometric problem and grants no semantic capability or gameplay success.

Run `npx vitest run tests/unit/motion-kinematics.test.ts` from the repository root. The [numerical tests](../../../tests/unit/motion-kinematics.test.ts) replay 128 independently constructed reaches through SDK transforms, including skewed rest bones and an off-origin parent. Further cases exercise collinear and opposed axes, bend signs, unreachable radii and the native angular convention.

## [Locomotion](gait.ts)

`compileGait(duration, controls)` builds midpoint integrals of signed speed (m/s), heading (radians from +Z towards +X), slope (rise per horizontal metre) and cadence (positive steps/s) over the entire window. Uniform intervals at 60 Hz are capped at 4096. Cost is linear in interval count on compilation. Each foot uses two binary searches at sample time, independent of elapsed time. Forward and reverse seeking use identical knots. Rapid key changes inside one interval may be undersampled.

The root follows the integrated route. Integer phase is the centre of stance, even on the left and odd on the right. Feet plant at fixed positions, widths and headings sampled by inverse cadence. An interval shorter than a half stride allows flight. Foot paths use a quintic swing and squared-sine clearance. Discrete treads rise by `stepHeight` metres every `stepDepth` horizontal metres, centred at integer multiples of depth. The root follows their average grade. Align speed divided by cadence to the tread depth to step on successive centres. A continuous slope can be superimposed. Terrain is an explicit profile, with no mesh raycasts.

Defaults are 1.2 m/s at 1.9 steps/s, 0.16 m between ankle centres, lift 0.085 m, stance 0.62 of a stride, arm swing 0.4 radians, no limp or load, level ground with a 0.35 m tread depth. Signed limp in [−1,1] shortens left support for positive values and right for negative values. Load in [0,1] adds crouch and lean while reducing arm swing. The support fraction is bounded internally to [0.05,0.95] after limp compensation. Walk and run share a continuous compression model. At the authored route boundaries foot anchors are clamped to the route endpoints.
