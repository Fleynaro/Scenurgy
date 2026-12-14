# Acclamator-class assault ship

![Republic transport, forward three-quarter view · Babylon HD](hd.jpg)

In **Models → Star Wars → Vehicles**, choose **Acclamator-class assault ship**. Also searchable as _Acclamator-class Star Destroyer_. This is a single editable transport, not a scaled-down [Venator](../venator/README.md). The bridge has one swept support, the raised dorsal trunk is closed, and the aft fin projects beyond the drive bank. The five supplied reference views guide the silhouettes and colours. For the name and 752 m length see the [Acclamator booklet, p. 6](https://www.lego.com/cdn/product-assets/product.bi.core.pdf/6559574.pdf#page=6). Other dimensions are working proportions, not exact specifications.

![Unmarked grey, same camera and hull as Republic red](grey.jpg)

The **Republic · red** preset paints the trunk, four longitudinal bars per shoulder and the ventral stripe. Two red-bordered gold discs sit on the inclined deck. **Unmarked · grey** leaves the same access covers, service bays, bridge and drives in place but removes the discs and all three painted regions. **Patrol · cobalt** demonstrates a different hull, not just a palette swap: shorter, narrower, high neck, three bars, no small engines.

## How it fits

![Aft shoulder and drive housings under the stern](aft.jpg)

- The ship's origin is at half-length on the service belt. +Z is forward, +X starboard and +Y up. Reference dimensions are in metres. `length / 752` scales the whole drawing; X also scales by `beam / 460`. Default extents are 460 × 183.35 × 752 m.
- [Wing charts](wing.ts) share a two-line edge at the shoulder. Deck, underskin and recessed waist use that exact break. Projected bars split at the change of slope. Repair patches, inset cassettes, light strips, grilles and external manifolds use stable per-site addresses rather than sequential random draws.
- The [keel, stern and command island](hull.ts) use asymmetric bevel sections. The lower chine blends into the nose separately from the dorsal trunk. A rounded, single command pod sits on the swept neck. The metal nose stops behind the flat viewport chords, including the widest three-pane configuration.
- [Drive apertures](drives.ts) are recessed concentric surfaces. Each large and optional small housing owns its own liner, luminous backing, lip, raised boss and partitions. They are exterior visual features only.

![Lower chine and ventral marking](keel.jpg)
![Raised command capsule and wraparound viewports](bridge.jpg)

![Two main drives and two smaller outer apertures, seen from astern](drives.jpg)
![Service bay close-up showing pipes, grilles and isolated lights](flank.jpg)
![Same port detail at mid LOD: full-height supports stay in place](flank-mid.jpg)

### Recessed service belt

The continuous backing and top and bottom flanges do not depend on the number of partitions. The default has **seven structural posts per side**, not one for each of the 32 service cassettes. The plan restarts at the shoulder break. Within each straight run the next post spans three to six cassette pitches, never the same stride twice in succession. Both sides use the same structural stations. Lamps, grilles and projecting pipes vary independently. The near and mid cameras below are identical; the close-ups above show why simplifying small equipment must not move the supports.

![Unmarked hull, port belt at near LOD](side.jpg)
![Same ship at mid LOD](side-mid.jpg)
![Profile: one high command pod and a lower stern fin](profile.jpg)
![Patrol: altered proportions, stance and markings](patrol.jpg)

## Controls

All numeric assignments are integers. Percentages refer to the working drawing or to coverage, not opacity. Colour pickers use packed sRGB in 0…0xFFFFFF. [The shared schema](parameters.ts) gives slider labels, steps and defaults for the 47 controls. Each of the three [presets](gallery.ts) supplies editable values; no shape or coating is selected by a style enum.

| Group                       | Fields                                                                                                                                                                                                                                                                      |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hull lines                  | `length` 376–1128 m, `beam` 374–530 m, `bow` nose half-width 8–19 m, `shoulder` break station −126…−58 m, `shoulderSpan` 81–98% of full beam, `camber` 72–130%, `keelDepth` 79–120%, `keelWidth` 76–130%.                                                                   |
| Plates and belt             | `beltHeight` 10–19 m, `recess` 3–7 m, `cassettes` 15–46 per side, `windowRows` 1–3, `signalDensity` 0–100% probability for the flank light bays, `pipes` toggle, `detailSeed` 0–65535, `plateDensity` 0–100% repair-site occupancy.                                         |
| Command island              | `islandWidth` 82–118%, `neckHeight` 26–58 m, `neckRake` forward projection 47–102 m, `capsuleLength` 115–182 m, `capsuleWidth` 27–46 m, `panes` 3–11.                                                                                                                       |
| Drives                      | `engineScale` 74–109%, `engineSpace` centreline offset 57–69 m, `shroudBands` 2–7, `vanes` 5–12, `auxiliaries` toggle.                                                                                                                                                      |
| Livery                      | `dorsalPaint`, `shoulderPaint`, `ventralPaint` independently mix bare stock with fleet pigment from 0 to 100%; `barCount` 3–9, `stripeWidth` 65–116% fore/aft band length, `roundels` toggle, `radius` 16–31 m.                                                             |
| PBR finishes                | `enamel`, `repair`, `trim`, `accent`, `centre` (disc), `throat` (aperture), `glazing`, `signals`. Independent `wear` and `polish` each 0–100%. Only the bridge lenses, signal lamps and drive apertures emit light. No shadows, shine, spill or stage colours in the paint. |
| Lighting and representation | `glassLight`, `beltLight` and `driveLight` dim independently from 0 to 100%. Models selects `lod` near, mid or far separately from the Eco, Standard and HD render tiers.                                                                                                   |

## Provider

```ts
import {
  decodeAcclamatorParameters,
  acclamatorConstruction,
} from "@scenurgy/star-wars-pack/spacecraft/acclamator";

const p = decodeAcclamatorParameters({
  length: 680,
  shoulderPaint: 60,
  ventralPaint: 0,
  accent: 0x365f80,
  panes: 5,
  roundels: false,
});
const construction = acclamatorConstruction(p);
```

Use `acclamatorInspectionManifest()` (inspection edition `1.18.0-acclamator.2`, with sparse support ownership) and `linkAcclamator(pin)` with the matching opt-in Models catalog. The installed World lock is unchanged. Admission checks sparse values, but replay requires a complete sealed assignment. Geometry is produced on demand, grouped by finish. Each indexed range points back to a construction slot and part, not just to a batch. For example, `bridge.window3` belongs to `bridge.brow`; `port.drive.lens` belongs to `port.drive.nozzle`. A hidden or dropped part cannot be reported from the draw ranges.

The default has 904 logical parts and 904 slots, with 904 / 470 / 87 represented owners at near / mid / far. Its construction alone occupies 347,250 bytes as canonical UTF-8 JSON; the all-upper-bound assignment measured 527,092 bytes. Reuse recipes rather than duplicating this metadata per frame. Collision uses kinematic section boxes, not optical geometry. No walkable rooms, crew, landing mechanics, interaction ports or simulated flight are implied.

## Native inspection

| Same camera     | Triangles | Subject geometry (bytes) | Subject draws |
| --------------- | --------: | -----------------------: | ------------: |
| Republic · near |    16,338 |                  928,092 |            18 |
| Republic · mid  |     7,094 |                  390,420 |            18 |
| Republic · far  |     1,774 |                   99,204 |            13 |
| Unmarked · near |    16,050 |                  910,236 |            16 |

Near retains grilles, projections, cable runs, panel tabs and fine radial sections. Mid thins repairs, light rows, sleeves and vents. Far drops secondary fittings and keeps the principal shells, paired large apertures, optional small drives, bridge glass and livery. The declared ceilings are 34,000 / 16,000 / 5,500 triangles. These are geometry bounds, not frame-time measurements on a phone.

![Same camera, mid detail](mid.jpg)
![Same camera, far detail](far.jpg)

Chromium / Babylon on a cloud host: we checked Eco (1365 × 768, 512² shadows, 2× anisotropy), Standard (1536 × 864, 1024², 4×) and HD (1536 × 864, 2048², 8×) at the same near pose. All three retained exactly the same 18 subject batches and no unique image maps. The shared stage adds one sky draw (21,844 bytes), a 32,760-byte probe on Standard and HD, and no extra local point lights. Shadow maps and render targets are not included in the mesh count. The procedural material details and the panel geometry respond to live lighting. The undertone is much darker on the side away from the key light; the ventral view is deliberately not relit in the surface colour.

The first inspection showed a regular row of lit bays and a metal corner coming through a command window. The second pass broke the sequence into differently recessed equipment, sparse lamps, pipes and vents. The final bridge keeps all panes clear, with a new ray regression across three different chord widths.

The [camera plan](hd-review.json) records all frames, including tier checks and the automatic Models camera. The scene uses the shared Orbit profile, default light gain and context on. Republic and unmarked use seed 203; Patrol uses 433. Reproduce from the repository root with a fresh output directory:

```sh
SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1536 node tools/provider-fixtures/asset-review.mjs /tmp/acclamator-review asset-packs/star-wars/spacecraft/ships/acclamator/hd-review.json
npx vitest run tests/integration/assets/acclamator.test.ts
```

## Flight: exposed structure

With Damage enabled, the capped tail, mast and dorsal trunk contain bundled conduits. The command island, roof and capsule expose compact equipment instead. They use different procedural PBR patterns on the same four-metre chart at reference scale. Neither adds a draw or internal plates to the intact model. This exterior has no walkable hangar: the recessed drive faces, gaps beside the tail and panoramic glass remain independent.

![Exposed equipment beneath the port cheek · Near HD](island-cut.jpg)

![Conduit bundles after a second cut on the same tapered fin · Near HD](tail-repeat.jpg)

These are native Babylon Flight captures at 1360 × 768, with the Republic preset, HD Orbit lighting at 1.26 gain and no gravity. [Live-mesh checks](../../../../../tests/integration/assets/acclamator-fracture.test.ts) probe the exposed surfaces on all three LODs, including the second cut and unchanged sight lines into both drives.
