# Invisible Hand · Forward Command Bridge

[Ship interiors](../../README.md) · [Bridge shell](../README.md) · [Standalone fittings](../../../../props/invisible-hand/command-bridge-fittings/README.md)

## Babylon HD inspection

![Forward bridge, assembled crew stations and raised deck](../../../review/hand-command-bridge.jpg)

1536 × 864 · [Camera and preset](../../../review.json) · [Lighting, materials and measured costs](../../../review/README.md)

Open **Models → Star Wars → Levels → Invisible Hand · Forward Command Bridge**, or
`/models.html?model=star-wars%2Finvisible-hand-command-bridge`.

This is the forward room where the Jedi confront General Grievous, not the observation room used for
the earlier duel. See Lucasfilm's [film excerpt](https://www.starwars.com/video/grievous-meets-anakin)
and [set construction gallery](https://www.starwars.com/revenge-of-the-sith-behind-the-scenes).
Architectural dimensions and desk placements are adjustable interpretations of the references.

![Lower watch floor looking up the ramp to the command chair](ramp.jpg)

![Angled watch stations, glazed perimeter, underlighting and the raised aft landing](stations.jpg)

[Forward visor](forward.jpg) · [Closed aft bulkhead](aft.jpg) · [Cutaway with corridor](survey.jpg)

## Presets and parameters

- **Episode III · Crew stations.** Four angled console banks on two levels, a raised chair facing the bow and four suspended displays. Looking aft from the bow reveals the ascent.
- **Ship survey · Open access.** Exposes the layout and the real transfer corridor joint. Hiding roof and glass is visual only and never removes their backing or colliders.
- **Cold bridge · Sealed aft door.** Fewer banks, dimmed screens and a physical closed door. Sealing excludes both the public passage and the optional corridor.

`buildCommandBridgeScene(lod, edits)` combines the shell and [independent fittings](../../../../props/invisible-hand/command-bridge-fittings/README.md). In ship coordinates, +Z points toward the bow and Y up. For example:

```ts
const watch = await buildCommandBridgeScene(0, {
  shell: { rise: 1.2, rampWidth: 3.1, rampRun: 3.4 },
  layout: { rows: 2, aisleWidth: 2.1 },
  upperReturn: true,
  approach: {},
});
```

- `shell.rise` lowers the forward floor below the aft threshold. Default: 0.86 m. The outside `aft` socket stays at Y = 0. `landing` measures aft wall to crest (7.6 m); the 1.8 m wide central incline descends 2.7 m in plan from Z = −1.4 to +1.3. `rampTreads` controls surface detailing. Set `rise: 0` to flatten the deck. Older saved gallery controls restore the flat deck without turning the upper stations.
- `layout` sets rows per side, aft clearance, aisle width, wall setback, bank yaw (radians in code, degrees in Models), overhead displays and command station. `upperReturn` reverses upper banks independently of the chair. `terminals` controls the paired seats and terminals.
- `console`, `terminal`, `seat`, `chair` and `pendant` accept their own fitting parameters. `wingWidth` and `wingTurn` (degrees) control the independent console wings joined at opposed rail ports. Zero turn omits wings. See [gallery ranges and presets](gallery.ts) and [deck controls](../controls.ts).
- `approach: {}` mates one native transfer segment. It does not infer a connection to another room.

On the raised deck, the planner packs paired rows away from the riser using the rotated station envelope, including the mitred wings. It reserves a turning strip at the crest and 1.1 m bypasses beside the chair. A mount must match its port, height, orientation and physical backing; its four transformed corners must be supported on the same level. The default layout has 11 upper, 10 lower and four ceiling attachments. If a request cannot fit, the builder rejects it rather than deleting furniture or placing it on a slope. Reduce width, yaw, wing size or row count, or increase the hull dimensions.

## Rendering and inspection

The same deck grain and cabinet finishes are used regardless of console pose, colour or power. Emission belongs to the diffuser panels. At LOD 2 the grain map drops out. [Material checks](../../../../../../tests/integration/assets/star-wars-unlit-surfaces.test.ts) compare actual texture and vertex bytes as well as contact and mounts. The default scene without a corridor measured 31,456 / 18,492 / 8,794 visual triangles at LOD 0/1/2 with 3,844 contact triangles at every level.

The images use the Babylon.js Models viewer with studio lighting at intensity 1, no grid or auto-rotation, 1440 × 810. These camera positions are ship-local metres; vertical field of view is in radians.

| Capture  | Preset and changes                          | Eye → target                        | FOV  |
| -------- | ------------------------------------------- | ----------------------------------- | ---- |
| Ramp     | Crew stations                               | (0, 1.3, 7) → (0, 1, −2)            | 0.93 |
| Stations | Crew stations, sealed, yaw 12°, drop 2.03 m | (7.7, 1.7, 8.35) → (2.8, 0.7, −0.6) | 0.87 |
| Forward  | Crew stations                               | (1.5, 1.94, −7.7) → (2, 0.95, 3.5)  | 1.0  |
| Aft      | Cold bridge                                 | (2.52, 1.17, 4.6) → (0, 1.12, −4.7) | 0.86 |
| Survey   | Ship survey, LOD 1                          | (14, 22, 18) → (0, 0, −2.1)         | 0.90 |
