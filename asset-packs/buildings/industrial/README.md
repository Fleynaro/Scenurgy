# Industrial buildings

[Buildings](../README.md) · [127 controls](controls.md) · [Facade and loading](facade/README.md) · [Interior](interior/README.md) · [Roof](roof/README.md) · [Tests, renders and costs](verification.md) · [Asset SDK](../../../packages/asset-sdk/README.md)

Open **Buildings → Industrial** in the model library. With `npm run dev` running, the direct path is `/models.html?model=buildings%2Findustrial`. Pick a thumbnail, change a parameter group and press **Regenerate**. For a floor plan, choose **Near**, enable **Build occupied layout (Near)** and set **Cutaway storey** to 1. Pick **Top** in the camera menu. The inspector reports the visible rooms, landings, treads and fixed services. Set the cut back to zero to restore the roof and yard.

[![Thirty-six editable examples in gallery order](thumbnails.jpg)](examples.ts)

Start with **Belfry Mill** for timber construction, **South Weaving Shed** for repeated north lights, **Aerodrome One** for a large span or **Mercury Arcology** for five connected halls. **Oxide Works** and **Silent Depot** show weathering. Every [example](examples.ts) supplies editable values to the same [provider](builder.ts). Removing the example name has no effect on geometry.

## Request and replay

Buildings 1.4.0 retains the industrial operation introduced in 1.3.0: `buildings:industrial` with output `buildings:IndustrialBuilding`. Resolve the operation through the [installed registry](../index.ts). The [integration fixture](../../../tests/integration/assets/industrial-fixture.ts) shows the catalog pin, bounded scope, work and buffer limits, preparation and build calls. A fresh provider request accepts a sparse parameter record such as this one.

```json
{
  "purpose": "depot",
  "profile": "oval",
  "roof": "barrel",
  "floors": 3,
  "width": 24,
  "depth": 36,
  "cladding": "metal",
  "victorian": 0.72,
  "scifi": 0.68,
  "interior": true,
  "serviceRooms": "paired",
  "stairSide": "right"
}
```

The [gallery](gallery.ts) advertises the same domains to the model-prompt translator. Try “Keep the dimensions, give this depot a barrel roof, two rear service rooms and a right-hand stair.” The host validates a sparse patch against the current draft. The editor also owns the seed, camera cut and representation. Do not send those three editor keys as building parameters. In the SDK the seed and feature address belong to the job, the LOD to the build request and the cut to presentation. The model prompt edits an individual asset. District siting and automatic population belong to World planning.

[Admission](parameters.ts) rejects unknown keys, wrong scalar types and values outside their domains. [Variation](variation.ts) combines the world seed with the feature address and operation version. Each local draw uses its own stable feature key, so changing the layout of a different assembly does not advance a shared random stream. Preparation seals the full parameter set, variation key, physical inventory and catalog identifiers. A cold build uses those exact choices. The pack keeps previous catalog editions available for existing homes, apartments and commercial buildings.

## How one layout drives the building

1. [Hall planning](plan.ts) places one to five convex volumes in right-handed site metres. +Y is up, +Z faces the loading yard and +X follows the row of halls. Width and depth refer to clear inner dimensions. A round section takes the larger dimension. Return wings, a court, a comb and a cascading skyline change the fitted volumes. The profile samples a quadrant, repeats it clockwise and leaves flat axial faces for doors. Intersecting edge half-spaces gives a centred rectangle of the original aspect ratio inside each hall. Both core and roof derive from this outline.
2. [The stock survey](survey.ts) assigns storeys, outlines, shared transfer heights and stable occurrence identifiers before emitting surfaces. [The facade](facade/index.ts) reserves the front entry and side crossings, fits vehicle gates and ramps, then divides the remaining runs into structural bays. A closed leaf has physical stock. A clear doorway has a real gap through the frame, infill and contacts. The [aperture notes](facade/README.md) explain docking, shutter poses and broken glazing.
3. [Roof sections](roof/profile.ts) span the actual wall ring. The eight swept profiles include shed, folded, sawtooth, raised monitor, barrel and butterfly sections alongside flat and gable roofs. Turning the ridge swaps the local run and span. [Radial covers](roof/radial.ts) use shrinking rings for domes and cones. [Lights and vents](roof/lights.ts) split the skin around apertures. [Framing](roof/ribs.ts) follows the same roof coordinates, leaving space under the lower chord. Eaves project beyond the outer wall face.
4. [Transfers](access.ts) use the highest shared storey up to the requested level. Staggered wings receive bends with clear turns. An exterior access stair and indoor stairs are independent. With the interior off, bridges connect at grade. [Utility rows](services.ts) sit behind the deepest hall. Diameter, quantity and setback affect the complete scope. Flues, tanks, bins, pipe racks and service towers are fixed architectural structures. A stair-type yard tower is an envelope. Use the access control for a usable exterior stair.
5. [Construction](construction.ts) passes the stock, supports, entrance positions and contacts to the shared [building compiler](../construction.ts). Preparation measures all three schedules without uploading their meshes. A build creates transferable typed arrays only for its requested representation. After fitting, the scope check includes eaves, loading aprons and detached yard structures. Allow space beyond the nominal hall dimensions.

