# Tram depot

[Streetscape](../README.md) · [Construction](index.ts) · [Rail and portal tests](../../../tests/integration/assets/tram-depot.test.ts) · [Inspection recipes](inspection.json)

![Works hall, Terminus, Power house and Grand maintenance](examples.jpg)

A stationary workshop with running rails, not a vehicle or a line generator. The large doors remain open to two tracks. Flanking rooms are separate maintenance space. The rise of the repeated gables, roof finish, wall stock, glazing band, framing rhythm, interior lamps, approach, buffer stops and service tracks can be combined independently. A long lot does not stretch the track gauge.

## Coordinate contract

Use the `tram-depot` class with a reserved, level rectangular parcel. Local Y is up. At the default 26 × 34 m lot the entry is along **+Z**, from the edge at **z = −17 m**. The host places the origin at the middle of the foundation, not at a corner. The standalone shed does not project outside that rectangle. The surface of the concrete is fixed at +0.018. An optional foundation extends only downwards from the approach origin, without moving the rail head. A slab depth extension of 0.13 m accommodates a bank 0.04–0.12 m below the approach; it does not change the 15 mm exposure of the rail or add geometry. Dimensions below are metres.

- The incoming sockets are `mount.arrival.left` and `mount.arrival.right` at [−1.54, 0.033, −17] and [1.54, 0.033, −17]. For an edited model use x = ±spacing/2, z = −depth/2. Each pair of **78 mm** rails straddles the socket at ±gauge/2; the widened service strips are not additional lines. Both the rail ends and the plate are longitudinal extrusions so no corner fillet removes track width at the seam.
- From the apron, a single lintel clears both tracks. Its half-opening is spacing/2 + 1.45. The two-sided clearance check uses **actual member contacts**, not optical triangles or one box around the entire facility. The collector wire centre is fixed at 5.0975 m, matching the street approach (35 mm section) independently of the clearance slider. A second carrier at 5.4235 m is visible up close where the lintel clears 5.45 m. The stop beams are near the far wall.
- Optional maintenance tracks start behind the side doors. They have `mount.service.*` sockets and are not additional street connections. Fixed side shutters, beams, glazing and lamps have distinct semantic owners. No operator, tram, switch, live routing, supplied traction current, animated roller door or structural damage is implemented by this asset.

## Parameter bricks

| Setting | Default | Range |
|---|---|---|
| Width / depth | 26 / 34 | 18–44 / 22–76 m |
| Foundation below rail-approach datum | 0 | 0–0.2 m |
| Apron / clearance | 4.8 / 5.9 | 2.4–9 / 5.4–7 m |
| Spacing / gauge | 3.08 / 1.435 | 3–3.6 / 1–1.6 m |
| Service tracks | 2 | 0–2 |
| Pitch / roof units | 0.27 / 3 | 0–0.36 / 1–4 |
| Workshop spans / high glazing | 5 / 1.65 | 3–8 / 0.75–2.4 m |
| Front window courses | 2 | 0–2 |
| Enamel transit mark / gable louvres | on / on | off or on |

The ridge rise is half a bay times the pitch. A flat roof has no triangular panel. The vents require over 0.62 m of rise. Front windows use the remaining 0.96 m or more between shutters and gutters. Their dark back-painted panes do not imply furnished rooms. Stops, apron stripes with jamb markings, transit emblem and wires switch independently. Coating, trim, wall, slab, window, reveal, stripe and emitter colours are sRGB. Wear and gloss are unit values. Lighting uses the shared marking circuit; the site edition remains static. The [control declaration](index.ts) gives the precise quantization and all defaults. All four inspection qualities share the same survey as the three native distance levels. The fitted profiles in Mid/Far keep the through sockets, gate and floor; Near adds small shutter ribs, side mullions and suspended workshop lights. No frame-rate or vehicle-clearance guarantee is implied for arbitrary rolling stock.

### Enclosed service campus

