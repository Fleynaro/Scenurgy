# Commercial and public buildings

[Buildings](../README.md) · [Builder requirements](../AGENTS.md) · [Asset SDK](../../../packages/asset-sdk/README.md)

## Try a design

Open **Models → Buildings → Commercial** in the [model library](../../../apps/client/gallery/README.md). Choose **Browse 36 presets** and select a [thumbnail](thumbnails.jpg). The inspector groups [111 editable construction controls](controls.md) by purpose, site, form, style, facade, roof, interior, surfaces and colours. A preset fills a draft. Every field remains editable. Apply the draft with **Regenerate**.

- Start with **Lantern Arcade**. Set **Geometry detail** to Near and **Cutaway storey** to 2. Inspect the paired banks of six shops on each retained floor, then turn off the lift shaft. A value of 0 restores the exterior. The cut is one-based, including the street level.
- Start with **Copper Crossing** to see distinct wing heights, a common podium and two elevated links. Raise the twist and mirror the second wing. Straight docking faces remain aligned with the bridge floor.
- Start with **Helix Exchange**. Hold its seed and colours fixed. Increase the mid-height bulge, reverse the twist, then compare the silhouette with a lens section. The high-rise presets start with empty interiors disabled to keep the recipe compact.

The [gallery descriptor](gallery.ts) passes the same schema to the per-model prompt translator. For example, ask for a four-storey hotel with a glazed atrium, an open lobby, two rooms per bank above it, Gothic arches and a second-storey cut. One possible patch follows. The [relay test](../../../tests/unit/commercial-gallery.test.ts) verifies the contract and rejects invalid patches offline. A configured external provider remains responsible for the language interpretation.

```json
{
  "kind": "patch",
  "values": {
    "purpose": "hotel",
    "floors": 4,
    "interior": true,
    "plan": "mixed",
    "atrium": true,
    "roomsPerWing": 2,
    "gothic": 0.7,
    "lod": "near",
    "cutaway": 2
  }
}
```

## Construction contract

The [parameter domain](parameters.ts) describes one urban building or a group on a single site. Sparse requests are expanded before preparation. Unknown keys, invalid choices, nonfinite measurements and fractional counts are rejected. The [field helpers](fields.ts) preserve literal choice unions. Inspector steps constrain editing while direct continuous inputs may have finer resolution. Style weights are independent and can sum to more than one. The domain is shared by the three design operations.

- [Facades](facade/README.md) place wall apertures and relief around reserved entrances and partition stops.
- [Interiors](interior/README.md) plan the public crossing, empty rooms and vertical wells.
- [Roofs](roof/README.md) support the crown on the terminal floor profile.

The common invariant is a fixed circulation zone inside moving floors. An asymmetric pair of counter-twisted towers with a common podium, a skybridge and a glazed court should preserve an aligned, supported crossing. Changing the street name, seed, use or era cannot be a reason for a different circulation algorithm. A solid placed across that crossing must fail the clearance test.

Run `npx vitest run tests/unit/commercial-parameters.test.ts` from the project root to check scalar admission against the same inspector and model-prompt contracts. Registration, geometry and rendering are separate from parameter admission.

## Design studies

External references inform proportion and structure only. The generator uses no downloaded models or facade bitmaps.

