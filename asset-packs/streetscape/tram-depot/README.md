# Tram depot

[Streetscape](../README.md) · [Construction](index.ts) · [Rail and portal tests](../../../tests/integration/assets/tram-depot.test.ts) · [Inspection recipes](inspection.json)

![Works hall, Terminus, Power house and Grand maintenance](examples.jpg)

A stationary workshop with running rails, not a vehicle or a line generator. The large doors remain open to two tracks. Flanking rooms are separate maintenance space. The rise of the repeated gables, roof finish, wall stock, glazing band, framing rhythm, interior lamps, approach, buffer stops and service tracks can be combined independently. A long lot does not stretch the track gauge.

## Coordinate contract

Use the `tram-depot` class with a reserved, level rectangular parcel. Local Y is up. At the default 26 × 34 m lot the entry is along **+Z**, from the edge at **z = −17 m**. The host places the origin at the middle of the foundation, not at a corner. Nothing projects outside that rectangle. The surface of the concrete is fixed at +0.018. An optional foundation extends only downwards from the approach origin, without moving the rail head. A slab depth extension of 0.13 m accommodates a bank 0.04–0.12 m below the approach; it does not change the 15 mm exposure of the rail or add geometry. Dimensions below are metres.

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

## Evidence

The design contrasts broad modern portals and repeated industrial rooflines, informed by [Preston’s stabling shed](https://railgallery.wongm.com/preston-workshops/F155_2179.jpg.html) and a [heritage Kraków tram hall](https://www.inyourpocket.com/poland/krakow/venues/museum-of-engineering-technology-mit). It is not a reconstruction of either. The stills above are **standalone** Babylon views and do not establish service along a generated route. Reproduce with:

```sh
SCENURGY_REVIEW_WIDTH=640 SCENURGY_REVIEW_SCOPED=1 node tools/provider-fixtures/asset-review.mjs /tmp/review-depot asset-packs/streetscape/tram-depot/inspection.json
```