The optional site wing is chosen by the world planner, not by the model. A road-accessible, level service or industrial site can use the compound; the classic hall and its pinned construction remain available alone. This is sized as a compact service depot, not the fleet capacity of a municipal network. For real-city precedents see the [Perm master plan, Transport §2.4.8](https://permgenplan.ru/wp-content/uploads/2021/04/6.-%D0%9F%D1%80%D0%B8%D0%BB%D0%BE%D0%B6%D0%B5%D0%BD%D0%B8%D0%B5-F.-%D0%A2%D1%80%D0%B0%D0%BD%D1%81%D0%BF%D0%BE%D1%80%D1%82.pdf#page=117), which distinguishes a compact urban service depot from the major depots, including one with a repair workshop. The model is not a copy of that facility.

| Campus setting | Default | Range / effect |
|---|---|---|
| `campus` | Off | Adds the compound; never a geometry change to the original shed |
| `serviceSide` | +1 | −1/+1 places the whole wing left/right in the shed rail frame |
| `serviceSpan` | 32 m | 25–40 m beyond the hall wall, independent of hall width |
| `gateStation` | −10.5 m | −13…−8 m longitudinally; compact catalogue lengths clamp placement inside the nearest corner |
| `fenceStock` | Steel | Sheet steel with reinforcing folds, or shorter reinforced-concrete panels with real cast relief on the approach edges and horizontal joints away from the street |
| `panelRelief` | 0.045 m | Mould depth of precast panels facing street and tram approaches (0 leaves plain joints); ignored by sheet steel |
| `laydownFill` | 0.82 | Fraction of the usable frontage requested for outdoor track stock (0 disables storage) |
| `servicePitch` | 0.20 | 0.08–0.32 m/m for the brick workshop only; parts warehouse keeps its flat roof |

At normal hall width the footprint stays z = −17…+17 m, and reaches x = serviceSide × (13 m + serviceSpan) at the service side. The two original railheads and wire datums are unchanged. `mount.campus.road` is the road's outer seam, with local Y = 0 and its forward direction into the yard. The 7.6 m opening admits a 6.4 m approach; the final 1.35 m of native concrete transitions between the approach datum and the hall apron height. The lane joins short loading branches to closed, separately owned shutters. There is no guard rail across either opening, no full-width fill between the sheds, and no animated gate or internal traffic simulation in the asset. The road and rail leads beyond the lot are planning outputs.

The [outdoor store](laydown.ts) measures the strip between the side drive and the front fence; it keeps a loading-side aisle, a setback from the gate and the hall walk free. Where width permits, parallel rails rest on sleepers; short bays hold strapped bundles of replacement sleepers. A shallow or disabled strip stays clear. Editor-generated campuses derive coverage from industry and a stable site/seed draw without changing the owner plot.

World Editor, Mid/HD: [wide right-hand repair site, seed 39](rail-store-wide.jpg) and [compact mirrored site, seed 162](rail-store-compact.jpg). Both are generated, not standalone Models renders; the private drive and signed track lead retain their original widths.

For an unusually large perimeter, folded rib spacing grows with perimeter and wide precast grounds use fewer outward cast fields. Structural shapes and gates stay exact within the ordinary builder budget. Near retains folded panels, hardware, loading lights and stock; Mid drops fine ribs and cable drums; Far retains enclosure, roof/wall shapes, loading lane and all external gate shapes. The factory pieces carry separate semantics (masonry, trim, deck, shutter, glazing, bumper, fence panel, stock rack and paving). The same existing material providers are used at each LOD without baked light. The last two [Babylon inspection recipes](inspection.json) show the steel and precast configurations from their service sides. Native checks: `npx vitest run tests/integration/assets/tram-depot.test.ts tests/integration/assets/tram-depot-campus.test.ts`.

World Editor fence comparison, Mid/HD: [industrial repair campus in precast concrete, seed 39](fence-industrial.jpg), [municipal service campus in folded sheet steel, seed 162](fence-service.jpg). The planner weights the two stocks by workplace and district; neither stock is exclusive to a zone. Both retain an uninterrupted road entrance and a separate tram throat. The cast road-facing bays have physical raised cells and weathered joints, with a flat formwork back.

## Evidence

The design contrasts broad modern portals and repeated industrial rooflines, informed by [Preston’s stabling shed](https://railgallery.wongm.com/preston-workshops/F155_2179.jpg.html) and a [heritage Kraków tram hall](https://www.inyourpocket.com/poland/krakow/venues/museum-of-engineering-technology-mit). It is not a reconstruction of either. The stills above are **standalone** Babylon views and do not establish service along a generated route. Reproduce with:

```sh
SCENURGY_REVIEW_WIDTH=640 SCENURGY_REVIEW_SCOPED=1 node tools/provider-fixtures/asset-review.mjs /tmp/review-depot asset-packs/streetscape/tram-depot/inspection.json
```
