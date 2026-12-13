# Kettle

A formed kettle with a fitted lid, tapered spout and independent bail, side grip, fire feet and electrical dock.

Gallery ID: `indoor-props/kettle`. [Builder](index.ts).

![Generated Kettle in the first preset](preview.jpg)

![Orbital galley, same builder with the powered stack and rear handle](electric.jpg)

The dock is a **geometry switch**: at zero height no contacts, heater, panel, buttons or powered lamps are built. The overhead and side grips are independent. The design is a static prop, not an electrical simulation.

## Editable examples

- **Lagoon enamel**: A formed kettle with a fitted lid, tapered spout and independent bail, side grip, fire feet and electrical dock.
- **Campfire copper**: A low, wide body, long spout and a spare metal bail.
- **Electric jug**: Tall cordless jug with a low dock, two keys and rear grip.
- **Countertop infuser**: Squat countertop kettle with a tall deck, bail handle and four buttons.
- **Orbital galley**: Stacked luminous rails, isolated grip and short outlet on a near-cylindrical shell.
- **Ivory kitchen**: Tall cream enamel, close neck and narrow pourer.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key           | Range     | Default | Purpose                                                                        |
| :------------ | :-------- | ------: | :----------------------------------------------------------------------------- |
| `radius`      | 67–138 mm |      95 | Broadest radius of the kettle belly.                                           |
| `height`      | 93–234 mm |     127 | Height to the lid seat.                                                        |
| `waist`       | 48–97 %   |      64 | Neck radius relative to the belly.                                             |
| `spout`       | 18–115 mm |      72 | Horizontal extension of the pourer.                                            |
| `lift`        | 8–54 mm   |      24 | Height of the mouth above the shoulder.                                        |
| `bore`        | 9–21 mm   |      14 | Outlet radius.                                                                 |
| `arch`        | 55–128 mm |      82 | Clearance over the lid to the handle centre.                                   |
| `grip`        | 6–15 mm   |      10 | Radius of the wooden carry sleeve.                                             |
| `finial`      | 8–22 mm   |      14 | Width scale of the lid knob.                                                   |
| `copperSkirt` | 0–9 mm    |       0 | Copper cladding thickness; zero exposes the enamel.                            |
| `footHeight`  | 0–42 mm   |       0 | Three raised hearth feet; zero leaves a flat bottom.                           |
| `bailGauge`   | 0–8 mm    |       4 | Radius of the suspension loop. Set to zero to omit the bail.                   |
| `sideLoop`    | 0–84 mm   |       0 | Rear grip projection. Zero removes the side loop.                              |
| `dock`        | 0–42 mm   |       0 | Electrical dock height. Zero removes the dock and every powered component.     |
| `hotPlate`    | 4–11 mm   |       7 | Thickness of the visible heater collar when docked.                            |
| `switches`    | 0–6       |       2 | Raised keys in the docked control bank.                                        |
| `graduations` | 0–9       |       4 | Level marks on the water gauge; zero omits the window.                         |
| `lightRings`  | 0–3       |       0 | Independent illuminated bands on the powered base.                             |
| `beads`       | 0–4       |       2 | Decorative wires around the shoulder.                                          |
| `scale`       | 50–180 %  |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`       | 65–140 %  |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`        | sRGB8     | #276166 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`      | sRGB8     | #58301D | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`        | sRGB8     | #E8BD78 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`      | 0–100 %   |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`        | 0–100 %   |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`      | 0–2       |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 21 surface parts under `object`, including `shell`, `lid`, `spout`, `gauge`, `mark.0`, `mark.1`, `mark.2`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              4888 |       109680 |           21 |
|   1 |              2008 |        49392 |           21 |
|   2 |               640 |        17760 |           15 |

A receiving host may choose the optional native `buildSeatedKettle` path
with an explicit flat sole radius (1–12 mm) when raised hearth feet are
present. Its three iron soles remain in the common bearing plane even
when the shafts splay. It leaves the existing editor parameters and
historical native gallery geometry unchanged. The electrical dock instead
has its own planar `electric.base`; neither feature grants permission
to place an object on an existing table.

### Preparing a kettle from a generated worktop

The exact optional Site Workbench supplier declares its real countertop
datum. The [tabletop reader](../../../settlement/specialists/site/tabletop.ts)
reopens its already published pose and both native tiers, measures the full
requested surface and vacant volumes, and uses the common bounded placed
support lease for an independent receiver. A copy of its World binding or a
detached builder preview cannot issue that lease.

The [native recipients](../../site-kettles.ts) implement one abstract
`cookware:Kettle` interface. The hearth receiver has three actual soles.
The electric receiver has an actual dock and requires the explicit
`cookware:ElectricalHeat` capability across the proposed occupied cells in
the retained `technology:availableIn` map. Denial or an uncertified cell
cannot be licensed by colour, period, wealth, or a reader's choice of output.
The [focused World read tests](../../../../tests/integration/generation/site-tabletop-use.test.ts)
exercise both prepared receivers and reject legacy impostors. The distinct
[optional joined edition](../../../../apps/client/composition/site/README.md#join-an-appliance-to-a-retained-native-worktop)
adds the same ordinary F11 entity, asset binding and directed relationship
to the actual worktop. It repeats each dependency from the authenticated
before-publication state when it reopens a saved kettle. A detached
preparation still cannot publish. Neither edition simulates electricity,
heating, structural loading or electrical connection dynamics.

## Native Models review

![Kettle · Lagoon enamel · native Babylon HD](context.jpg)

**Kettle · Lagoon enamel** · 4,888 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
