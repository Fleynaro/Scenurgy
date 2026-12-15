# Imperial AT-ST Walker

[Source, changes and noncommercial terms](NOTICE.md). The static exterior and the moving version share one licensed survey. There is no network request, runtime glTF loader or image dependency. Coating, wear, grip surfaces, instrument graphics and wall quilting are generated.

## In Models

- **Walk:** choose **Walk · source** in Animate and play or scrub. Only the original track is installed. Change the panel tints, seam contrast, finish and scale independently of motion. **Weathered walk** demonstrates the same gait with another set of finishes.
- **Parked:** use the live **Roof hatch** control. The measured front circular plate opens at its rear hinge. The rear ventilation grille remains fixed. The centered cutout, liner and climbing axis do not move with the lid.
- **Roof access:** with the initial hatch fraction at 1, scrub **Boarding** from the roof down the ladder into a seat. Reverse the slider to leave. Select **Right seat** or use a **Boarded** preset to change sides. Enable contextual framing so the gallery uses the authored camera. The **Crew compartment** preset looks over both seats.
- Stationary entry is deliberate. The Gallery cannot bind a mechanical hinge and a skinned rig to the same projection. The animated projection carries the cabin and recipe lid pose on the original head. Park before actuating the roof. This is a camera path and an embedding contract; it does not spawn a player avatar or register a game.

## Integration

`buildAtSt(patch, quality)` returns the normal Gallery model. `buildAtStInstance` also returns independent bind-space cabin contact triangles, an upward-facing ladder mouth, and left/right seat points. Transform them by joint 11 with the cabin in a moving host. The static contact surface excludes the lid. Use its current hinge transform and explicit access gate, not a second permanently closed roof collider.

```ts
const p = cabinControls.decode({ view: 1 });
const { createAtStAccess } = await atStAccess();
const passage = createAtStAccess(p, "left");
passage.hatch(1, 0);
const halfway = passage.move(0.5, 78); // feet, eyes and look vector
const seated = passage.move(1, 130);
passage.hatch(0, 131);
```

Ticks are absolute. Intermediate motion locks out lowering the lid. Both climbing and leaving require a fully open, stationary lid. The round 64.12 cm source cut leaves a 62.32 cm bore at the liner. The centred 38 × 28 cm checked corridor is for a tucked ladder posture, not an upright walking capsule. Dimensions scale with the walker.

## Geometry and controls

Right-handed frame in metres, +Y up and +Z forward. Set `scale` to scale the whole walker about the ground. The 3.24 × 3.26 drawing-unit liner tapers with the surveyed head; the transform and inverse-transpose normal transform are in `roof.ts`. The actual seat locations come from transformed `atStSeat` points, not unscaled drawing values.

| Keys | Meaning |
| --- | --- |
| view, hatch, boarding, rightSeat | Inspection projection, initial hinge travel, entry progress and seat selection. All fractions run 0–1. |
| stepCount, seatPitch, cushionLift, detailPitch | 6–9 ladder treads; seat separation, cushion top and wall stitch spacing in the tapered drawing. |
| hullTint, railTint, machineTint, seamStrength | Exterior panel, joint and recess colours; contrast of procedural tonal variation. |
| shellTint, trimTint, strutTint, jointTint, lightTint | Interior liner, consoles, structural alloy, cushions and indicator colours. |
| variation, wear, gloss, glow | Tonal range, surface scuffing, clear finish and instrument brightness. |
| lod | 0 near, 1 mid, 2 far. Geometry quality separately controls fine circular sections and fine trim. |

The 9 input meshes (27,694 triangles) are partitioned by rigid skin owner and semantic family. New cuts free the original circular cover and open the two existing vision slots. They are actual holes in the licensed shell, not surface treatments. Optical packing uses signed XYZ at 3,200 steps/m and signed normal components at 127 steps/unit. Distant welds never cross joint boundaries, and the head, roof opening and window rims retain their native contours. The liner's coarse contact stock comes from the same structural recipe at all levels; quilting, pleats, dials, screw heads and badges do not bulk out contacts.

## Authored motion

`(await atStSource()).originalWalk()` returns fresh copies of all 29 source LINEAR channels. Rotation and translation have independent, sometimes irregular clocks. No pose resampling, retiming, procedural leg solver or root-motion suppression is performed. `walkClip` re-expresses each local rotation as parent bind orientation × source rotation × inverse child bind orientation. Constant unit-quaternion factors preserve spherical interpolation. The four translation tracks become parent-rotated offsets relative to bind, in metres. The 27 original joints precede their children. The corresponding AnimationGroup runs for 2.1666667461395264 seconds.

## Reproduction

From repository root, only with the matching licensed original:

```sh
python3 tools/at-st/export.py /path/to/source.glb asset-packs/star-wars/vehicles/ground/at-st
npx vitest run tests/unit/at-st.test.ts tests/unit/gallery-rig.test.ts
```

The converter fails closed on other file hashes. It reads geometry, inverse bind matrices and animation streams only. The reviewed file's 3 embedded images are not exported. Generated survey files are immutable inputs, not hand-edited animation data.

## Native Gallery review

Chromium, Babylon Gallery renderer, HD, 1280 × 800, near LOD, high geometry. Images below are screenshots of this asset, not source maps, and are covered by the [asset notice](NOTICE.md).

![Original Walk, phase 0.135](hd.jpg)

![Original circular roof hatch open, rear grille stationary](hatch.jpg)

![Looking down the centred ladder shaft between both seats](ladder.jpg)

![Interior, both crew seats](cabin.jpg)
