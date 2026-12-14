# Freight wagons

[Train builder](../README.md) · [Controls and vocabulary](controls.ts) · [Construction SDK](../../../../packages/asset-sdk/README.md) · [Semantic Vision](../../../../docs/SEMANTIC_VISION_PLAN.md#3-builder-output-and-semantic-surface-attribution)

This branch owns the body and load above one train chassis. The parent owns consist order, world placement, running gear, sills, couplers, serialization, gallery and material batches. A wagon is one subtree of the train provider. It registers no standalone provider, scene recipe or new solver branch.

## Inputs

The train codec derives the admitted domains, units, steps and defaults from `freightGroups`. Conditional visibility in `freightVisible` uses per-role disjunctions and shared option predicates. Hidden controls retain their values. Construction only reads a feature's subordinate settings while that feature is active. Counts are integers. Lengths are unscaled metres. Percentages are shares of a named usable span or normalised visual strength.

| Roles           | Controls and interpretation                                                                                                                                                                                                                                                                |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Boxcar, reefer  | Van wall finish, post count per side of the aperture, opening as a share of wall length, sliding travel, leaf construction and paint, roof camber and seam count, number of packing cases. Refrigeration adds fan and louvre counts.                                                       |
| Gondola, hopper | Relative rim height, ribs and end bracing. Open bins accept coal, sand or no load. Fill, peak count and scatter control the visible heap. Hopper gate count and slope determine the lower funnels. A covered hopper shows filling ports.                                                   |
| Tank            | Circular or elliptical section, diameter allowance, head depth, shell and stripe paint, hoop and manway counts. The access platform can carry handrails and a ladder. The outlet is independent.                                                                                           |
| Flatbed         | Deck finish and pocket count are shared with the three other platform roles. The flatbed accepts coils, cases, lumber, a centre-beam load or an empty deck. Counts and heights constrain the occupied bays. Coils have an adjustable clear bore. The centre truss requires both end walls. |
| Log wagon       | Timber, pipes or empty bolsters. Course count, lower row width, bolster count, stake height, stagger and tie-downs determine the stack.                                                                                                                                                    |
| Container       | Longitudinal bays, stack depth, individual height and width, corrugation count, finish selection, lock bars and corner fittings.                                                                                                                                                           |
| Autorack        | Levels, vehicles per level, post count, side protection, canopy and folding plates in transport position.                                                                                                                                                                                  |

## Design references

The [Union Pacific equipment guide](https://www.up.com/news/service/tr181121-rail-car-types) illustrates the role silhouettes, box doors, container frames, pressure vessels and autoracks. Its [covered hopper guide](https://www.up.com/news/service/tr071321-what-is-a-covered-hopper-rail-car) shows the relationship between upper filling ports and bottom discharge gates. The [VTG Snps wagon](https://www.vtg.com/solutions/fleet/flachwagen/flat-wagon_snps_f42196d) shows paired stanchions with tie-downs for logs and pipes. [Greenbrier's heavy-duty flatcar](https://www.gbrx.com/railcars/89-heavy-duty-flatcar/) informs the plain steel platform and pockets.

The models use original parametric proportions. Reference pages supply visual context only. Dimensions are artistic envelopes, with no certification for loading gauge, safe working loads, pressure, refrigeration or train dynamics.

## Construction and ownership

[Freight entry](index.ts) receives one [placed member](../formation.ts) from [fabrication](../fabrication.ts). All distances are metres in right-handed car axes, +Z forward, +Y up, +X transverse. The origin is on the rail plane under the middle of the wagon. The deck mount is at `[0, d.deck, 0]`. An 80 mm floor raises every cargo datum by the same amount. Stock stays within the assigned 10–30 m length and 2.3–3.5 m width. Nominal body height is 2.4–3.7 m above the chassis. Containers have independent per-tier heights, up to 5.464 m total including locks and floor. A two-level vehicle rack takes 1.32 times nominal height.

- [Common stock](stock.ts) interpolates symmetric beam endpoints and ladder brackets. Roof sheets follow a parabolic section with 30 mm edges. A raised batten samples the same chords as its supporting roof. [Vans](van.ts) leave the side opening physically empty between two separate wall segments. Each of the four door leaves and its collider translates by the requested fraction of half the aperture. Positive travel adds threshold markers. They indicate the opening datum without certifying pedestrian clearance.
- [Mineral bodies](mineral.ts) seat the same straight-sided tub above a floor or a set of adjacent rectangular funnels. Each funnel has an inner lining and a separate sliding gate. An open load is a sampled height field bounded by the inner walls. A deterministic ripple uses the wagon serial, with a polynomial taper to zero along the rim. The lower gate and cargo surfaces are static.
- [Tank shells](tank.ts) join a cylinder to two half ellipsoids. Normal vectors come from the implicit gradient. Fixed angular stations protect the equator stripe and section extrema. A separate pole fan avoids zero-area faces. Supports, retaining hoops and manholes refer to that same section.
- [Platforms](platform.ts) divide the usable length into bays. A coil's chocks touch its section at 45 degrees either side of the bottom. The open bore remains visible. Logs and pipes use alternating rows of N and N−1 rounds. With radius r the inter-row height is √3 r. Both available width and stack height bound r. The angular grid includes every 60-degree neighbour contact as well as the top and bottom at every level.
- [Intermodal boxes](intermodal.ts) use continuous trapezoidal folds between repeated corner posts. [Autoracks](autorack.ts) fit each transported vehicle by the minimum of length, width and ceiling constraints. The glass panes, tyres and hub discs are separate from the carrier. Cargo wheels create no rail contacts.

The parent executes each requested level through the [shared panel writer](../../fabrication/panels.ts). Its two passes measure and fill only the required draw buffers. Dot-separated paths encode ownership before geometry is built. For example a container lock belongs to its corner post, a latch to its door rod and a wheel hub to one transported car. A wood cut and bark sheath share a log identity with different material slots. The [palette](../materials.ts) distinguishes mineral, carbon, timber, metal, lenses, fabric and glass. Glass transmission follows the tint contract. All other freight slots are opaque. [Construction](../construction.ts) records the mounts, proxies and exact visible part lists. Rigid kinematic stock has no fracture recipe or independent cargo simulation. Conservative collision boxes can enclose the space inside round loads. Use actual surface ranges for optical queries.

Near retains hardware, gratings, rod fittings and cut edges. Medium reduces curved samples, corrugations and seams. Far retains door apertures, floor, principal loads, chutes and shell silhouettes while dropping small accessories. The requested quality affects triangulation and coverage, never assembly position, couplings or rail contacts. Work scales with the requested number of bays, cross-section samples and emitted triangles. The local field bounds limit the loops. For example a six-course stack of eight rounds across has 45 pieces. The [gallery merger](../batch.ts) checks exact PBR compatibility and reindexes semantic ranges before transferring new buffers. Output streams are limited to 64 MiB per preview. No mesh object or worker state is retained here.

## Evidence and reproduction

![Nine freight cars, three matching perspective levels, detail and six orthographic views](review.jpg)

The sheet uses the [SDK showroom](../showroom.ts) with seed 171, daylight, intensity 1, grid off and 540 × 297 source frames. Each row uses one car. Perspective elevation is 0.247 rad and the close view uses 0.174 rad with an 11.35 m orbit. The last six columns are left, right, front, back, top and underside. Triangle totals include chassis, bogies and couplings. Use the following assignments on top of stock defaults. The last two columns give the azimuth in radians and the close camera target in train coordinates.

| Kind      | Length (m) | Other controls                                          | Azimuth | Close target     |
| --------- | ---------: | ------------------------------------------------------- | ------: | ---------------- |
| boxcar    |         14 | vanDoorTravel 60, vanCrates 3                           |    0.62 | 1, 2.53, −7      |
| reefer    |         14 | bodyPaint #E7E5D9, vanCladding flat, vanDoorPaint steel |    0.83 | 0, 2.58, −0.57   |
| tank      |         13 | tankSkin gunmetal, tankDiameter 100, height 3.7         |    2.68 | −0.4, 3.19, −6.5 |
| gondola   |         13 | bodyPaint #427D75                                       |   −0.77 | 0, 2.34, −10.35  |
| hopper    |         14 | bodyPaint #DADBD2, binHeight 98                         |   0.659 | 0, 2.36, −3.25   |
| container |         15 | containerTiers 2                                        |   −0.84 | 0, 3.78, −13.46  |
| log       |         13 | bodyPaint #245678                                       |   −0.84 | 0, 2.6, −11.79   |
| flatbed   |         15 | default coils                                           |    0.62 | 0, 2.1, −3.7     |
| autorack  |         18 | rackSides open, rackRoof false                          |    0.69 | 0, 2.74, −3.34   |

For the same cases, sum the XYZ tuple counts and the byte lengths of the position, normal and index buffers returned by `buildTrain(params, level, 171)`. Total parts come from the SDK construction inventory. The last column counts near-level picking ranges. Serialising those partitions alone used 22,123 to 53,650 ASCII bytes per near car. This excludes object overhead, browser allocations and GPU copies.

| Kind      | Parts | Vertices L0 / L1 / L2   | Buffer bytes L0 / L1 / L2  | Ranges L0 |
| --------- | ----: | ----------------------- | -------------------------- | --------: |
| boxcar    |   274 | 23,300 / 10,796 / 1,940 | 621,396 / 288,852 / 51,900 |       300 |
| reefer    |   242 | 22,884 / 10,452 / 2,236 | 609,348 / 279,036 / 59,700 |       269 |
| tank      |   171 | 21,992 / 8,540 / 2,136  | 585,552 / 227,592 / 57,024 |       193 |
| gondola   |   167 | 21,128 / 7,992 / 1,976  | 559,464 / 212,640 / 52,800 |       188 |
| hopper    |   215 | 19,652 / 9,180 / 2,324  | 522,852 / 245,076 / 62,268 |       251 |
| container |   311 | 27,672 / 11,056 / 2,944 | 738,912 / 296,016 / 79,008 |       408 |
| log       |   209 | 25,440 / 9,544 / 3,152  | 676,824 / 253,896 / 83,760 |       260 |
| flatbed   |   155 | 22,144 / 7,864 / 1,984  | 590,232 / 209,832 / 53,088 |       200 |
| autorack  |   332 | 28,200 / 11,488 / 3,560 | 748,752 / 305,664 / 95,064 |       393 |

Run these checks from the repository root.

```sh
npx vitest run tests/unit/train-freight.test.ts tests/unit/rail-controls.test.ts tests/unit/rail-formation.test.ts
npx eslint asset-packs/vehicles/trains/freight asset-packs/vehicles/trains/batch.ts tests/unit/train-freight.test.ts
npm run dev
```

Use the model library's train editor with the table above for interactive inspection. The independent tests use the exported train planner and panel writer. They recover indexed positions from actual slot ranges, project a side ray through the doorway, verify contact vertices, toggle hidden equipment and exercise the merger across the 16-bit index limit. The batch test also rejects a preview exceeding its geometry lease. Local browser checks do not establish mobile performance, gameplay recognition or regulatory clearances.

### What if?

A short reversed reefer and a long open gondola must share a curve while keeping their own deck contacts and side clearances. The test interleaves both with seven other roles, independently checks their fitted extents and compares all levels. A covered hopper omits the heap even with a selected coal load. A third container tier fails admission. New compatible providers register through the parent pack. These local fabrication algorithms neither discover other stock nor decide which vehicles a World goal needs.
