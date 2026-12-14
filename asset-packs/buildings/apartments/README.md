# Apartments

[Buildings](../README.md) · [Provider requirements](../AGENTS.md) · [Architectural references](references.md) · [Asset SDK](../../../packages/asset-sdk/README.md)

The [apartment domain](parameters.ts) describes one multi-unit building. It accepts sparse assignments, rejects unknown fields and explicit invalid values, and freezes every admitted scalar in a complete recipe. The same tables describe the grouped inspector fields and the model prompt domains. All distances are local metres, rotations are degrees, counts are integral, packed colours are sRGB and each architectural influence has its own continuous weight in [0, 1]. A slider step describes the editor, so continuous pins such as 0.731 are valid.

The shared invariant is a protected upright circulation core inside a variable floor outline. A rotated Gothic tower mixed with Soviet panel construction needs the same clear route as a plain rectangular walk-up. A lower-detail display must leave that physical route intact. No preset label participates in the algorithms.

Run `npx vitest run tests/unit/apartment-parameters.test.ts` to check the [admission boundary](../../../tests/unit/apartment-parameters.test.ts), including contradictory values and mixed controls.

[Circulation](interior/README.md) reserves the stairwell and optional lift before placing units or dividing a facade into bays.

[Facade](facade/README.md) builds the outside wall from the complement of its apertures. Partition stops and entrance clearances take precedence over decorative spacing.

[Materials](materials.ts) selects automatic cladding by its strongest influence over 0.5, defaulting to plaster. Six sRGB paint roles blend before surface wear. Roughness increases as lights dim, independently of optical glass transmission.

[Massing](massing.ts) arranges individually entered sections. A clockwise superellipse supports softly rounded and circular plans. A half-space fit expands occupied floors where taper or rotation would otherwise clip a stair or private hall.

[Slabs](slab.ts) cover the convex hull of the floor below and the floor above. Vertical wells are subtracted before extracting surface polygons or contact strips. The [slab tests](../../../tests/unit/apartment-slabs.test.ts) compare polygon area with both reservations removed and independently test contact overlap.

[The 36 editable recipes](examples.ts) span different heights, eras, wing combinations, exposures and conditions. The [material and preset tests](../../../tests/unit/apartment-materials.test.ts) check their domains.

[Extensions](annex.ts) place a studio, winter garden or arcaded walk on the west flank. When a curved wall or a side entrance would break that connection, an independent fourth wall closes the extension across an access lane. The [entry probes](../../../tests/unit/apartment-annex.test.ts) check both configurations.

[Roofs](crown.ts) join offset rings on the displaced top profile. The auto rule selects one structural profile while the weights independently influence eaves, rise, tiers, exposed ridge, collector banks and lantern. The [roof tests](../../../tests/unit/apartment-crown.test.ts) exercise rotated and curved tops.

[Survey](survey.ts) builds the selected level in section-local metres, then rotates the entire schedule into site space. The same rigid transform applies to directed sheets, normals, semantic datums, oriented solids and access ports. Adjacent sections blank the overlapping facade interval. [Variation](variation.ts) derives independent feature noise from the scoped seed.

## Worker

[The entry point](index.ts) links the stateless [ApartmentsBuilder](builder.ts) to the installed catalog. [Preparation](construction.ts) pins the reference contact inventory, all surviving surface identifiers and the three measured geometry budgets. Calling build materializes exactly one level. A new demand has no authority to remove a roof, stairs or an entrance from a resident building. The operation requires a level support site, carries one required entry per accessible main section and declares static, non-fracturing construction. All part positions are relative to their owner. Contact orientations use the same rotation as the visual stock. Scope failure returns a rejected assignment. Unknown detail levels, resource exhaustion and cancellation stay distinct.

## Model browser

Run `npm run dev` and open `/models.html?model=buildings%2Fapartments`, or choose **Buildings → Apartments**. [The gallery card](gallery.ts) exposes all design controls plus seed, level and cutaway. Its [36 thumbnails](thumbnails.jpg) are Near renders of the actual examples in inspector order. Amber Avenue starts with the complete envelope. Select **Green balconies** for an unfurnished walk-up with two entrances. Under **Interior**, enable **Build empty rooms (Near)**, then select **Representation → Cutaway storey** (1 is ground), **Top**, and **Regenerate**. Try a different number of rooms, a wider stair, or an empty lift shaft. Returning the cut to zero restores the entire building. The [preview](preview.ts) never persists camera edits as architectural pins.

The existing model prompt translator receives the same keys, bounds and choices. For example, ask for “a five-storey panel block with green balcony rails, touches of Gothic revival and visible weathering”. Inspect the draft before regenerating. The condition control applies to the building as a whole. The [gallery tests](../../../tests/unit/apartment-gallery.test.ts) check every prompt field, validate all preset values and measure all three representations, without calling a hosted model.

## Visual review and reproduction

[The Playwright workflow](../../../tests/browser/apartment.spec.ts) opens the real workbench, switches all three levels, exports fifteen Amber Avenue frames, selects a decoded thumbnail, changes room count and shaft availability, cuts the slab stack and verifies picking. Run `npm run test:browser -- apartment.spec.ts`. Inspect the exported PNGs as well as the counts. Differing image hashes alone cannot establish architectural quality.

