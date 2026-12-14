# Millennium Falcon • YT-1300 light freighter

![Millennium Falcon · Millennium Falcon · Babylon HD, orbit](hd.jpg)

Look along the radial panel breaks and the separate dish. The hull recesses should remain legible next to the sunlit tops of both mandibles.

![Millennium Falcon · Millennium Falcon · Babylon HD, detail](hd-detail.jpg)

This lower angle shows the dish against several levels of panelling. The brackets, dish stem and recesses cast shadows on the underlying hull.

[Reproduce this view and compare LOD costs](../../README.md#native-gallery-review).

[Star Wars pack](../../../README.md) · [Builder](builder.ts) · [Gallery](gallery.ts) · [Catalog](../../../worker-assets.ts)

![The default freighter viewed from the cockpit side in Babylon.js](millennium-falcon.jpg)

[Six orthographic views](views.jpg) · [Drive and vents](stern.jpg) · [Three detail levels](levels.jpg) · [Two refits](refits.jpg)

## Inspect the ship

With the repository's Node version, run `npm ci` and `npm run dev`. Open `/models.html?model=star-wars%2Fmillennium-falcon` or choose **Model library → Star Wars → Millennium Falcon**. Select **Top** for a plan view with the bow down. In **Back**, look through the bars across the entire drive arc. **Blue refit** changes the sensor profile and finish. **Silent runner** dims the drive independently of the running lights.

The version 1.3.0 manifest distinguishes the named subject `star-wars:millennium-falcon` from the repeatable design `star-wars:yt-1300-v1`. The [worker](../../../worker-assets.ts) registers the class through [linkFalcon](../../../index.ts). Open `registry.open("freighter", "star-wars:yt1300Freighter", { setting: starWarsSetting })` in an installed registry. The [SDK](../../../../../packages/asset-sdk/README.md) seals admitted assignments and construction before requesting one representation. The gallery operates on a local recipe. Identity, placement, collision activation and continuity in a World belong to the host.

## Drawing invariant

The four supplied views constrain the disc centre, dock cut-outs, split bow, cockpit elbow, sensor mount, six dorsal vents and asymmetric underside. The original drawing spans 1,000 units, +Z forward, +Y up. The hub lies 114 units behind the midpoint. The cockpit occupies the negative X edge, opposite the sensor. The outermost X coordinates are −374 and +367. Height runs from −99 to the highest point on the tilted receiver. Dimensions along X scale with both length and beam. Hidden plate depths, surface wear and machinery inside the wells are inferred. The builder generates its buffers without photographs, downloaded meshes or runtime image dependencies.

- [Saucer](saucer.ts), [hub and belly](hub.ts) and [rings](rings.ts) use radial courses and turned sections. The belt recedes between projecting lips. The drive and lateral collars occupy cut-outs in the disc. Separate underside fairings carry broad landing covers.
- [Mandibles](prow.ts) share a mirrored loft. [Service plates](prow-plates.ts) leave space for circular walls and recessed floors on both faces. A raised spine ends before the tips. The [docking arms](docks.ts) terminate in recessed grilles with a clear rim.
- The [cockpit](cockpit.ts) joins an oblique access tube to the axial cabin. The [sensor](dish.ts) uses one hinge for both shapes. The [drive](engines.ts) carries a curved segmented light strip, vanes and six sloping cooling wells.
- [Construction](construction.ts) binds seven selectable parts, outward docking poses on both seal planes and approximate compound box contacts. They preserve the open fork. The exterior is kinematic and rigid. Passenger interiors, animated landing gear, fracture and flight simulation are outside this provider.
- [Materials](materials.ts) bind persistent slots to finishes. The shared [patina shader](../../../../../apps/client/gallery/rendering/patina.ts) projects wear in object space at 16 times the capital ship frequency, giving a nominal 0.875 m by 1.125 m panel. Only the visible owner and finish pairs allocate buffers. Reduced levels consolidate finishes before the two-pass writer counts and fills typed arrays.

## Controls

The [decoder](parameters.ts) fills omissions. It preserves admitted fractional values independently of the editor step. Unknown fields, a foreign design pin and out-of-range values fail admission.

| Field         | Domain                    | Default | Effect                                                |
| ------------- | ------------------------- | ------- | ----------------------------------------------------- |
| length        | 26–45 m                   | 34.75   | Overall length, including the rear lip                |
| beam          | 90–110%                   | 100     | Transverse scale relative to the standard proportions |
| dish          | round or rectangular      | round   | Parabolic receiver outline                            |
| dishAngle     | 0–60°                     | 18      | Elevation from forward about the common hinge         |
| livery        | classic, blue or graphite | classic | Main and faded repair paint                           |
| panelDensity  | 0–100%                    | 90      | Occupancy of optional panel sites                     |
| weathering    | 0–100%                    | 85      | Procedural finish wear                                |
| engineGlow    | 0–100%                    | 90      | Emission of the drive strip                           |
| runningLights | boolean                   | true    | Navigation lamps independent of drive power           |
| seed          | Gallery integer 1–99,999  | 1729    | Host seed for reproducible variation                  |
| lod           | near, mid or far          | near    | Build level 0, 1 or 2                                 |

## Local verification

The standard gallery seed gives these totals across the actual indexed buffers. Bytes include positions, normals and unsigned short indices. Batches count populated owner and finish pairs.

| Detail | Triangles | Buffer bytes | Batches | Triangle ceiling |
| ------ | --------: | -----------: | ------: | ---------------: |
| Near   |    39,000 |    2,161,680 |      71 |           46,000 |
| Medium |    13,380 |      743,688 |      37 |           14,500 |
| Far    |     3,982 |      226,068 |      28 |            4,700 |

A local comparison against the supplied top and bottom views gave about 97% silhouette intersection over union. For this diagnostic, estimate each row’s background from its two outer 60-pixel strips, smooth maximum RGB deviation over 5 × 5 pixels, close five pixels and fill the largest component. Varying the threshold from 16 to 22 above and from 38 to 44 below gave 96.6–97.5% and 97.1% respectively. The inspection masks used a threshold of 3. The top reference was aligned by 0.028 radians. All four masks used a centred bounding box and uniform scaling to a length of 1,000 pixels. This estimates the outer contour only. It gives no score for internal features, wear or side profiles.

A separate local gallery sweep covered 36 assignments at all three levels with lengths of 26 and 45 m, both profiles, tilt endpoints, different seeds, beams and densities. The near representations used 35,754–39,690 triangles. Those figures describe the sample. The provider enforces the declared ceilings independently.

Run `npm run test:builder -- --provider millennium-falcon` for the [indexed probes](../../../../../tests/integration/assets/millennium-falcon.test.ts). They check the two tip islands, unobstructed centre opening, well depth on both faces, visible grille cells, sensor and cockpit orientation, dock poses, scaled bounds, cancellation, budget and repeatability. Run `npm run test:browser -- millennium-falcon.spec.ts` for the [browser fixture](../../../../../tests/browser/millennium-falcon.spec.ts). It exports all six elevations and perspective using the public gallery, then exercises the two refits and detail reduction. The inspection images above use the same Babylon meshes and studio lighting with the floor hidden. The quarter and stern views use additional camera positions. No physical handset frame times have been measured.

## What if the design or request changes?

A sparse standard recipe and a narrow 26 m hull with optional panels disabled with a rectangular receiver tilted 53° both retain the clear fork, docking mounts and assigned dimensions. A 45 m round-dish hull at 60° uses the same construction and budget checks. The [gallery probes](../../../../../tests/unit/pack-gallery.test.ts) isolate receiver edits from material-only changes. The [catalog probes](../../../../../tests/integration/assets/arclight-catalog.test.ts) cover retained installations, wrong settings and rejection of cruiser operations for a freighter. The shared assembly writer charges two passes per owner, independent of their names. Another eligible freighter can register a separate provider and design without changing these shape functions. This is evidence for local generation and catalog isolation only. General director planning, uniqueness of named subjects across timelines and authoritative activation are separate gates.
