# Commercial and public buildings

[Buildings](../README.md) · [Builder requirements](../AGENTS.md) · [Asset SDK](../../../packages/asset-sdk/README.md)

## Try a design

Open **Models → Buildings → Commercial** in the [model library](../../../apps/client/gallery/README.md). Choose **Browse 40 presets** and select a [thumbnail](thumbnails.jpg). The inspector groups [125 editable construction controls](controls.md) by purpose, site, form, style, facade, roof, interior, surfaces and colours. A preset fills a draft. Every field remains editable. Apply the draft with **Regenerate**.

- Start with **Lantern Arcade**. Set **Geometry detail** to Near and **Cutaway storey** to 2. Inspect the paired banks of six shops on each retained floor, then turn off the lift shaft. A value of 0 restores the exterior. The cut is one-based, including the street level.
- Start with **Copper Crossing** to see distinct wing heights, a common podium and two elevated links. Raise the twist and mirror the second wing. Straight docking faces remain aligned with the bridge floor.
- Start with **Helix Exchange**. Hold its seed and colours fixed. Increase the mid-height bulge, reverse the twist, then compare the silhouette with a lens section. The high-rise presets start with empty interiors disabled to keep the recipe compact.

- Start with **Ivory rotunda** and keep its museum use. Switch the plan to a rectangle, use a flat roof and ribbon windows, set the gallery screen relief to 0.8 and turn off the columns. The upper panes now have a folded stone or metal surround. Leave the entrance clear at grade. Compare with the same volume under a vault, with relief 0 and columns 0.7.
- For a restaurant under a hotel, set Ground floor use to **hospitality**, Street tenant to **bistro**, Entrance sign to 0.85, Street display glazing to 0.8, Shop awnings to 0.7, and Colonnade to 0. Keep the hotel as the host use. Switch to **retail** with **books** for a neighbourhood shop. The [city study](../../generation/resolver/civic.md) explains which plots can receive each use.