![Amber Avenue in perspective and from the four streets at three levels](levels.jpg)

Rows show Near, Mid and Far. Columns show perspective, front, right, back and left. The illuminated uprights stay continuous along the stepped skyline. The workbench default lighting and grid were used for this sheet. On the [daylight comparison sheet](forms.jpg), each three-row group adds a sixth, overhead camera. From top to bottom, select Zinc and limestone, Quarter turn and The drum. Keep the preset seed, daylight intensity 1 and grid off. The first case checks party walls on the short wing. The other two check twist and radial balcony spacing. The Babylon.js viewer rendered these generated meshes in Chromium WebGL.

![Second-floor sections in perspective and plan](sections.jpg)

Set the cut to 2 and select Green balconies, Zinc and limestone and Paper lantern, respectively. Pale reflective fascia initially hid the partition edges in plan. The inside walking surface now has its own diffuse finish. Close inspection also caught an unsupported lantern at a pointed roof apex. The deck sizing check in the roof suite now covers this at every LOD. [Interior views](interior/circulation.jpg) isolate stairs and landings at eye height.

## Choosing a plan

[Controls and defaults](controls.md) lists the 96 construction pins. The browser exposes them in nine groups alongside its three representation controls. A section is a separate ground entrance with a vertical stair stack. `sections` counts the first row. An L adds a return, a U adds two, a court mirrors the main row as well, and a cross adds four satellites. `gap` reserves space between detached towers or inside the court. Returns use relative heights. The courtyard may need a longer frontage to fit both end wings. Positive taper narrows the top, negative taper flares it. Setbacks quantise taper, while twist and displacement vary continuously with storey index. Curved fronts reserve a complete entrance even at the finest facet setting. See the [120-case core test and street checks](../../../tests/unit/apartment-massing.test.ts).

In local coordinates +X follows the street, +Y points up and +Z faces the street. The origin is the main section centre at grade for a single bar. The site frame for a composition is shared across all sections. Edge order is clockwise in XZ. Floor indices start at zero. Every occupied section retains an upright 17 × 13 m rectangle for its common plan. This can broaden curved, heavily tapered and shifted outlines. Exterior-only floors can pinch further. Section spacing reserves the swept envelope, so a moving wing may leave an open gap beside another wing. Each secondary section has independent access. A closed courtyard does not imply an internal passage between neighbours.

The corridor branches into private halls serving 2–4 flats and 1–3 rooms each per floor per section. Mirroring the stair changes the side with the additional flat. A positive room bias shifts the spare span toward the front. The independent [clearance tests](../../../tests/unit/apartment-interior.test.ts) exercise a 0.6 × 1.8 m traveller, including negative controls for a missing tread, missing support and a blocked landing. No furniture, cab motion, door animation or live character controller is supplied. `interior=false` closes the leaves, fills the plates, removes the visitor ports and skips room layout. Occupied Near builds create all selected interiors eagerly. A lower visual level retains the entrance apertures and the prepared physical contacts of the same asset.

### Appearance and observation

A style is a continuous independent influence. Multiple weights can sum to more than one. Roof choice is discrete, while pitch, shade depth, bay spacing and detailing continue to blend. [The geometry regression](../../../tests/unit/apartment-style.test.ts) fixes the colours and seed, then measures stock at two nonzero strengths for each influence. Weathering also changes window damage, dims lights and changes surface roughness. The inspector exposes six optional paint overrides. PBR finishes use scalar albedo, roughness, metallic response, clear finish, opacity and emission. The worker stores physical substrate and optical response independently of viewer shading. Painted glass can therefore remain physically present when transparent. Glass transmittance falls from 0.81 to 0.28 with age.

The observation hierarchy starts at ApartmentBuilding, then ResidentialSection, Storey, an apartment or wall assembly and the actual surfaces. Each typed stock occurrence has a stable owner path. A surface range maps actual indices back to an owner and finish, even for multiple leaves sharing one GPU batch. Logical group parents such as Room have no fabricated visible surface. The [independent entrance and glass probes](../../../tests/integration/assets/apartment-openings.test.ts) check triangle hits and solid volumes in both street orientations. Curved slab contacts use conservative box strips along the outer boundary. Wells are removed before subdividing the slab. Access is tested in the reference geometry. The distance skins are for external viewing.

### Representation cost

Near carries partitions, treads, handles, individual bars, glazing and relief. Mid drops the indoor geometry and fine joinery. Far retains the profile and primary openings, suppresses fine ornament and uses oriented outside faces for expensive upper-storey runs. The SDK exposes conservative bounds across all three schedules. Its lower-level error estimate is a full bounding diagonal. The common stock compiler groups surfaces by finish. No per-window Babylon scene nodes are created.

The following are measured triangle counts for the gallery seeds. The rightmost columns count Near vertex and index buffer bytes and Near geometry batches. They exclude recipe metadata, transient worker allocations, MSAA and GPU memory.

