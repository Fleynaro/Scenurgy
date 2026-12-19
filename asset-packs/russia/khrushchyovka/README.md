# Khrushchyovka · Хрущёвка

[Russia](../README.md) · [Authoring rules](../AGENTS.md) · [Inputs](parameters.ts) · [Editable examples](gallery.ts) · [Integration tests](../../../tests/integration/assets/russia-khrushchyovka.test.ts)

**Models → Russia → Residential buildings → Khrushchyovka**. Start with a preset or search for Хрущевка, panel housing or Khrushchevka. The eight supplied reference photographs informed proportions, exposed precast joints, stair strips, replacement frames, mismatched balcony cladding, repairs, rooflines and end walls. They were not used as material maps. These are editable interpretations, not claims about particular official building series.

![Near, Ultra HD: five-storey panel block with a flat roof, three entrances and individually enclosed balconies](panel.jpg)

![Near, Ultra HD: warm brick walk-up, pitched standing-seam roof, chimneys and gable vents](brick.jpg)

## Physical interiors

In Models, open **Section plan**, turn on **Build walkable interiors** and regenerate. Choose **Entrance landing** and **Upstairs apartment** for the two eye-height cameras. The equivalent developer input is `decodeBlock({ interior: true, sections: 1, floors: 3 })`. The boolean defaults to false. Disabled optional controls are omitted from ordinary native recipes but supplied explicitly on the complete Models form.

![First flight, landing and adjoining apartment](stairs.png)
![Apartment entrance hall and room openings](flat.png)

[Installation](interior.ts) reflects the [section plan](../interiors/README.md) with the actual entrance side and reserves 290 mm at the front and back and 280 mm at each end. Two flats share a landing. A configured grocery takes the corresponding ground wing. Apartments use 12 mm timber finishes, painted partitions and permanent interior passage openings. Models starts the outside leaf open and retains its hinge. The static SDK uses an open frame with a 2.04 m head and 100 mm total side allowance, and publishes only residential entry ports. The access path stops at the last occupied floor. Roof hatches, lifts and movable apartment doors are outside this scope.

All three levels retain physical floors, stairs and transparent glazing. Mid drops cap trim, Far omits casing and rails. Damage inspection omits the occupied filler and preserves real voids. The SDK still enforces the 8,192 record limit independently of a successful Models preview. No claim about device frame time follows from the capture.

Run `npm run dev -- --port 5186 --strictPort` and `node --experimental-strip-types tools/provider-fixtures/interior-views.mjs russia khrushchyovka 0` from the root, then repeat with index 1. The [Playwright fixture](../../../tools/provider-fixtures/interior-views.mjs) renders both internal views and five exterior cameras in the Babylon HD studio. Preset 0 (seed 5318) measured 65,546 / 43,178 / 26,106 triangles and 4,894,428 / 3,196,956 / 1,782,140 bytes of vertex and index streams in Near / Mid / Far. Review included both contact sheets. Run `npx vitest run tests/unit/regional-section.test.ts tests/integration/assets/russia-khrushchyovka.test.ts tests/integration/assets/russia-housing-layout.test.ts` for the geometry, entry, SDK, damage and closed-stock regressions.

## How it is built