## Empty interiors and circulation

[![Copper Junction floor 1, Rain Garden Labs floor 2 and Abyssal Exchange floor 1](sections.jpg)](sections.jpg)

Rows show **Copper Junction** at storey 1, **Rain Garden Labs** at 2 and **Abyssal Exchange** at 1. The cut removes the roof and utility yard, clips upright members and filters angled details by centre height. This inspection projection never edits the saved construction.

The [service plan](interior/plan.ts) uses the rear of the inscribed rectangle. It protects a 2.7 m transverse circulation strip at the side portals. Core widths and turning landings take priority over partitions. A hangar or warehouse normally gets one dispatch room. Technical and laboratory programmes use closer spacing, up to four rooms per storey. Choose open, single or paired rooms to override subdivision. Depth is fitted to leave the route clear. Reversing the stair side mirrors the entire service frontage.

[Decks and rooms](interior/index.ts) share the apartment slab cutter. Each upper deck subtracts real stair and shaft wells. [Switchback stairs](interior/stairs.ts) repeat pairs of flights with equal risers. Higher floors can need more than one pair. With at least 5.2 m of storey height an optional gallery uses the first intermediate landing above the highest floor. The goods shaft has closed landing doors and no moving car. All occupied floors have a stair route independent of the lift.

[![Interior detail study with stairs, railings, room thresholds and closed goods landing](circulation.jpg)](circulation.jpg)

The six close views isolate the interior of a 19 × 20 m oval hall with two 5.4 m storeys, paired rooms and a gallery. The camera can see the upper approach and stair returns without an intervening exterior wall.

`interior: false` omits rooms, internal stairs, wells, goods shaft and mezzanine. Structural decks remain. With the switch on, the Near survey builds the entire layout immediately. Mid and Far retain the structural slab cuts and omit the occupied fit-out. The reference contact table remains fixed across LOD changes. There is no deferred room job, process machinery, furniture or moving equipment.

## Appearance, damage and observation

- [Sixteen independent weights](programme.ts) drive structural and finish decisions. Timber bracing, Gothic crowns, Victorian fan bars, Constructivist strips, Soviet posts, solar shades and luminous fins can coexist. Explicit profile, window, cladding or roof choices take precedence over automatic selection for that component.
- [PBR finishes](materials.ts) cover 19 stock roles. Automatic cladding takes the strongest style with stable ties. Paint uses a weighted sRGB mixture with a neutral remainder below total weight one. Above one it divides by the total. Geometry receives the original weights. Glass opacity, clear finish, metallic response, roughness and emission have separate controls. Lamps and guides use emissive surfaces. Paint does not change the registered substance.
- Abandonment dims powered details quadratically, reduces sheen and increases sampled rust, missing panels and broken glazing. Each missing panel removes its infill and its contact. The independent glass and panel controls can model a recently damaged, otherwise clean building. Damage describes the initial static state.
- Occurrence groups follow the building, hall, storey or service assembly down to individual panes, posts, treads, leaves, guards and fittings. [Batching](../houses/mesh.ts) joins geometry by finish while retaining index intervals and surface slots. The slot resolves to the owning part, substance, appearance and optical class. A simplified representation only reports its actual visible triangles. The caller still owns line of sight and observer recognition.
- [Pitched contacts](roof/contact.ts) derive uphill and contour axes from each roof face. A rectangular pane needs one oriented proxy. A clipped panel uses up to twelve strips to bound the varying width. This can slightly over-cover the curved perimeter. Vent openings follow the original panel cuts. Narrow trim can remain visual only. Use triangle queries for optical detail.

