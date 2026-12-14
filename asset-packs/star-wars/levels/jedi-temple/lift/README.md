# Jedi Temple · Council lift

## Live preview

Choose **Lower landing** or **Upper landing** in the destination selector.
The built through-car travels with its fitting and lights; the shaft and
both landing doors remain stationary and closed. Parked indicators are
neutral in this preview instead of showing a stale floor. **Stop** can
hold the car between floors. Enabling **Open only at parked car**
returns to static visual inspection. This is not yet a walkable connection,
moving collision rig, door interlock, or gameplay transporter.

## HD inspection

![Council lift entrance with gold inlay, door indicators and a separate landing control](../hd/jedi-temple-lift.jpg)

**Jedi Temple · Council lift** · LOD 0 · 8,730 triangles · 22 draw calls in this view.

[Capture settings](../hd-review.json) · [HD rendering notes](../README.md#hd-inspection)

<!-- End of HD inspection -->

[Temple modules](../README.md) · [Connected interior](../assembly/README.md) · [Builder](index.ts) · [Plan and settings](plan.ts)

![The lower landing with both pairs of open leaves and one parked cabin](lower.jpg)

Open **Models → Star Wars → Levels → Jedi Temple · Council lift**. The **Council lift** example parks the car below with closed leaves and exposes **Interact → Council lift**; **Reading gallery** parks it above in a shorter well with copper finishes; **Sealed tower** closes both stops. These are editable settings of one builder. The design uses the Temple material library; its measurements are design choices, not a claimed canonical blueprint.

**This is a static asset.** The car and doors do not animate. The call plates and status lights are visible components, not triggers. The occupied stop may open for walking into the cabin. Both landing leaves at the other stop remain solid, as do the opposite car doors. No walker can change floors here. See the [two assembled landings](../assembly/README.md#walking-the-levels).

![Cutaway of the shorter shaft in the Reading gallery preset](shaft.jpg)

[See the three rendered preset previews](presets.jpg).

## Build and attach

```ts
import { buildTempleLift } from "@scenurgy/star-wars-pack/levels/jedi-temple/lift";

const bank = await buildTempleLift(1, { rise: 15.5, landing: 2, openParked: true });
const { sockets, transfer, contact, complete } = bank;
```

Use metres, +Y up. With `d = depth / 2 + approach`, the two outward Levels passages are **lower** at (0, 0, −d), looking −Z, and **upper** at (0, rise, +d), looking +Z. The default 2.4 × 2.8 m rectangular passages fit the approach and Council threshold without scaling. Each goes to a different walkable component.

[Landings](lobby.ts), [shaft and through-car](well.ts) and [paired leaves, panels and indicators](fittings.ts) share dimensions from a single plan. Each stop in `transfer.stops` has a floor, mouth, parking flag, closure and receiver. Both receivers use the same bearing contract as the cabin plug. In the lift frame, the parked car floor is at the selected receiver, not at the outside passage. `transfer.mode` is `static`. The [assembly](../assembly/builder.ts) preserves these **module-local** descriptors together with the installed module ID. To locate a stop there, apply that module's pose once.

## Parameters

The [control domains](plan.ts) and [shared finish controls](../halls/controls.ts) contain defaults and limits.

| Controls                                                    | Purpose                                                                                                                        |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `width`, `depth`, `height`, `approach`                      | Overall width, shaft depth, lobby height and length of each landing.                                                           |
| `rise`, `pit`, `bands`                                      | Distance between stops, lower pit depth and trim courses.                                                                      |
| `portalWidth`, `portalHeight`                               | Outside passages, independent of the car door.                                                                                 |
| `doorWidth`, `doorHeight`, `landing`, `openParked`          | Door opening, parked level (1 lower, 2 upper) and permission to open that side only.                                           |
| `ribs`, `flutes`, `stripe`                                  | Cabin ceiling ribs, column fluting and floor stripe spacing.                                                                   |
| `wall`, `stone`, `trim`, `floor`, `inlay`, `gold`, `fabric` | Independent packed sRGB pigments.                                                                                              |
| `polish`, `grain`, `seed`                                   | Surface finish, mineral variation and reproducible pattern.                                                                    |
| `softLight`, `coolLight`, `emission`                        | Emissive fixture colours and strength. No light pool is painted onto masonry.                                                  |
| `cutaway`, `lod`                                            | Survey peel and visual detail. In the direct API the first argument chooses LOD 0, 1 or 2. Neither removes physical enclosure. |

The photograph uses the actual Models Babylon renderer in Chromium 134 / SwiftShader, 1536 × 864, studio intensity 1.35. For the same view use the first preset with `cutaway: false`, LOD 0, eye (0.71, 1.59, −5.82), target (−0.10, 1.76, −2.00), vertical FOV 1.06 radians. [Geometry checks](https://github.com/Fleynaro/Scenurgy/blob/f3a6da568a728ff39ef9c130d2c5a420919aa7a4/tests/integration/assets/jedi-temple-assembly.test.ts) compare optical faces, sill support and solid doors for all three examples at each detail level. [Walking checks](https://github.com/Fleynaro/Scenurgy/blob/f3a6da568a728ff39ef9c130d2c5a420919aa7a4/tests/integration/assets/jedi-temple-walk.test.ts) exercise both parking states with native contact.

**Docked doors in Models.** When the preview starts with the car parked
and its doors open, the **Docked doors** control slides its two cabin leaves
and the two mating landing leaves together. The vacant landing remains closed.
The separate closed-door travel preset does not offer an independent open
command along the shaft. Signed contact and the stationary builder stay intact.