- Start with **Riverside sports club** for an arched exercise room. Try the cutaway to see the playing area. **Daylight gymnasium** has an offset low entrance, high glazing and a separate folded roof. See [Sports hall](controls.md#sports-hall).
- Start with **Orchard crossing** for a tall lantern passage with fruit and bread stalls. Compare **Makers’ exchange** for a compact inverted roof with book and ceramic traders. Adjust the covered street width and bay count, then inspect both street crossings in the cutaway. See [Covered market](controls.md#covered-market) for the six independent dials.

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

[The 40 design studies](examples.ts) are editable data. They cover all 14 uses, from a single shop to civic groups, occupied shopping galleries, hotels and skyline studies. The [admission test](../../../tests/unit/commercial-examples.test.ts) checks every preset against the exact slider intervals and the SDK decoder.

[Survey](survey.ts) operates in right-handed metres with Y up and +Z toward the street. A signed edge projection excludes partition ends from glazing. Floor plates cover the hull of the adjacent envelopes. A marked portal reserves an actual interval in the support wall. The common plan drives exterior window placement at every level. Only Near emits occupied interior geometry. An exterior roof light still has an aperture under its glass on all three levels. The workbench can remove upper floors without modifying the sealed recipe.

[Construction](construction.ts) supplies the [shared compiler](../construction.ts) with the tower schedules. ID paths descend through a wing, storey, wall, window and pane or through an interior, lobby, stair and tread. Solid stock yields oriented boxes. Floor contact strips conservatively approximate the boundary after subtraction of holes. Only buildings with interiors advertise entry ports. Support is a level site charged at a nominal 5 kN per gross square metre. The physical assembly is static and has no fracture simulation.

Run `npx vitest run tests/unit/commercial-survey.test.ts` to validate the reference hierarchy for every study, vary style geometry at fixed colour and inspect the differences between cutaway and external representations. Initial Babylon inspection of the office helix, mall, paired hotel, civic hall, rotunda and L-shaped customs building used perspective and five orthographic views at Near, Mid and Far.

## A market you can cross

The open hall has two streets rather than a sealed commercial envelope. [One section plan](passage.ts) drives the [roof](market.ts), [counters](vendors.ts), distant silhouette and the obstacle banks used in the driving and walking games. Four outer paths connect the two axes. Games collide with whole banks of counters, not individual books or produce. Ordinary enclosed markets still use the wall and stair survey. No vehicle or pedestrian actors come with the hall.

The generator checks for a terminal retail plot with full paving, enough room for a three-metre apron, and an at-grade tram catchment or an established central collector. A nearby elevated track alone is not a reason to lease a hall. A zero detail setting suppresses this intervention. [Route probes](../../../tests/unit/vector-market.test.ts) check both streets and the perimeter at 25 cm intervals against generated ground and obstructions, including a junction split across four page owners.

[![A street before and after adding an open hall, plus a second district](covered-market.jpg)](covered-market.jpg)

Babylon WebGL2, HD, 14:00. The first three frames use the same 1.72 m eye and site (Tram boulevard, seed 273, near X 48.30 Z 33.78). Far → Far compares the former shopfront and its kerb poster with the open arcade and the offset poster. Near is the neighbourhood tier, not an isolated gallery render. The last frame is Mixed-use metro, seed 1807 (X −7.829 Z −125.121), where a shallower site produces the valley roof. The local lens kept buildings and trees within 66 m, plus ground and road spans in the same loaded pages. This is a street-use comparison, not a draw-distance or FPS measurement.

Two design references informed the layout: the [Sunday book market at Sant Antoni](https://ajuntament.barcelona.cat/mercats/en/dominical-de-sant-antoni) and the [mix of fresh food traders at Borough Market](https://boroughmarket.org.uk/traders/). Neither plan is a reconstruction of those buildings.

**Rollout check.** From the same post-transit map revision, inspect Market tram ring 418 at (−1,1), (−1,2), (−2,−1), Tram boulevard 273 at (0,0), (−1,0), (1,1), Mixed-use metro 1807 at (−1,0), (−1,−1), (0,1), Hillside homes 909 at (0,0), and a held-out Market tram ring variation 2927 at (−1,2), (1,1), (0,1). Across those 13 complete Near pages, 86 building occurrences remained 86, four of them open markets. The total packet charge changed from 101,844,420 to 101,247,666 bytes. Peak stayed 14,608,388 bytes under the 16 MiB ceiling. This sample targets hard cases and is not an estimate of the citywide share.

## Indoor court by a public walk

A neighbourhood practice hall should open onto a **real public walk or play space**, not a private back garden. The [frontage check](../../generation/urban/club.ts) pairs consecutive plots on the same side of a local street. They must have a continuous fully paved seam and an entrance kerb. A single open plot cannot sponsor two adjoining halls. The [selection rule](../../generation/urban/infill.ts) leaves shops, worksites, walled yards, village homes, landmark sites and graded terraces alone. Zero urban detail disables the intervention.

[One section](gym.ts) sets the artist-facing dimensions, [model](athletics.ts), [skyline](../../generation/urban/skyline.ts) and the two vehicle collision footprints. **SportsHall** has a double-height court and a one-storey **Clubhouse** facing local +Z. Its wing slides away from the walk, but the paired door stays at local x = 0. The sports badge needs a full cladding bay and a clear sightline. Public reception, landing and office glass are independent panes. The [court](court.ts) inside is for visual inspection, not a playable game or a regulation-sized field on every plot. In the generated city the interior is off; collision leaves the corner free but does not simulate indoor play.

Hold the width and depth fixed and alternate the two roof sections. The long-span vault follows a 12-segment parabolic section. The folded canopy has two steep daylight returns. Native Mid removes court equipment and fine glazing detail. Far thins the frame and dispenses with the secondary roof trusses. The batched skyline keeps the entry offset, upper light strip and each fold but drops the sign and ribs. The two studies borrow their programme and sense of scale from [the Gaston Vasseur community gym](https://www.icegem.fr/references/sport-loisir/rehabilitation-et-extension-du-gymnase-communautaire-gaston-vasseur-feuquies-en-vimeu.html) and [Christensen & Co's Hafnia Sports Hall, photographed by Mads Frederik](https://divisare.com/projects/395804-christensen-co-mads-frederik-hafnia-sports-hall). Neither is a replica.

Run `npx vitest run tests/unit/vector-sports.test.ts` for shell dimensions, a cutaway, skyline agreement, retained ground and the public walk at pedestrian height. The walk test uses the actual ground collision index, a 32 cm radius and 25 cm steps up to and across the paving seam, including one seam between adjacent pages. It does not measure accessibility of an entire route across the city.

**Preview costs.** Actual geometry for the unmodified presets at Standard geometry, Whole building. Each cell is **triangles / raw geometry bytes / batches** from [the gallery preview](preview.ts), excluding materials, window resources, interaction state and the renderer. The first two rows complete the open market studies above. These are not draw-time claims.

| Preset | Near | Mid | Far |
| --- | ---: | ---: | ---: |
| Orchard crossing | 17,244 / 931,176 / 14 | 7,116 / 384,264 / 14 | 4,092 / 220,968 / 12 |
| Makers' exchange | 12,276 / 662,904 / 14 | 5,268 / 284,472 / 14 | 2,844 / 153,576 / 12 |
| Riverside sports club | 5,186 / 279,756 / 10 | 3,228 / 173,928 / 10 | 1,848 / 99,696 / 9 |
| Daylight gymnasium | 3,438 / 185,364 / 10 | 2,544 / 137,088 / 10 | 1,548 / 83,592 / 9 |

**Admission and budget check.** From layout revision `6e84ab5`, count unique plot owners on x,z = −3…2 in each of Market tram ring 418, Tram boulevard 273, Mixed-use metro 1807, Hillside homes 909, Snowbound neighbourhood 6225, Beachfront promenade 588 and a separate 2927 variant of the market map. Out of 1,766 candidates on 252 pages, two by a public walk and one by a play garden got the sports programme. In 1807, removing the matching street parcel left a walk alone; it no longer attracts a hall.

For full Near packet charges, use the same drawings in that order at (−1,1); (0,2), (1,2), (2,0); (1,−2), (2,−2); (0,0); (1,1); (0,0); and (−3,2), (0,−2). All 1,305 instance addresses and 75 buildings were retained, including the two former offices and one former apartment that changed programme. At the same sites, total charge dropped from 92,312,266 to 91,444,056 bytes. The peak rose by 288 bytes to 14,177,062 out of 16,777,216. The full 11-page comparison includes the new scalar fields on **all** commercial buildings, not just the three courts. It is a targeted budget check, not an estimate of the citywide mix.

[![Apartment and its replacement sports centre seen from street level and above](neighbourhood-court.jpg)](neighbourhood-court.jpg)

**Left:** original residential plot. **Right:** sports centre with the lower wing slid away from the public walk. Both use Tram boulevard 273, owner (2,0), X 344.193 Z 50.529, yaw 2.92243 rad, at 14:00. Each column is the same two uncropped 640×360 Babylon HD views, at local eyes (−9,1.72,32) and (−14,37,31) m. The review loaded one native Near page and retained all buildings and props within 42 m of the centre, along with the owner’s complete terrain, road and paving layers. Outlying pads can therefore be visible without their buildings; this is not a skyline comparison. Neighbourhood Near uses native Mid for these public exteriors, not the fully furnished Models setting.

## Asset SDK

[CommercialBuilder](builder.ts) implements the stateless worker contract. [linkCommercial](index.ts) admits Buildings 1.2, 1.3 (industrial) and 1.4 (open market and sports kit). Choose the current 1.4 edition for the new programmes. Each worker links the exact requested pin. The earlier housing catalogs stay installed for replay. The immutable recipe includes every validated control and the variation word. Resolve the operation by `buildings:CommercialBuilding` and `buildings:commercial` in the common registry. Pass scalar construction assignments under `params`. The seed and feature belong to the worker envelope. View settings are excluded. The worker reports invalid inputs, cancellation, unsupported levels, insufficient site bounds and exhausted budgets separately. A committed recipe retains the same contacts across visual levels. Public tests use the host observation path and a separately linked cold worker.

The ownership chain includes the functional wing use, such as a market hall, hotel or bank. It is a construction label, never a guarantee that an observer has recognised that use. Glass has distinct transmissive slots and solid contacts. A broken pane loses both its shape and its contact. The [independent site probe](../../../tests/unit/commercial-crossings.test.ts) traverses the occupied circulation network using measured box poses. The [registry probe](../../../tests/integration/assets/commercial.test.ts) checks indexed display and threshold hits on all three levels, including a closed-door control.

## Level of detail and limits

Near generates the complete selected layout eagerly when `interior` is true. The main entry leaves fold away, the facade omits the wall inside their clear opening and the room partitions leave open jambs. The disabled setting closes the entry and omits the interior and its ports. Lifts are closed, empty shafts. Use the two stair flights and turning landing for vertical travel. The provider has no furniture, lift animation, character controller, roof access or lazy construction. Exterior terrain must meet the threshold.

Mid drops the occupied geometry, fine fittings and secondary surface relief. Far keeps the massing, main apertures, primary glazing, bridge silhouettes and reduced roof sections. The static construction retains contacts and ports independently of visual detail. Use Near for entry and navigation. The public SDK prepares the semantic and physical description before a visual level is requested. The build operation emits only the selected buffers. A [gallery cut](preview.ts) hides transoms at the exposed level and gives floors a matte inspection finish. Neither change is serialized.

The [original 36 studies](examples.ts) were prepared through the public registry using their gallery seeds and feature `buildings:commercial`. These are observed minima and maxima across 108 builds. The buffer column includes positions, normals and indices. Mesh batches are grouped by finish, with primitive ranges mapped back to the individual parts.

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

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Commercial · Helix Exchange**

![Commercial, Helix Exchange, rendered in the asset inspector](../previews/hd/commercial.jpg)


### Street-level use and distant elevations

`groundUse` affects only the ground storey. `auto` retains the original gallery design.
`private` raises the sill above one metre; `service` reduces exposed glass further.
`lobby`, `hospitality` and `retail` change the public elevation's glazing and
room assignment. Returns and rear walls do not inherit a shopfront. This
distinguishes a mixed-use address from a fully commercial building; it
does not create an accessible shop or replace modeled floor plans.

The optional `signScript` changes only the procedural lettering of a shop
or café sign, not its door, canopy, windows, glazing, materials or usage.
Latin is the implicit historical default. An explicit Latin override stays
in the authored record, while old records without this new field are left
as-is. Modern Russian **measured** retail and hospitality frontages opt into
unbranded Cyrillic categories. Ordinary offices, houses, historical native
providers and isolated directly authored properties do not acquire a new
shop use. Explicit assignments override the automatic choice.

[The signed 101 street check](../../../tests/integration/vector/russian-storefront-signs.test.ts)
compares the existing two retail doors and sign meshes against the same
prior scene, across all three native tiers. Door anchors, walking samples,
the canopy, installed texture inventory and street meshes are unchanged.
On these two sites the combined owner delta is +904 bytes Near and +832
bytes Mid/Far, for the changed stroke ranges only; this is not a frame rate.

The [course calculator](../courses.ts) supplies the native openings and
the horizon with one pitch, pane width fraction and sill/header pair per
storey type. The distant representation repeats that regular module on
one trapezoid per face. It omits the door, balcony projections, individual
partition stops and the shape of corner returns. No extra triangle per
window or texture per building is needed.

## Entrance review in Metropolis

![Street-level comparison: the previous blank entrance and bedroom windows, a signed grill with dining tables, a folded museum facade and the grill at night](civic-street.jpg)

Babylon WebGL2, HD materials and native Far geometry (LOD 2), four uncropped 960 × 540 views. The top row compares the same street, camera and hour before and after the change. The bottom row shows a museum on another block and the same grill at 23:00. Restaurant tables, displays and mixed lighting behind these windows are optical rooms, not accessible interiors. See the [plot and address audit](../../generation/resolver/civic.md) for the sampling method.

## Occupied vector projection

With explicit `interior: true`, the [registered worker projection](../README.md#occupied-neighbourhoods)
keeps the surveyed openings, decks and damage owners at all three distances.
Office room banks line the public aisle. An open exhibition programme can have no partitions at all.
The ordinary Models cutaway and interactive door settings are independent.
A resident entry is open. It does not require a live door action.

![Occupied ground entrance](resident.png)

Run `node --experimental-strip-types tools/provider-fixtures/interior-views.mjs buildings commercial 0 --resident`
from the repository root with Vite on port 5186. Preset 0 at Near, Mid and
Far produced 256,908 / 256,716 / 219,252 triangles in the HD studio. Repeat with index 1
for a second design. See the [walk replay](../../../tests/integration/vector/occupied-stock.test.ts)
for measured admission and collision checks.