1. [Survey](survey.ts) uses right-handed metres with the origin at the footprint centre on grade, +Y up, +Z towards the street. Each of the `sections` repeats one stair module and two equal runs of apartment bays. Width is `sections × (coreWidth + 2 × bays × bayWidth)`. The occupied volume rises from `plinth` to `plinth + floors × storeyHeight`. A flat deck carries its own parapet; the pitched ridge rises by `depth/2 × tan(pitch)` above the wall plate. Eaves extend the roof slope, not the rise.
2. [Elevations](elevations.ts) use an outward chart per side. The end grid may be blind, centred or offset, independent of the two long facades. At Near, four wall returns leave a real opening; frames, sills, transoms and glass lie inside the reveal. A balcony stack is selected by bay and section. Each floor then chooses its own replacement joinery, clad or open guard, glazing and cover. A variation seed hashes feature addresses; adding a vent does not reroll a balcony.
3. [Finishes](finishes.ts) declare physical stock independently of paint. Concrete has fine aggregate. Choosing brick on either side suppresses that side’s panel joints (the joint widths are retained for changing back) and sharply reduces panel-scale repair tint. Brick uses staggered courses; weathered steel and intact enamel differ in roughness and metal content. Intrinsic lot tint, age, dirt, corrosion, replacement rate and glass haze are separate. No baked lighting. The [shared material path](../../../apps/client/gallery/rendering/README.md) reduces to tint/PBR in Eco, adds filtered pigment and roughness in Standard, fine relief in HD, and a higher-frequency band in Ultra HD. Quality never alters the floor plan or geometry LOD.
4. **With interiors disabled, window depth is optical.** Only intact apartment and stair panes receive stable opening keys. Eco and Standard use closed tinted glass; HD adds view-dependent room parallax, Ultra HD adds a nearer layer. Transparent balcony enclosures remain distinct. Entering destructible inspection disables the implied room to avoid ghost interiors. There is no navigable flat, corridor or artificial room behind each balcony.
5. The [SDK operation](index.ts) is `russia:khrushchyovka`; its root type is `russia:Khrushchyovka`. The hierarchy descends through section, storey, bay and opening to named windows, glass, frames, handles, drains, treads and cladding. For example `front.s0.f1.right1.window.pane` is distinct from its wall. The surveyed foundation, opaque mass and projecting contact stock are anchored to a required level site. The exterior does not advertise a passage. Each entrance has its own post-build leaf control in Models, hinged at its left jamb with the handle following. Only the exterior-only recipe retains the closed backing.
6. **Damage is opt-in in Models only.** The foundation remains fixed; glazing is brittle and separate from its frame. Occupied, unmodeled flats have one closed masonry core inset from the facades. The shared runtime handles repeated cuts, bounded sections and remaining support; neither structural certification nor damage persistence in saved Worlds is implied. The focused suite probes repeated end-wall cuts at all three levels and a pane independently of the door. Late debris motion and every possible edited fracture pattern have not been verified.

**Near → Interact → Entrance lamp** exposes one independently addressed
dimmer per installed porch. The slider changes only its warm luminous lens,
not neighbouring lamps or shared trim. No projected light or static halo is
added. There is no lens at Mid/Far; fractured inspection does not publish
live controls for pieces of a broken lamp.

## Presets and controls

The examples include pale panels, warm silicate brick, painted ochre with green guards, a three-storey brick walk-up, faded timber retrofits, renovated lemon plaster, open rails on cream brick and a sheet-roof study. They are ordinary [value records](gallery.ts). For a compact hybrid try the first preset, set `sections=1`, `finish=brick`, `seam=0`, `endFinish=plaster`, `roof=gable`, `roofing=metal`, `pitch=21`, `frontRate=1`, `interval=1`, `enclosure=0.3` and adjust the swatches.

The [schema](parameters.ts) is authoritative for ranges, increments and sparse SDK defaults. A preset can override defaults. `seed` (1–99,999), `lod` (near, mid, far) and `destructible` (off by default) are Models controls in addition to the construction and finish fields below. Scalar frequencies and blends use 0–1; counts are integral. Swatches are packed sRGB, displayed as hex.

### Section plan

| Control        | Meaning                          | Domain      | Default |
| -------------- | -------------------------------- | ----------- | ------- |
| `sections`     | Entrance sections                | 1–8         | 3       |
| `floors`       | Storeys                          | 2–6         | 5       |
| `bays`         | Apartment bays per side of stair | 1–4         | 2       |
| `bayWidth`     | Apartment module                 | 2.8–4.5 m   | 3.25    |
| `coreWidth`    | Stairwell module                 | 2.5–3.8 m   | 2.8     |
| `depth`        | Block depth                      | 9–15 m      | 11.4    |
| `storeyHeight` | Floor to floor                   | 2.65–3.3 m  | 2.8     |
| `plinth`       | Raised ground floor              | 0.36–1.4 m  | 0.82    |
| `endWindows`   | Window stacks on each end        | 0–3         | 1       |
| `endOffset`    | End stacks offset                | -1–1        | 0.22    |
| `endWidth`     | End opening width                | 0.75–1.95 m | 1.23    |

