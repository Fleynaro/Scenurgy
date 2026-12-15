# HMP droid gunship

Choose **Models → Star Wars → HMP droid gunship**, or select the same
`star-wars/hmp-droid-gunship` entry in SpaceSim. The head belongs to the
droid: there is no windshield, cockpit, seat or hidden pilot. Models and
SpaceSim load the same drawing, not a second flight-only mesh.

## Shape references

- [Lucasfilm: Droid Gunship](https://www.starwars.com/databank/droid-gunship)
  for the design identity and stock scale. The neutral drawing targets
  12.46 m overall length and a 9.75 m central saucer. The outer folded
  leaves are not part of that diameter.
- The three supplied reference views guided the silver-blue paint breaks,
  recessed crossed hub, notched shoulders, swept eyebrows and two staggered
  lower rows. The orthographic sheet is not to the same scale as the official
  dimensions: the nose reach is fitted to the stock length. The side and
  underside details are interpretations, not a scan of a production asset.
  No reference pixels, third-party model or film textures ship in the kit.

## Inspect and vary

Four presets are editable starting points. Change the crown rise, lateral
stretch, cheek volume, crease width, grille, trim and repair seed independently.
The underside accepts zero to seven ornamental pods per side. These are
visible scenery, not a separate simulation. Try **Offline** to see the
underside clear and to bring the eye slits and rear apertures up from zero
on their independent dimmers.

In Models select an outrigger to unfold it; the attached blaster props
follow the leaf. The chin, cheek pairs and outer accents have independent
turn, lift and spring-return presentation poses. SpaceSim exposes all
lights, chin, cheeks and outer banks. Its arcade streaks originate from the
visible tips. The profile describes a fictional craft, not a physical system.

The **distance** choice changes the sampling rate and drops secondary
appliqués; **geometry quality** refines curved skins at Near without
changing the drawing's owner IDs, contact survey or saved parameters.
**Material quality** uses the pack-wide inspection pipeline. A single
transfer batch per occupied finish retains semantic subranges. With
destruction enabled, the central drum, wing sectors, neck and sensor head
are filled stock, while recessed eyes are independently breakable.

## Construction map

The authoring origin is at the centre of the disc. X runs across the
hull (port is negative), +Y is up, +Z is forward. All station values are
metres in the neutral drawing. For an edit the longitudinal scale is
`length / 1246`; the transverse scale has a further `beam / 100` multiplier.
The same conversion applies to joint anchors and contact envelopes.
Parent-relative translations in the survey do not bake an extra offset
into the triangles.

- `disc.ts` revolves a hollowed **profile**, not a hollow shell: the
  recessed grille has a closed floor and underside. Each wing consists
  of two capped radial sweeps, leaving real notches around its bearing.
  Thin inlays and badges sit above this solid stock, not inside it.
- `mask.ts` lofts octagonal sections down the brow line. The head, cheek
  shells and inset eye strips have independent material slots. The
  repair seed does not change either side's attachment coordinates.
- `belly.ts` and `fittings.ts` register the shallow service recess,
  saddles, repeated optional pods, outer leaves and animated fittings.
  A child keeps its own pick range even when it shares a paint batch.
- `construction.ts` publishes the logical owner tree and conservative
  contact boxes. There are no crew or equipment sockets. The portable
  worker recipe is kinematic; the opt-in interactive destruction model
  is applied by the pack's common airframe projection in Models and
  SpaceSim, not by simulating structural failure in the worker.
- The stock envelope is a cap, not a benchmark: Near/Mid/Far allow
  48,000 / 21,000 / 9,000 triangles respectively. The byte limit reserves
  three unshared 24-byte position/normal vertices and three 16-bit indices
  per face. Distant levels skip fine ribs, repair patches and trim while
  retaining the pose hierarchy, eye circuit and exhaust apertures.
  Material grades are independent: the native finish recipes describe
  alloy and enamel, plus two opaque luminous lenses. No locally baked
  shadows or special light spill images are needed.

## Editable assignments

All numeric editor inputs are integers. Omission uses the stock value;
explicit zero, black or false is retained. Angles and paint settings
describe the starting drawing, independently of live preview animation.

| Keys | Interpretation |
| --- | --- |
| `length`, `beam`, `dome` | Length in cm, width and crown height percentages. |
| `cheek`, `crest`, `eyes` | Side shell radius, centre ridge width and eye slit height in percent. |
| `deflection` | Degrees outward from the hanging position, 0–74. |
| `pods`, `marks`, `bands` | Count per side (0–7), insignia and swept livery toggles. |
| `comb`, `fins`, `inset` | Fore grating count, hub vane count and recess depth percentage. |
| `paint`, `cover`, `trim`, `accent`, `stripe`, `emblem` | Independent packed sRGB colours for the six exterior finishes. |
| `core`, `iris`, `driveLight`, `beacon` | Two packed emitter colours, then independent initial intensities in percent. |
| `wear`, `gloss`, `detailSeed`, `complexity` | Surface age, polish, seeded repair layout and patch density. |

## Reproduction

From the repository root, with dependencies and Chromium installed:

```sh
npx vitest run tests/integration/assets/hmp-droid-gunship.test.ts --minWorkers=1 --maxWorkers=1 --no-file-parallelism
npx playwright test tests/browser/hmp-flight.spec.ts --workers=1
SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs ./hmp-review asset-packs/star-wars/spacecraft/ships/hmp-droid-gunship/hd-review.json
```

Choose a fresh output directory. The plan holds the camera fixed across
the three distance levels and also records independent underside, bow,
side, top, aft and alternate-paint views.

## Verified preview

Four native Babylon frames in Chromium 134 at 1280 × 720 use HD
materials and High near geometry. The unchanged Tier/LOD recipes and
live-route fixture passed 13 focused cases on `f4332cf4` covering all
four presets, all three LODs, range extremes, translated parts,
repeatable buffers, optical picking and local cuts.

| View | Preset | Triangles | Geometry bytes | Source batches |
| --- | --- | ---: | ---: | ---: |
| [Three-quarter](hd.jpg), [bow](bow.jpg), [side](side.jpg) | HMP · Separatist | 31,782 | 1,890,468 | 10 |
| [Aft](rear.jpg) | Night patrol | 29,928 | 1,767,888 | 10 |

Interactive motion can partition those paint batches into more draws.
These captures establish the matte hull shape, head/cheek separation,
underslung rows, closed rim and luminous aft strips in the inspection
scene, not device FPS or successful in-game UI controls. End-to-end
SpaceSim keys and same-camera Mid/Far rendering still require their
dedicated browser fixtures; low LOD geometry is tested separately.
