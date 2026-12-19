# MC75 Profundity

The [Profundity](https://www.starwars.com/databank/profundity) is an MC75,
the flagship of the Rebel fleet at Scarif. Its nominal preset length rounds
the 1,204.44 m reference to 1,200 m. Its broad rounded bow and long lower
command structure distinguish it from the more elongated MC80. The cruiser began as a civic tower beneath Mon Cala’s polar ice.
At Scarif Admiral Raddus commanded the ship that received the Death Star plans.

The [Rebel fleet](../../battle/README.md#rebel-alliance) uses this same drawing
as its MC75 flagship, with four real aft outlets and a port bay. The fleet shield
is independent of the bay film. Hull sections preserve the empty inspection
chamber, which is not a playable interior or docking station.

![Fleet standard in the Models orbit stage, Near](./previews/mc75-reference.png)

## Art direction and controls

The supplied orbital, lateral and underside views define the silhouette.
In the 700 × 500 orbital study the hull spans about 600 pixels, the main body
is about 150 pixels deep and the exposed keel reaches a further 210 pixels.
The lower shoe, cantilevered upper bridge and separated armour ribs are
geometry. No original pixels, lightmaps or backdrop meshes are part of the
asset. Three editable presets share the same hull:

- **Fleet standard**: 1,200 m long, beam, mast and keel at 100%, near LOD,
  blue enamel (#617fad), olive ID (#525b25), 42% wear, 96% window occupancy
  and the visual field enabled.
- **Hangar inspection**: identical to Fleet standard except the field is off.
- **Pearl fleet**: pale enamel (#bbbcbf), ochre ID (#9a8449), 72% wear and
  43% window occupancy. The chamber and body proportions stay unchanged.

Coordinates are right (+X), up (+Y), bow (+Z). One drawing unit is 1% of
the selected length. An independent transverse scale changes the beam.
Station curves use slope-limited cubic elevation and width, with a swept,
ruled opening. Warping in the longitudinal direction carries two
recessed channels forward over the crown. The end tips close on small rings;
a separate chamfered girder loft creates the stepped lower web and foot.
Panel courses and inspection lights share the loft chart. Shared normals
remain smooth across changes of enamel and the lighting comes from the scene.

| Control         | Range            | Effect                                                                      |
| --------------- | ---------------- | --------------------------------------------------------------------------- |
| `length`        | 800–1800 m       | Nominal shell length; tips of exhaust collars may project a little further. |
| `breadth`       | 80–130%          | Independent transverse scale, including the bay.                            |
| `mast`, `keel`  | 75–125% each     | Independent bridge height and keel reach, each around its own seat.         |
| `tint`, `badge` | RGB              | Enamel with derived repair lots, and separate collar ID colour.             |
| `wear`          | 0–100%           | Procedural enamel weathering, not baked illumination.                       |
| `windows`       | 0–100%           | Deterministic occupancy of inspection lights.                               |
| `field`         | on/off           | Transparent optical sheet and luminous rim only.                            |
| `lod`           | near / mid / far | Distance recipe independent of device quality.                              |

Geometry quality (Eco / Standard / High / Ultra) scales angular tessellation
and panel sampling. The Far silhouette deliberately stops gaining tiny
features, even with Ultra selected. The inspection quality switch controls
the gallery stage separately and does not imply imported texture maps.

## Inspection bay and semantic ranges

The only room opens low on the **port (−X)** face of the collar, between
its aft channel and its row of six intake ribs, below the emblem. The field
rim is offset outward along −X. Shell, jambs and field share four corners
on the swept surface so neither the opening nor its edges drift with LOD.
Its two cheeks, ceiling, floor and bulkhead remain with the field off.
The opposite flank, stern, belly and central shaft are closed. Grouping by
coating keeps the number of draw calls independent of the number of named
ranges. Stable owners
include `prow`, `waist-cuirass`, `forward-channel`, `dorsal-mast`,
`ventral-pylon`, `keel-shoe`, `bay`, `bay-lip`, and the optical
`bay-rim` / `bay-field`. These ranges do not register a World provider.

![One small port-side aperture next to all six ribs](./previews/mc75-port-context.png)

## Measurements and reproduction

The three measurements below use Fleet standard, identical camera, 1,360 × 765,
Standard geometry quality, HD orbit stage and studio lighting at unit
intensity in the Babylon Models renderer (Chromium 134). The recipe is
deterministic and consumes no seed.

| Level  | Vertices | Triangles | Mesh buffers (bytes) | Geometry batches | Scene draw calls |
| ------ | -------: | --------: | -------------------: | ---------------: | ---------------: |
| Near   |   63,282 |    26,006 |            1,674,804 |               12 |               13 |
| Medium |   18,492 |     7,516 |              488,904 |               11 |               12 |
| Far    |    3,693 |     1,437 |               97,254 |               10 |               11 |

Near includes fine repairs, portholes and service fixtures. Medium reduces
the shell sampling and omits secondary trim. Far retains a simplified
outline, stepped superstructure, opening and emblem. Its coarse silhouette
facets are visible if inspected at near distance. The HD orbit stage reports
21,844 bytes of sky data and 32,760 bytes of probe data. No imported maps
are used (reported material-map bytes: zero). These are fixture buffer
counts, not total GPU memory or mobile performance measurements.

The tests cover both field states, the twelve combinations of device
quality and distance, clearance from each rib, closure at the opposite
flank and 36 sample lines through the assembled opening to its bulkhead.
The frame list, preset numbers, LOD changes and exact camera vectors are
in [review.json](./review.json).

From the repository root, with Playwright Chromium installed:

```sh
node node_modules/vitest/vitest.mjs run tests/unit/mc75-surface.test.ts tests/unit/mc75-gallery.test.ts tests/unit/mc75-silhouette.test.ts --maxWorkers=1 --minWorkers=1
SCENURGY_REVIEW_WIDTH=1360 SCENURGY_REVIEW_SCOPED=1 node tools/provider-fixtures/asset-review.mjs mc75-review asset-packs/star-wars/spacecraft/ships/mc75/review.json
```

The review plan reuses one camera for all three levels and one separate
camera for both field states. The pale lateral variant uses a different
colour and window density so its mesh counts are not used for LOD comparisons.
