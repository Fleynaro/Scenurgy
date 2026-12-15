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

The root follows the integrated route. Integer phase is the centre of stance, even on the left and odd on the right. Feet plant at fixed positions, widths and headings sampled by inverse cadence. An interval shorter than a half stride allows flight. Foot paths use a delayed quintic on forward strides, retaining symmetric recovery and squared-sine clearance on stairs and in reverse. Discrete treads rise by `stepHeight` metres every `stepDepth` horizontal metres, centred at integer multiples of depth. The root follows their average grade. Align speed divided by cadence to the tread depth to step on successive centres. A continuous slope can be superimposed. Terrain is an explicit profile, with no mesh raycasts.

Defaults are 1.2 m/s at 1.9 steps/s, 0.16 m between ankle centres, lift 0.155 m, stance 0.51 of a stride, arm swing 0.135 radians, no limp or load, level ground with a 0.35 m tread depth. Signed limp in [−1,1] shortens left support for positive values and right for negative values. Load in [0,1] adds crouch and lean while reducing arm swing. The support fraction is bounded internally to [0.05,0.95] after limp compensation. Walk and run share a continuous compression model. At the authored route boundaries foot anchors are clamped to the route endpoints.

### Calibrating level walking and running

The source of the measurements is the [CMU Graphics Lab Motion Capture Database, subject 35](https://mocap.cs.cmu.edu/search.php?subjectnumber=35). The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. See [CMU's use terms](https://mocap.cs.cmu.edu/) and [capture and unit notes](https://mocap.cs.cmu.edu/info.php). Do not distribute or resell motion files with this tool. Neither the originals nor a converted sequence is needed by the game.

[Offline analysis](../../../tools/gait-reference.py) uses one ASF and three AMC files. It verifies SHA-256, walks the parent graph, composes each bone's axis basis × ordered DOF rotation × inverse basis, then applies the offset. CMU units are scaled by `0.0254 / 0.45` metres, time by 120 Hz. The knee is the **end** of the femur, not its origin. The ankle is the end of the tibia. Project horizontal travel onto +Z, subtract the mean of the two hip pivots from each limb position, and measure bend between the actual link vectors. Divide distances by hip-to-knee plus knee-to-ankle length to compare different bodies.

- Fit: 35_06 walk, zero-based left midstance to midstance 137→272 (1.190 m/s, 1.778 steps/s); 35_17 jog, 39→129 (3.174 m/s, 2.667 steps/s). The step is 0.767 / 1.363 leg lengths. The recovering knee leads the ankle; peak ankle lift is 17.8 / 26.9 cm. Elbow bend spans 15–31° walking but 99–119° jogging. The pelvis rises over the supporting leg while walking, but compresses after contact while running.
- Check: next 35_06 cycle 272→409 and separate 35_18 jog 37→130. These are **not** additional subjects. There is no claim of biomechanical accuracy on other motion styles, stairs, grades or sprints.
- [Procedural fit](gait.ts): use the two carrier phases for pelvic transfer and arm lag, a delayed monotone swing, early ankle lift and a toe-clearance bound. A pinned ankle (`stance` 0.51 / 0.16) is only the flat part, not the full time in contact: at push-off and landing the heel or toe can still be near the ground. Contact here is a kinematic estimate, not a force-plate measurement. On the level launch skin, at 64 samples including half-keys, both shoes cleared 1 cm for 0% of the walking cycle and 44% of the running cycle. Maximum observed floor penetration was under 2 mm.
- [Cycle compilation](cycle.ts) runs ordinary procedural IK over the middle of three strides, removing only route travel. Gallery uses 32 keys and a repeated endpoint. City uses 32 keys on its clip-free palette, with a bounded step extension to accommodate its 1.65 / 5.4 m/s speeds. Advance a single phase by **actual horizontal travel this tick** divided by current stride length, not by wall time or by re-timing cumulative past travel when Shift changes. Blend poses at the same phase. The base loops do not parse capture data or run IK at playback. A host may layer a separate fixed-tick contact pass on top of the sampled pose. Arbitrary authored routes still use the live solver, not a loop.

#### Reproduction

Save the original `35.asf`, `35_06.amc`, `35_17.amc` and `35_18.amc` from the [subject directory](http://mocap.cs.cmu.edu/subjects/35/) outside the checkout, preserving line endings. From the repository root with dev dependencies, Python 3, NumPy and SciPy:

```sh
npx vite-node tools/gait-probe.ts > /tmp/gait-probe.json
python tools/gait-reference.py /path/to/35 /tmp/gait-probe.json
npx vitest run tests/integration/assets/gait-calibration.test.ts tests/unit/motion-kinematics.test.ts tests/unit/city-walk.test.ts tests/unit/city-boarding.test.ts
```

The Python command also works with just the input folder. The optional [FK probe](../../../tools/gait-probe.ts) compares 64 equal phases, aligned to left midstance on the 1.74 m launch performer, using actual gallery tracks and the City pose sampler. Original Gallery started at foot strike: align by 19/64 (walk) or 12/64 (run); all other paths start at midstance. These are **phase-normalised trajectory** comparisons at the donor's leg length, not measurements of travel speed. Values are RMS errors, old → calibrated:

| Reference   | Gallery ankle Z (cm) | City ankle Z (cm) | Gallery knee (°) | City knee (°) |
| ----------- | -------------------: | ----------------: | ---------------: | ------------: |
| Walk, fit   |           14.0 → 3.5 |        18.5 → 5.5 |       10.8 → 8.0 |    20.3 → 7.2 |
| Jog, fit    |           21.6 → 2.3 |        35.0 → 6.3 |      24.8 → 12.2 |    23.0 → 8.9 |
| Walk, check |           15.6 → 3.6 |        19.0 → 4.9 |       11.8 → 8.6 |    21.0 → 7.9 |
| Jog, check  |           23.5 → 2.4 |        35.5 → 4.7 |      25.1 → 13.5 |   23.5 → 10.3 |

Not every component improved. On held-out walking, Gallery vertical wrist error rose from 12.4 to 14.1 cm and the pelvis bob error from 0.7 to 1.7 cm, though the wrist's fore-aft error fell from 13.2 to 4.3 cm. Keep the actor's own limb lengths rather than extending joints to force agreement. [Regression tests](../../../tests/integration/assets/gait-calibration.test.ts) check skinned floor contact, plant drift, cycle retiming, rig scale, and continuous reversal without downloading anything.

## Coupled pose evaluation

Create one [Kinematics](solver.ts) per bound [skeleton](skeleton.ts). A call to `solve` accepts [numerically sampled controls](input.ts). This synchronous workspace has one owner and reuses mutable joint slots. Every call clears all slots. Immutable tuples retained by a prior frame continue to describe that frame. A caller can sample any time in any order, with no warm-up step or retained impulses. Seeds and interpolation of control signals are owned by the upstream provider.

1. Sort weaker layers first by hardness and priority. Ties preserve declaration order. Compose the root translation in metres and the root turn about the pelvic pivot. The actor frame starts on the ground and follows this trajectory including heading and mean terrain elevation. Lateral sway, knee compensation and spinal rotations stay outside that frame.
2. Convert pose controls to local rotations. Apply masks before blending, using shortest-arc interpolation for overrides and local products for additive layers. The [anatomical table](skeleton.ts) describes the direct channel bounds and proxy radii. Missing auxiliary spine joints do not break the neck or root. Pose limits are approximate adult ranges. They are no guarantee of comfort for arbitrary combined rotations.
3. Resolve [references](references.ts) in world, actor, joint or prop coordinates. Relative offsets scale by rig stature. Older rigs use their highest rest landmark as a scale estimate. Nested props use memoized rigid transforms. Missing or cyclic dependencies produce diagnostics. Resolution stops after 128 nested references.
4. Recruit the clavicles for high or extended reaches. Limit pelvis height against the actual distances to the two ankle pivots, leaving 2 mm of reach for authored ankle targets or 1.2% of leg length during gait. The correction is capped at 14% of height. A compact quadratic blend of the two leg bounds leaves the feet reachable while rounding the change of active support. This matters near extension where a tiny length change produces a large knee angle change. Gaze distributes the desired yaw and pitch over available cervical joints and adds the remaining horizontal and vertical eye motion to supported ARKit controls. Gaze marker errors are angular residuals in radians.
5. Solve limb constraints after free movement. A reach addresses a distal pivot and its two direct ancestors. Its pole is in actor axes. An optional turn is an absolute orientation in the target frame. With no turn, hands keep local rotation and ankles level against the stage. Recompute all world pivots and read joint-attached props from that final hierarchy. Reach residuals are measured world-space distances in metres. A contact becomes active only below 3 mm error. Incompatible hard targets and unachieved full-weight goals have explicit diagnostics.

A pose layer checks its own channels and the resulting local rotation after mixing. Recover XYZ angles from the quaternion product in the chart closest to the expected channels. This keeps a pair of bends beyond a half-turn on the correct side of the hinge. At a yaw singularity retain the reference roll. Rebuild the quaternion only when a bound clips it, with a `joint-limit` diagnostic for the contributing layer. The separate limb solver constrains geometric bend and can supersede a free local pose.

A hard full-weight pose locks each unmasked local rotation. A two-link reach cannot run if either proximal rotation is locked, unless a hard reach has higher priority. A locked wrist still allows a positional solve. An incompatible requested turn then loses its contact and reports a conflict. Locked shoulders do not take part in reach assistance, and automatic wrist roll preserves locked hands and forearms. A gaze can still use the eyes if a head rotation is locked. Every new sample resets these locks, including when seeking backwards.

FK complexity is linear in palette size per pass. Reach and gaze counts, hierarchy sizes and profile knots are bounded by the input contracts. The synthetic tests cover three different body proportions over 210 solved frames and compare all parent distances against rest. Additional probes check independent changes to nested handles, full-pose seek replay, visual attachment placement, gaze channels and contradictory goals. This module does not perform collision queries against authoritative World geometry, make a feasibility proof, or govern the success of a semantic action.

## [Weight transfer](balance.ts) and [axial skin correction](twist.ts)

At static contacts, form sole rectangles from the measured ankle height and ball offset. Their projected XZ convex hull gives the inspector a wound support polygon with the original corner elevations. A nearest-edge projection can shift the pelvis towards the hull by up to 7% of stature before leg IK. A hard root prevents this correction and the vertical reach adjustment. Residual imbalance greater than 2 cm is reported during upright stance. A low pelvis can have a different support model, so the correction tapers out below 90% of standing height at the hips and reaches zero at 70%. During a landing, decreasing clearance anticipates the incoming foot before load transfer. Only established contacts count towards the displayed area. Gait has phase-dependent weight transfer and skips the static test. Centre of mass is an estimate from relative link masses. This estimate omits external forces, trunk inertia, weight borne through a seat or a hand, individual differences in mass distribution and carried objects.

The hand’s axial rotation can be redistributed into the forearm about its actual bind axis by up to 1.4 radians per side. Inverse compensation at the wrist preserves its world transform, including grip orientation. Where a rig supplies roll leaves, each receives half of the opposite shaft twist. This keeps skin movement independent from hinge placement. The correction tapers to zero near a half-turn, where taking a fixed fraction of the shortest twist would otherwise reverse sign at the angular branch cut. The tests verify signed twist with a separate projection, the final attachment transform, one-foot support, and a pinned root that cannot recover its balance.

## [Clearance](clearance.ts)

A reach samples its end and hinge against the head, a narrow trunk capsule for arm clearance, and explicitly solid preview proxies. The solver projects a free endpoint away from the deepest overlap for up to three iterations. A second bounded loop rotates the pole around the reach direction. It projects the contact response onto the elbow or knee circle tangent and accepts only improvements, keeping the endpoint fixed. A requested contact or hard endpoint retains its target. Remaining penetrations greater than 2 mm produce a diagnostic. A hard authored pole prevents swivel correction. Markers always refer to the author’s request, including when clearance displaces a soft goal.

Oriented box and circular cylinder queries use closest points on the expanded volumes. Ellipsoid and elliptical cylinder profiles use enclosing circular bounds. The ring approximation retains a central hole. A cup uses its main cylinder and omits its handle. An actor uses a standing box. The checks sample pivots of constrained links only. They cannot certify continuous motion, every finger, clothing clearance, whole-mesh intersection, friction or an external collider snapshot. Runtime scales with solid count times the bounded number of hinge and effector probes. Tests compare a rotated box with its visual-only counterpart and distinguish soft torso avoidance from an impossible pinned contact.

## [Spatial dependencies](dependencies.ts)

A reach or gaze can read a prop carried by another limb. Resolve each reference to its carrying bone and walk the ancestors for relevant writers, including when the named point is a finger or a nested attachment. A stable topological traversal solves those writers first and keeps same-effector layers in precedence order. Re-evaluate follower transforms immediately before solving and measure the final contact after all FK and roll corrections. Independent world and actor targets skip this dependency traversal.

Previously the opposite wrist could report success against the carrier’s earlier FK transform when the follower was declared first. The regression puts two nested grips and the gaze before their driving wrist, reverses the declarations and compares actual joints and eyes. Mutual followers have no independent reference in this solver. They receive `dependency-cycle` diagnostics and cannot claim a contact. Model a closed grip by supplying an independent object trajectory or a single driving hand with additional followers.

## Mounted occupants

[compileSeatedContact](seated.ts) takes a human palette, measured crown and a seat expressed in the mount’s frame. Apply the returned origin and uniform size once, then sample with absolute signed steering. The two-link solver fits the footwell, keeps both soles level, and targets the wheel’s tilted circular rim at the roots of the curled fingers. The hand-over-hand path starts with both palms fixed to the rim, then alternates a lifted reach over the other wrist with a shorter return across the hub. The releasing fingers open and close with two grip layers. Elbow poles diverge before the forearms cross. The unwrapped column angle is the clock: reversing or replaying a command gives the same pose, including a partially released hand if stopped mid-transfer. For a reachable wheel at least one hand stays on the rim and both grip at the end stops. A custom wheel beyond either arm’s reach does not count as a grip. The maximum arm residual is in metres; this is not full finger collision, an entry/exit animation or force feedback. A passenger needs only one sample. [Integration checks](../../../tests/integration/assets/drive-occupants.test.ts) use real skins and a native scene.

### Column contact and anatomical limits

[Grip reach](grip.ts) is a two-pass arm solver for a point at the middle
knuckle. A tilted wheel asks for an orientation, not a hard wrist rotation.
First estimate the forearm with the hand straight. Define the wrist’s local
axes from elbow, wrist and knuckle row. Project the request into those axes,
share roll with the measured forearm and optional midpoint roll bone, and
solve to the sum of the forearm and the limited palm offsets. This avoids
sliding the selected knuckle merely because the wrist flexes. The collar
can contribute up to 0.25 radians of protraction. Wrist flexion, deviation
and forearm twist are limited to 0.65, 0.32 and 1.4 radians respectively.
Elbow flexion is bounded to 0.085–2.57 radians and humeral elevation to 2.18.
These are tunable animation envelopes, not medical data. When a preferred
elbow is too high, choose an admissible point on the **same** reach circle.
Lowering a solved shoulder after IK otherwise displaces its knuckles from
a perfectly reachable rim.

The absolute steering input still drives the native column and regrip clock.
Each sampled wheel hand reports the actual knuckle residual (vehicle metres),
finger opening and whether the grip is held. Infeasible targets release
without stretching a limb and can reclose as reach returns. An infeasible
hand retreats towards its own lap; the other hand remains on its normal
wheel path if feasible. Free fingers follow the same blend as a planned
handover. A retreat passes through the same bounded arm solver; its error
still refers to the original wheel request, not the easier resting point. A planned transfer can have
zero target error while off the rim. The passenger and handlebar paths
do not claim steering-wheel contacts.

Run the [anatomical sweep](../../../tests/integration/assets/steering-anatomy.test.ts)
alongside the Babylon drive-occupant, heavy-drive and VAZ integration suites.