## Architectural references

These studies informed proportions and component choices. All gallery images above come from generated Babylon geometry. No source photograph is a runtime asset.

| Study                                                                                                                                                                                  | Design cue                                                            |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| [Moisburg mill](https://www.kreiszeitung-wochenblatt.de/rosengarten/c-service/tag-des-offenen-denkmals-im-muehlenmuseum-der-museumsstellmacherei-und-auf-dem-museumsbauernhof_a177710) | Timber braces on pale infill, deep gable and compact service frontage |
| [Salts Mill](https://www.visitbradford.com/things-to-do/salts-mill-and-1853-gallery-p1620721)                                                                                          | Repeated masonry bays, tall punched lights and a separate chimney     |
| [Albert Mill](https://www.geograph.org.uk/photo/692511)                                                                                                                                | Rhythmic sawtooth sections and a glazed steep face                    |
| [Fagus Factory](https://whc.unesco.org/en/list/1368/)                                                                                                                                  | Light frame, continuous glazing and contrasting masonry               |
| [Zollverein](https://whc.unesco.org/en/list/975/)                                                                                                                                      | Ordered frame rhythm, transfer links and lattice towers               |
| [Battersea Power Station](https://britishheritage.org/en/battersea-power-station)                                                                                                      | Grouped tall stacks and raised central hall                           |
| [Moffett Field Hangar One, engineering record](https://historicproperties.arc.nasa.gov/downloads/hangar1_haer_ca335.pdf#page=15)                                                       | Broad curved trusses spanning an uninterrupted floor                  |
| [Buffalo industrial buildings](https://galenweld.com/blog/2024/6/23/gallery-buffalos-abandoned-buildings)                                                                              | Silo banks, headhouses, broken glazing and uneven weathering          |

See the [verification report](verification.md) for measured budgets, reproduction commands and limitations.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Industrial · Copper Junction**

![Industrial, Copper Junction, rendered in the asset inspector](../previews/hd/industrial.jpg)

## Separate grade staff entrance

`staffEntry` is optional: `none` (legacy stock), `left` or `right` in
the hall's local X axis facing the yard (+Z). It replaces one unoccupied
front facade module in a closed, single, rectangular ground hall while every
loading portal and structural bay retains its original position and ID.
The 1.6 m opening uses native, inward-turning steel leaves, jambs and
weather trim. It stays inside the fitted exterior envelope when open. It does not add a cargo dock or acquire ground beside the
hall; the world planner pairs it with a separately fitted pedestrian slab.
When omitted, the recipe does not acquire another inert field. A requested
side that would consume a structural post or freight bay is refused.

Reference: [Kultaevo industrial park loading programmes](https://kultaevo-park.ru/clastermsp)
and [separate personnel entrances alongside freight doors](https://www.premierindcorp.com/commercial-overhead-doors-with-entry-doors/).
The vector native contact regression is `russian-industrial-staff.test.ts`;
visual evidence must be captured as the actual site, not inferred from
ingredient preferences. No regulatory or in-game staff AI claim.

## Occupied vector projection

With explicit `interior: true`, the [registered worker projection](../README.md#occupied-neighbourhoods)
keeps the surveyed openings, decks and damage owners at all three distances.
The primary gate opens to the working hall. Rear service partitions, stairs and freight shafts follow the hall programme.
The ordinary Models cutaway and interactive door settings are independent.
A resident entry is open. It does not require a live door action.

![Occupied ground entrance](resident.png)

Run `node --experimental-strip-types tools/provider-fixtures/interior-views.mjs buildings industrial 0 --resident`
from the repository root with Vite on port 5186. Preset 0 at Near, Mid and
Far produced 34,444 / 33,772 / 29,788 triangles in the HD studio. Repeat with index 1
for a second design. See the [walk replay](../../../tests/integration/vector/occupied-stock.test.ts)
for measured admission and collision checks.

The [compound projector](compound.ts) accepts an optional bindStock flag. Occupied [circuses](../circus/README.md) opt in to pass the source part type and effective coating substance on each surface to game contact and damage. Other callers retain their original payload.