### Wall construction

| Control       | Meaning                 | Domain                   | Default  |
| ------------- | ----------------------- | ------------------------ | -------- |
| `finish`      | Facing                  | concrete, brick, plaster | concrete |
| `endFinish`   | End facing              | concrete, brick, plaster | concrete |
| `seam`        | Panel joint width       | 0–0.1 m                  | 0.043    |
| `endSeam`     | End joint width         | 0–0.1 m                  | 0.032    |
| `courses`     | Panels per blind end    | 1–6                      | 4        |
| `seamDepth`   | Grout setback           | 0.005–0.06 m             | 0.022    |
| `stairBand`   | Stair strip contrast    | 0–1                      | 0.22     |
| `beltHeight`  | Horizontal trim         | 0–0.22 m                 | 0.035    |
| `ventilation` | Basement vent frequency | 0–1                      | 0.68     |
| `gasPipe`     | Painted utility line    | 0–1                      | 0.55     |
| `pipes`       | Downpipes per section   | 0–2                      | 1        |

### Age and repair

| Control     | Meaning                  | Domain | Default |
| ----------- | ------------------------ | ------ | ------- |
| `age`       | Age · fade and oxidation | 0–1    | 0.55    |
| `grime`     | Surface dirt             | 0–1    | 0.68    |
| `wear`      | Worn finish              | 0–1    | 0.52    |
| `repairs`   | Replacement panels       | 0–1    | 0.1     |
| `mottling`  | Panel tone scatter       | 0–1    | 0.55    |
| `rust`      | Corrosion on steel       | 0–1    | 0.38    |
| `roughness` | Wall roughness           | 0.45–1 | 0.86    |

### Windows

| Control         | Meaning               | Domain       | Default |
| --------------- | --------------------- | ------------ | ------- |
| `openingWidth`  | Window width          | 1.12–2.1 m   | 1.58    |
| `openingHeight` | Window height         | 1.15–1.68 m  | 1.46    |
| `sillHeight`    | Sill above floor      | 0.68–0.92 m  | 0.84    |
| `reveal`        | Window recess         | 0.06–0.24 m  | 0.145   |
| `frame`         | Frame section         | 0.038–0.11 m | 0.069   |
| `replacement`   | PVC replacements      | 0–1          | 0.57    |
| `transoms`      | Top vents             | 0–1          | 0.54    |
| `triple`        | Three-light glazing   | 0–1          | 0.43    |
| `paneRatio`     | Narrow sash fraction  | 0.28–0.49    | 0.37    |
| `glassHaze`     | Clouding on glass     | 0–1          | 0.16    |
| `stairWidth`    | Landing window width  | 0.84–2.05 m  | 1.32    |
| `stairHeight`   | Landing window height | 1.12–2.1 m   | 1.65    |

### Balconies

| Control        | Meaning                      | Domain      | Default |
| -------------- | ---------------------------- | ----------- | ------- |
| `frontRate`    | Street-side stacks           | 0–1         | 0.65    |
| `rearRate`     | Yard-side stacks             | 0–1         | 0.93    |
| `interval`     | Stack spacing in bays        | 1–4         | 2       |
| `offset`       | First balcony bay from stair | 0–3         | 1       |
| `startFloor`   | Lowest balcony floor         | 1–7         | 2       |
| `balconyWidth` | Balcony / bay width          | 0.62–0.98   | 0.87    |
| `projection`   | Cantilever                   | 0.7–1.48 m  | 0.96    |
| `parapet`      | Guard height                 | 0.86–1.17 m | 1       |
| `enclosure`    | Glazed retrofits             | 0–1         | 0.52    |
| `solidGuard`   | Clad lower guards            | 0–1         | 0.73    |
| `retrofit`     | Mismatched cladding          | 0–1         | 0.67    |
| `railCount`    | Pickets per open guard       | 6–17        | 11      |
| `lights`       | Enclosure panes              | 3–6         | 4       |
| `hoods`        | Top balcony hoods            | 0–1         | 0.72    |

### Roof and services