| Example            |   Near |    Mid |   Far | Near bytes | Batches |
| ------------------ | -----: | -----: | ----: | ---------: | ------: |
| Amber Avenue       | 44,828 | 38,324 | 6,618 |  2,420,712 |      12 |
| Green balconies    | 31,080 | 20,924 | 5,076 |  1,678,320 |      15 |
| Quarter turn       | 30,564 | 21,204 | 3,606 |  1,645,464 |      11 |
| Zinc and limestone | 39,092 | 23,212 | 4,626 |  2,110,968 |      16 |
| The drum           | 59,056 | 50,260 | 9,914 |  3,178,272 |      12 |

For S wings, F floors and E wall edges, the neighbouring footprint and blocked-face checks cost up to O(S² F E²), before aperture and room stock. Memory scales with the emitted inventory plus typed buffers for the requested representation. Worker guards bound one survey to 240 section-storeys, 2,400 wall runs and 43,000 scheduled pieces checked at storey boundaries. The SDK independently limits construction to 8,192 records and [3 MiB of canonical prepared data](../../../packages/asset-sdk/README.md#prepared-assembly-size), with separate budgets for materialisation. See [P16](../../../docs/PROJECT_ISSUES.md#p16). The workbench can display an occupied 100-storey, 400-flat study. A single SDK record cannot store all its contacts and labels. The SDK returns `Unknown / BudgetExceeded` for this case. In production request smaller assets or disable the interior for distant skyline buildings. Gallery success alone cannot certify a World transaction or a phone frame budget.

### What if the brief changes?

The common problem is preserving a physical route while the design changes around it. A mirrored street walk-up and a rotating oval share the same stair and partition reservations, aperture sweep and mesh compiler. Closing the plan removes the demand for entrance ports. Blocking the remaining stair opening fails the independent sweep. Another compatible supplier needs its own verified catalog pin, operation and geometric evidence. It does not need a new viewer or prompt dispatch branch. The floor fitter depends on convex individual sections, and composes concave buildings from multiple sections. The gallery examples contain only input data.

The [registry tests](../../../tests/integration/assets/apartment.test.ts) check replay, catalog selection, invalid inputs, a limited site, a 100-storey exterior and cancellation. The [house tests](../../../tests/integration/assets/house.test.ts) replay historical pins. Run the commands below from the repository root. These checks are provider evidence for the [goal-driven gates](../../../docs/GOAL_DRIVEN_GENERATION_PLAN.md#acceptance-gates). Global rule activation, alternate-supplier planning, cross-provider retries and authoritative publication remain outside this operation. No full GD01–GD06 pass is claimed.

```sh
npm run test:builder -- --provider apartment
npx vitest run tests/unit/apartment-*.test.ts tests/integration/assets/apartment*.test.ts
npm run test:browser -- apartment.spec.ts
```

### Site shared core

[This optional Site profile](../README.md#shared-apartment-access) uses a
single straight 23–26 × 18–20 m wing on a dry parcel of at least 31 × 25 m.
The ground floor meets the approach 45 mm above grade. Two to four storeys
rise 2.95–3.30 m each. Richness trades four smaller cells per floor for two
larger ones; period shifts the partition station and façade treatment.
The seed can reflect the circulation well without moving the street door.

[The host](shared-core.ts) opens the real double entrance, keeps the
ground slab intact, and cuts only the approved rectangle from each upper
220 mm deck. [Readback](measure-core.ts) measures the retained strips,
soffits, aperture rims, folded leaves and jambs at both detail tiers.
[Levels](../../levels/site/README.md#shared-circulation-on-retained-decks)
supplies the common route and room walls, not another floor or outer shell.
The initial `built:1.3.0` edition supplies empty single-room cells.
Its [opt-in successor](../README.md#furnishing-a-private-cell) can bind
separate furniture to a particular floor and cell. Neither includes lift
service, multi-wing plans or arbitrary towers. The Gallery and
exterior-only editions do not use this opening policy.

The [stepped editions](../README.md#stepped-apartment-wings) partition
the [ground finish](slab.ts) around a single tread rather than laying a
second surface over a solid plinth. The tread fills the centre; the host
keeps both 290 mm edge strips, underside and rim. On the upper floors
the original slab ends are the landings. Each end supplies the two
triangles of an actual floor panel, not an extra cap. The [reader](measure-core.ts)
checks their extent against the slab, its cut and the guest's ground
tread. The cutaway below shows the earlier incline edition.

![CPU cutaway of the cold-restored apartment wing](shared-core-cut.jpg)

CPU diagnostic cutaway of the cold-restored three-storey test wing: the
camera cuts away the roof to show the retained deck, room openings and
shared incline. This is not a Babylon render or a mobile performance test.

![Cold World exterior stock in Babylon](private-units-exterior.jpg)
![View of the furnished private room from the corridor](private-units-doorway.jpg)

Babylon.js/Chromium diagnostics of transferred near-tier stock after
cold restore. These are geometry inspections, not a Player UI or mobile
performance measurement.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Apartments · Amber Avenue**

![Apartments, Amber Avenue, rendered in the asset inspector](../previews/hd/apartments.jpg)
