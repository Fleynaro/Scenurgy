# Invisible Hand · Escape pod hatch

![Invisible Hand · Escape pod hatch · Docked · Babylon HD, deck](hd.jpg)

The yellow rim follows the circular opening. The threshold projects beyond the door plane; its shadow should move independently of the luminous strip.

[Reproduce this view and compare LOD costs](../../README.md#native-gallery-review).

A circular, **openable** boarding hatch. Four physical panels retract into two shallow pockets **behind** the wall. Approach from +Z, up the steps supplied by the gallery, then crouch over the sill. The deck continues into an optional [separate cabin](./interior/README.md). This is a prop socket, not a standing-height Levels corridor port.

![Babylon gallery: docked, half stroke, boarding and wider bare socket](./examples.jpg)

These are four editable presets in Models → Props. The two yellow crescents, yellow-green lower light, top clevis and steel reveal follow the supplied escape-gallery references. Dimensions, four-leaf mechanism and unseen cabin are design choices; the pictures don't establish how the original door moved.

## Use and attachment

```ts
import {
  buildEscapePodHatch,
  buildEscapePodInterior,
  cabinZ,
  escapePodThreshold,
} from "@scenurgy/star-wars-pack/props/invisible-hand/escape-pod-hatch";

const door = buildEscapePodHatch(0, { diameter: 1.55, openFraction: 1, withCapsule: false });
const cabin = buildEscapePodInterior(0, { diameter: 1.55, depth: 2.2 });
// In the door frame, translate cabin by [0, 0, cabinZ]. No extra turn.
const sill = escapePodThreshold(1.55);
```

The single-asset shortcut is `buildEscapePodHatch(0, { openFraction: 1 })`. Don't place another cabin when `withCapsule` is true. The closed default is deliberate. Set any finite `openFraction` from 0 to 1 and rebuild both geometry and collision; use the **same** result's `meshes` and `contact`. The editor slider ticks every 0.01 but callers can supply intermediate values. There is no built-in timer, button binding, or automatic gameplay animation. The two slider stages translate at different rates. Every leaf keeps its part, finish and six contact-cell IDs, even when completely parked. A half-open door still blocks lateral rays. Neither hiding meshes nor swapping a global collision flag is sufficient.

Coordinates in metres. Origin = bore centre on the front wall plane, Y up, +Z to aisle. All port contracts are version 1, with 0.1 mm placement tolerance:

| Name  | Contract                           | Resolved centre and outward normal                                                       |
| ----- | ---------------------------------- | ---------------------------------------------------------------------------------------- |
| wall  | `star-wars:escapePod.wallMount`    | origin, −Z. Host needs an actual opening **D + 0.15** through 0.18 m of wall.            |
| crown | `star-wars:escapePod.crownMount`   | (0, D/2 + 0.525, 0.085), +Y. Optional overhead arm.                                      |
| rear  | `star-wars:escapePod.capsuleMount` | (0, 0, −0.30), −Z. Mate to the same-diameter cabin's +Z port when using a bare cassette. |

For a pitch calculation allow at least `1.5D + 0.10` for the hidden cassette. Seat the opening at least `D/2 + 0.345` above the floor. The sleeve occupies only the host's opening. The exposed face ends at Z=+0.20 at the front edge of the sill. For diameter D, the tread is at Y=0.10−D/2; its width is 90% of the circle's chord there. The upper keeper intrudes by 86 mm. At the 1.55 m default and a 1.12 m station centre the sill is **0.445 m above deck**, with **1.364 m** vertical space at the centreline; clearance decreases towards the sides. This is not a claim that a standing character fits. The collar and cabin have annular contact, and the rear bulkhead deliberately stops travel. The unindexed contact buffer is a tessellation of the actual oriented SDK boxes, not a solid reservation bounding box.

## Control reference

All dimensions are metres unless labelled. No style switch. The [cabin controls](./interior/README.md#controls) also apply to the combined builder.

| Control                                  | Default                            | Valid values / effect                                                                          |
| ---------------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------- |
| `diameter`                               | 1.55                               | 1.20–2.10, nominal inner diameter, not a clearance promise                                     |
| `openFraction`                           | 0                                  | 0 closed, 0.5 partial, 1 parked                                                                |
| `withCapsule`                            | true                               | Include the complete cabin, or keep a bare rear socket                                         |
| `lipWidth`, `collarProjection`           | 0.105, 0.104                       | 0.070–0.140 radial, 0.070–0.120 axial                                                          |
| `leafThickness`                          | 0.028                              | 0.018–0.040 in the two 50 mm-spaced travel planes                                              |
| `showMarker`                             | true                               | Lower light strip; the dark mounting rail persists                                             |
| `markerOffset`, `markerWidth`            | 0.290, 0.052                       | 0.240–0.290 from bore radius, 0.018–0.060 strip width                                          |
| `markerArc`, `markerEmission`            | 182°, 0.72                         | 90–210 degrees about bottom centre, 0–2 emissive multiplier for lower strip and keeper accents |
| `hingeWidth`                             | 0.27                               | 0.18–0.44 top clevis, no effect on mating origin                                               |
| `bracketCount`, `fastenerPairs`          | 3, 5                               | 1–5 lower straps; 0–10 pairs on the metal face                                                 |
| `skin`, `marker`, `indicator`, `standby` | #364958, #C9D82B, #6FDF7B, #E58C2E | Packed 24-bit RGB for moving leaves, illuminated arc, upper and lower status lenses            |
| `lod`                                    | near                               | Models selector near / mid / far, or 0 / 1 / 2 as the first function argument                  |

The lenses and marker emit through Babylon PBR materials. They do **not** allocate point lights or force post-processing bloom on the rest of a scene. Status lenses are styling, not a simulated safety system.

## Evidence

![Open hatch, near to far; front quarter, rear, looking through](./detail.jpg)

Actual Models-card builds, Babylon WebGL2 with software rendering, studio lighting, no grid. First row is Boarding at near / mid / far from (0.01, 0.15, 3.85), target (0, 0.10, 0), vertical FOV 0.71 rad. Second row checks the exposed cassette and the cabin behind it. The black rectangular backing sits behind the host wall in a complete gallery.

| Default combined geometry        |    Near |     Mid |     Far |
| -------------------------------- | ------: | ------: | ------: |
| Triangles                        |  10,956 |   5,012 |   2,036 |
| Vertices                         |  23,200 |  10,560 |   4,408 |
| Position, normal and index bytes | 622,536 | 283,512 | 118,008 |
| Material batches                 |       9 |       9 |       9 |

The default has 68 semantic parts including the root and 82 conservative contact boxes. Moving seam strips follow each leaf. Peripheral hardware and fine seams drop before the primary opening, its light arc and safety lenses. LOD changes do not change the physical recipe. [Focused tests](../../../../../tests/integration/assets/escape-pod-hatch.test.ts) trace the actual draws and the physical soup, including the partially blocked state, a non-tick fraction, multiple diameters, the step and the end wall. These desktop measurements do not establish a phone frame budget or a character-controller playtest.

**Models interactions.** The escape hatch has one retained stroke controlling all
four leaves and their attached seams. The collar, cassette and separate cabin do
not move. `openFraction` is the initial position, not a rebuild-on-change control.
The freestanding interior has no hatch interaction of its own.

![Native Models capture: closed and open on the same resident hatch](retained-gallery-hatch.jpg)