| Control         | Meaning                 | Domain          | Default  |
| --------------- | ----------------------- | --------------- | -------- |
| `roofAccess`    | Stair access on flat roofs | auto, hatch, headhouse, none | auto |
| `roof`          | Roof form               | flat, gable     | flat     |
| `pitch`         | Pitch                   | 7–28 °          | 14       |
| `overhang`      | Eave projection         | 0.15–0.7 m      | 0.37     |
| `parapetHeight` | Flat roof upstand       | 0.12–0.65 m     | 0.28     |
| `roofing`       | Covering                | membrane, metal | membrane |
| `ribPitch`      | Standing seam spacing   | 0.15–0.82 m     | 0.38     |
| `vents`         | Vent stacks per section | 0–4             | 2        |
| `ventRise`      | Stack height            | 0.54–1.7 m      | 0.88     |
| `aerials`       | TV aerial frequency     | 0–1             | 0.42     |
| `atticVents`    | Louvres per gable       | 0–3             | 2        |
| `guardHeight`   | Roof safety rail        | 0–0.85 m        | 0.42     |

### Entrance

| Control       | Meaning          | Domain      | Default |
| ------------- | ---------------- | ----------- | ------- |
| `entranceSide` | Residential stairs | `front` / `rear` | `front` |
| `doorWidth`   | Entry leaf width | 0.83–1.26 m | 1.05    |
| `canopyWidth` | Porch width      | 1.8–2.46 m  | 2.31    |
| `canopyDepth` | Porch depth      | 1.12–2 m    | 1.52    |
| `canopySlope` | Canopy slope     | 0–9 °       | 3       |
| `stairRise`   | Target step rise | 0.12–0.21 m | 0.16    |

`rear` puts the occupied stair cores, leaves and their full-height porch assemblies on the courtyard elevation (-Z). The optional grocery remains on the street elevation (+Z), with its own stair and entrance. The cold [approach survey](../urban/entrances.ts) signs normals and clearances in asset metres; the [independent shape measure](../urban/measure.ts) checks both directions from the actual pieces. The [game contact proof](../../../apps/client/games/drive/street-walk-up.ts) retains solid occupied and overhead volumes, with bounded clearance only along verified flights. A complete, measured ground path is still the separate site planner’s responsibility. See the [native regression](../../../tests/integration/vector/russian-dual-front-stock.test.ts) for Near/Mid/Far treads, contrast with ordinary stock, and negative controls.

### Palette

| Control           | Meaning              | Domain | Default |
| ----------------- | -------------------- | ------ | ------- |
| `wallColour`      | Wall                 | sRGB8  | #bfbdb2 |
| `endColour`       | End wall             | sRGB8  | #aba89f |
| `jointColour`     | Panel sealant        | sRGB8  | #858177 |
| `plinthColour`    | Foundation           | sRGB8  | #565650 |
| `frameColour`     | Modern frames        | sRGB8  | #e2dfd2 |
| `timberColour`    | Original timber      | sRGB8  | #9c724c |
| `glassColour`     | Glass                | sRGB8  | #647680 |
| `roofColour`      | Roof                 | sRGB8  | #515457 |
| `metalColour`     | Galvanized steel     | sRGB8  | #939692 |
| `entryColour`     | Entry                | sRGB8  | #354a42 |
| `balconyColour`   | Balconies            | sRGB8  | #769587 |
| `alternateColour` | Replacement cladding | sRGB8  | #b98463 |
| `bandColour`      | Stair strip          | sRGB8  | #e4dec5 |

**Dependencies.** With no end windows, `courses` chooses the blind end grid. End offset is bounded by the remaining reveal width. Joint widths of zero remove seals. `stairBand` mixes the wall and band swatches. Balcony `offset` is zero-based from the stair and wraps within available bays and interval. `startFloor` is one-based; choosing a higher floor than the roof disables balconies. Temper the front and rear stack rates separately. Enclosed balconies require lower guards; only open ones can omit infill. Rib spacing applies to pitched sheet roofs; pitch and attic louvres are inactive on flat roofs. Canopy dimensions also set the landing area; step count rounds up so actual rise never exceeds its target.

## Cost and reproduction

The following captures and geometry counts are the recorded baseline before roof maintenance access was added (first preset, seed 5318):