- [Rome, Pantheon](https://direzionemuseiroma.cultura.gov.it/en/pantheon/) for the portico and the relationship of a dome to a drum.
- [Milan, Galleria Vittorio Emanuele II](https://www.milano-italia.it/en/places/galleria-vittorio-emanuele-ii) for the scale of covered retail walks and glazed vaults.
- [Paris, Centre Pompidou](https://www.centrepompidou.fr/en/centre-pompidou-is-transforming-itself/an-iconic-architecture) for legible outer structure.
- [Abu Dhabi, Al Bahr Towers](https://facademap.cbe.berkeley.edu/building/al-bahr-towers/) for geometric sun screens. The model uses static shading.
- [Shanghai Tower](https://www.gensler.com/projects/shanghai-tower) for varying section, taper and rotation about a fixed core.
- [Singapore, Marina Bay Sands](https://www.arup.com/projects/marina-bay-sands-integrated-resort/) for shared facilities and elevated connections between separate towers.

[Massing](massing.ts) builds a row of convex sections. An L adds a deep return at one end, a U at both ends, and a comb at alternate bays. Compound forms join at grade. Each floor can rotate, translate, flare, pinch, step or oscillate independently of the vertical circulation zone. The hull includes the fixed 22 × 18 m core when occupied and straight docking faces on selected bridge landings. The clearance between towers is measured after deformation. [The profile tests](../../../tests/unit/commercial-massing.test.ts) check 140 combinations against the edge half-spaces.

[Connections](links.ts) span adjacent wall faces at their common finished floor height. Each podium level has a full-depth hall. Elevated walks occupy narrower floor bands. Adjacent cores must share the same landing records. The [link test](../../../tests/unit/commercial-links.test.ts) measures the endpoints of all five decks between two unequal twisted stacks, including their cutaway.

[Materials](materials.ts) assign substances separately from paint. Six swatches blend in artist sRGB space or take manual colours. Luxury changes polished stone and trim. Technology adjusts glass clearcoat and accent emission. Abandonment attenuates power quadratically and adds distinct glass, steel and mineral wear. The [material matrix](../../../tests/unit/commercial-materials.test.ts) checks every role and style at both ends of the wear scale. [Seed derivation](variation.ts) scopes per-occurrence noise to the installed provider version, world seed and feature identity.

[The 36 design studies](examples.ts) are editable data. They cover all 13 uses, from a single shop to civic groups, occupied shopping galleries, hotels and skyline studies. The [admission test](../../../tests/unit/commercial-examples.test.ts) checks every preset against the exact slider intervals and the SDK decoder.

[Survey](survey.ts) operates in right-handed metres with Y up and +Z toward the street. A signed edge projection excludes partition ends from glazing. Floor plates cover the hull of the adjacent envelopes. A marked portal reserves an actual interval in the support wall. The common plan drives exterior window placement at every level. Only Near emits occupied interior geometry. An exterior roof light still has an aperture under its glass on all three levels. The workbench can remove upper floors without modifying the sealed recipe.

[Construction](construction.ts) supplies the [shared compiler](../construction.ts) with the tower schedules. ID paths descend through a wing, storey, wall, window and pane or through an interior, lobby, stair and tread. Solid stock yields oriented boxes. Floor contact strips conservatively approximate the boundary after subtraction of holes. Only buildings with interiors advertise entry ports. Support is a level site charged at a nominal 5 kN per gross square metre. The physical assembly is static and has no fracture simulation.

Run `npx vitest run tests/unit/commercial-survey.test.ts` to validate the reference hierarchy for every study, vary style geometry at fixed colour and inspect the differences between cutaway and external representations. Initial Babylon inspection of the office helix, mall, paired hotel, civic hall, rotunda and L-shaped customs building used perspective and five orthographic views at Near, Mid and Far.

## Asset SDK

[CommercialBuilder](builder.ts) implements the stateless worker contract. [linkCommercial](index.ts) admits Buildings 1.2 and the subsequent 1.3 catalog with industrial buildings. Each worker links the exact requested pin. The earlier housing catalogs stay installed for replay. The immutable recipe includes every validated control and the variation word. Resolve the operation by `buildings:CommercialBuilding` and `buildings:commercial` in the common registry. Pass scalar construction assignments under `params`. The seed and feature belong to the worker envelope. View settings are excluded. The worker reports invalid inputs, cancellation, unsupported levels, insufficient site bounds and exhausted budgets separately. A committed recipe retains the same contacts across visual levels. Public tests use the host observation path and a separately linked cold worker.

The ownership chain includes the functional wing use, such as a market hall, hotel or bank. It is a construction label, never a guarantee that an observer has recognised that use. Glass has distinct transmissive slots and solid contacts. A broken pane loses both its shape and its contact. The [independent site probe](../../../tests/unit/commercial-crossings.test.ts) traverses the occupied circulation network using measured box poses. The [registry probe](../../../tests/integration/assets/commercial.test.ts) checks indexed display and threshold hits on all three levels, including a closed-door control.

## Level of detail and limits

Near generates the complete selected layout eagerly when `interior` is true. The main entry leaves fold away, the facade omits the wall inside their clear opening and the room partitions leave open jambs. The disabled setting closes the entry and omits the interior and its ports. Lifts are closed, empty shafts. Use the two stair flights and turning landing for vertical travel. The provider has no furniture, lift animation, character controller, roof access or lazy construction. Exterior terrain must meet the threshold.

Mid drops the occupied geometry, fine fittings and secondary surface relief. Far keeps the massing, main apertures, primary glazing, bridge silhouettes and reduced roof sections. The static construction retains contacts and ports independently of visual detail. Use Near for entry and navigation. The public SDK prepares the semantic and physical description before a visual level is requested. The build operation emits only the selected buffers. A [gallery cut](preview.ts) hides transoms at the exposed level and gives floors a matte inspection finish. Neither change is serialized.

The [36 studies](examples.ts) were prepared through the public registry using their gallery seeds and feature `buildings:commercial`. These are observed minima and maxima across 108 builds. The buffer column includes positions, normals and indices. Mesh batches are grouped by finish, with primitive ranges mapped back to the individual parts.

| Level |    Triangles |    Geometry bytes | Mesh batches |
| ----- | -----------: | ----------------: | -----------: |
| Near  | 2,388–94,260 | 128,952–5,362,992 |        10–17 |
| Mid   | 1,752–54,240 |  94,608–2,928,960 |        10–13 |
| Far   |   804–11,940 |    43,416–644,760 |         7–11 |

Each study reduced triangle count and geometry bytes at both transitions. Static records ranged from 359 to 6,030, with a maximum canonical recipe size of 1,293,655 bytes. These are single-asset counts. Draw passes, transparent overdraw, shader cost and runtime memory on a phone need separate device measurements.

One design can request 1–120 storeys per wing. The combined workload guards bound the sum to 260 storeys and 2,700 wall runs. The survey also checks 48,000 shapes during assembly. A sealed recipe allows at most 8,192 construction records under the shared SDK limits. Simultaneous maxima can exceed these limits, particularly with occupied high-rise cores. The worker returns `BudgetExceeded` in that case. Reducing the number of wings, facets or occupied levels reduces the cost. Flat sites, convex individual sections and a common 22 × 18 m circulation reserve for occupied towers constrain extreme deformations. Concave outlines are built by joining wings. Curves are faceted. Horizontal contacts use strips inside the deck perimeter, so the extreme edge on a curved wall can have a narrow unsupported margin.

## Babylon inspection

[Exterior comparison](levels.jpg) groups Helix Exchange (3127), Copper Crossing (8221) and Ivory rotunda (2403). In each group the rows are Near, Mid and Far. Columns show perspective, front, right, back, left and top. The same six cameras also covered Lantern Arcade, Forum steps, Sun compass and City under glass. Compare the crossing ends and the roof perimeter as smaller lattice and rib details drop away.

[Interior sections](sections.jpg) show Near, interiors enabled and cutaway 2. The top pair of rows shows Lantern Arcade, Copper Crossing and Customs house. The lower pair shows Ocean liner, Dune hall and City under glass. Each pair starts with a perspective view and ends with the plan. The [stair detail](interior/circulation.jpg), [facade elevations](facade/elevations.jpg) and [roof profiles](roof/inspection.jpg) isolate the local assemblies.

These are captures of the workbench Babylon viewer in Chromium using software rendering, daylight, grid off and rotation off. The contact sheets use 650 × 520 source frames for exteriors and 800 × 640 for sections. The [preset sheet](thumbnails.jpg) uses the Near perspective of each design in catalog order, cropped centrally and reduced to 280 × 224 per tile. The inspection host disabled gamepad discovery during capture because its headless shell lacks a working device service. Rendering, camera controls, generation and picking use the application code.

The [browser test](../../../tests/browser/commercial.spec.ts) loads the card in both development and production, downloads the six camera views at every level, decodes a preset tile, cuts the arcade and removes its interior. Run from the repository root with the project Node version and installed Chromium.

```sh
npm run test:builder -- --provider commercial
npx vitest run tests/unit/commercial-*.test.ts tests/integration/assets/commercial.test.ts
npm run build
npx playwright test commercial.spec.ts
```

## Tall commercial frontage in a signed World

The optional `built@1.2.0` [Site adapter](../site.ts) checks the native closed shell's medium representation before allocating triangle buffers. A 10-storey richly trimmed shop previously had a valid ground entrance and complete bearing, yet failed the signed 1.5 MiB page allowance: its 16,326 triangles cost 2,938,576 bytes under the normal conservative debit. For a shell above its detail target, the adapter reuses the facade's existing aperture-aware facing for upper, non-docking elevations. That keeps window/door and material identities, the storey stack, eaves, crown, and full volumetric ground storefront. It does not rescale the building, cap the requested number of floors, turn an interior into a visual-only shell, or change the independent debit.

[Actual World and native readback](../../../tests/integration/player/p20-tall-commercial.test.ts) observe 4,806 street-detail (864,976 charged bytes) and 1,974 Far triangles for the same 10-storey shop on a 35.5 m signed parcel, roof peak +55.05 m above bearing. Both signed levels reappear after a fresh reader verifies the exact style, 3.8 m storey spacing, closed entrance leaves and real approach to the dry road. A second 12-storey Shop request with different orientation and finish reaches +46.16 m, with all twelve slab datums and the same exact approach protocol. A 12-storey Office already reaches +65.73 m in the ordinary Standard reader; its bytes and the old `built@1.0.0` behaviour do not change. A 4 m site pitch cannot promise a commercial footprint on one signed page, and this edition does not enlarge it. No city-wide skyscraper density, habitable interiors in site stock or mobile performance claim follows from these bounded lot checks.


The [optional mixed-neighbourhood proof](../../../tests/integration/player/p20-mixed-neighborhood.test.ts) adds the exact city seam reader, then makes one normal Composer request for three detached homes, two six-storey apartments, two ten-storey shops and a twelve-storey office. All eight exclusive dry foundations cover 132 stations, share one connected paved network, and reappear through eight cold streamed blocks; the largest geometry packet was 1,310,700 bytes. The seamed shop keeps one identity across two native fragments and a full entrance. Its independently clipped foundation covers 448.77 m² with less than 0.001 m² of accumulated indexed surface drift. Withdrawing only that role's seam permission invalidates the retained plan. This is one bounded mixed neighbourhood, not a metropolitan scale or mobile benchmark.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Commercial · Helix Exchange**

![Commercial, Helix Exchange, rendered in the asset inspector](../previews/hd/commercial.jpg)