| Geometry | Triangles | Vertices | Geometry bytes | Material batches | Retained detail                                                              |
| -------- | --------: | -------: | -------------: | ---------------: | ---------------------------------------------------------------------------- |
| Near     |    42,156 |   84,312 |      3,175,368 |               18 | Openings, sills, guards, individual folds, braces, clips, vents and aerials  |
| Mid      |    12,410 |   24,820 |        843,388 |               17 | Front panels, pane and sash proxies, fewer pickets, simplified service stock |
| Far      |     2,956 |    5,912 |        197,768 |               16 | Facade and pane sheets, balcony slab, supported rail and glass, roof masses  |

The two 1536×864 Babylon/Chromium captures above use the shared daylight landscape context. Panel: 18 geometry + 2 stage draws. Brick: 31,130 triangles, 2,327,052 geometry bytes, 17 geometry + 2 stage draws. Both used Ultra HD, a 2,048 shadow size, 16× requested anisotropy, 32,760 probe bytes and zero builder texture-map uploads: stock and rooms are procedural shaders. Measured bytes exclude semantic metadata and unreported GPU allocations. These are not mobile timings.

Large custom configurations can exceed independent SDK record limits or the 300,000-triangle damage budget. A stress case with eight six-storey sections and 768 enclosed balconies remained under 50,000 triangles at Far. Prefer smaller sections as separate operations if a sealed recipe exceeds its admission budget; use Mid or Far for very large damage previews.

From the repository root with dependencies installed and Playwright Chromium available:

```sh
npx vitest run tests/integration/assets/russia-khrushchyovka.test.ts
node tools/provider-fixtures/asset-review.mjs /tmp/khrushchyovka-review asset-packs/russia/khrushchyovka/views.json
```

Use a fresh output directory. The [capture plan](views.json) includes the two overviews and a close view of wood, coated frames, room depth and balcony glass.

### Flat-roof maintenance access

[Roof access](roof-access.ts) selects one stair landing per group of sections spanning up to 52 m. `auto` keeps low walk-ups on sheet-metal hatch curbs; taller blocks may have masonry stair headhouses, weighted by facing and repairs. A block uses one construction order. The metal cap slopes away from the parapet, with a folded return; headhouse doors face along the roof. Footprints respect the existing stack row and the parapet on the shallowest admitted roof. Access is exterior stock, not an open passage into a modeled stairwell. The large forms and material roles survive all geometry tiers; hinges and drip trim drop at Far. `none` or a gabled roof preserves the earlier stock exactly. These fixtures never alter an entrance, ground support or approach. Per installed unit the tested Near/Mid increment is 44 triangles; Far adds 20 triangles for a hatch or 32 for a headhouse. Neither variant adds a draw in the measured one-section panel recipe. See [the multi-seed geometry tests](../../../tests/integration/assets/russia-roof-access.test.ts).

### Compact lower open balcony guards

An open cantilever still uses the original slab, front rail and both posts. The
lowest front balconies constrained to storeys 1–3 can optionally receive real
square steel pickets and slab-supported returns held clear of the wall and glazing in the pedestrian projection.
Profiles reuse the chosen native open-versus-glazed retrofit and existing
picket-count parameter; enclosed balconies, rear elevations, upper floors, doors,
support, Models and World Far remain unchanged. The entire group of eligible
openings on a facade stays coarse if there are more than two. The experimental
full-stock builder `buildWalkUpLowGuards` remains a source comparison; the World
uses `buildWalkUpGuardOverlay` to project only the new steel. One approved
occurrence per uncropped Near/Mid page gets a separate guarded draw after the
existing recess lease. Private primary frontage only: no explicit pins or
secondary courtyard stock. The native steel shadows the building normally but
does not add contact surfaces or collision. See the [page budget and scope](../../generation/README.md).

Typology (not replicas or texture sources): original location photographs at
[Perm, Shosse Kosmonavtov 80](https://domophoto.ru/photo/243349/) and
[Samara, Morisa Toreza 48](https://domophoto.ru/photo/139215/) show different
maintenance and balcony treatments within the 1-464A family. Preserve the
authored mixture of closed renovations and open guards instead of decorating
every bay alike. No real instance's material image, pattern or measurements
are imported from these photos.
