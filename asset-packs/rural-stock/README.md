# Rural stock

[Asset packs](../README.md) · [Local requirements](AGENTS.md) · [SDK](../../packages/asset-sdk/README.md) · [Workshop](workshop/README.md) · [Tests](../../tests/integration/assets/rural-stock.test.ts)

Each card makes **one freestanding object**, not a farm, paddock, planting plan or scene. [Public registrations](index.ts) expose `ruralStock.current` with manifest `rural-stock@1.0.0`, typed part symbols and eight stand-alone operations. [Gallery discovery](gallery.ts) uses those same operations without granting any World capability.

[Standard Site registration](site-stock.ts) independently exposes six static fittings: hay bale, glasshouse, trellis, windpump, stock trough and draw-well head. These plans project period and richness onto individual native finish, material and fill controls, then must pass the same support and indexed mesh checks as other installed providers. A glasshouse remains a placed object, not a traversable interior contract; a visible well or trough does not grant a water supply. [Composer tests](../../tests/integration/assets/rural-site.test.ts) combine these providers with a separately selected house at two periods and retain both genuine distance tiers after cold readback.

## Inventory

There are four editable examples per object. Counts exclude the common display-only detail selector. Triangle counts are measured on the default configuration; open a builder for the complete parameter reference, captures and measurements of every example.

| Builder                                | Gallery leaf   | Controls | Triangles near / mid / far |
| -------------------------------------- | -------------- | -------: | -------------------------: |
| [Glasshouse](greenhouse/README.md)     | `greenhouse`   |       25 |         6432 / 3760 / 1728 |
| [Hay bale](hay-bale/README.md)         | `hay-bale`     |       17 |         12624 / 4768 / 448 |
| [Stock trough](stock-trough/README.md) | `stock-trough` |       23 |           1872 / 928 / 304 |
| [Schooling jump](horse-jump/README.md) | `horse-jump`   |       22 |         4320 / 1888 / 1088 |
| [Fan trellis](trellis/README.md)       | `trellis`      |       20 |          5424 / 3616 / 992 |
| [Draw well](draw-well/README.md)       | `draw-well`    |       28 |         8352 / 5392 / 2720 |
| [Wheelbarrow](wheelbarrow/README.md)   | `wheelbarrow`  |       24 |         3792 / 2448 / 1232 |
| [Windpump](windpump/README.md)         | `windpump`     |       27 |         8592 / 5008 / 2384 |

## Public contract

- Use `@scenurgy/rural-stock-pack/gallery` for Models cards, or link the public pack at an independently checked artifact pin. The provider `rural-stock:make.<leaf>` accepts a sparse object of low-level fields and returns a sealed recipe. Each example simply supplies values for those fields. Saved settings must be complete. Invalid types, foreign fields, off-step values and inconsistent restored records fail; unsupported outputs or insufficient leases return an explicit unknown result. No default is selected by a style label.
- Place the root in right-handed metres on Y=0. +Y is up; +Z faces a front observer. The host must supply actual level support at every required bearing and check placement independently. A 2 mm support tolerance accommodates numerical contact error, not a terrain-fitting solver. Nominal mass divided among bearings is an estimate for static display, not an engineering rating. Optional datums are references, not interaction or clearance promises.
- Each selectable member has a stable local address, parent, oriented pose and separate substance and finish. Individual panes transmit 75%, water 37% in the optical record. All other stock is opaque. No optical query is inferred from the collision shapes. Solid members use conservative per-part boxes, which can fill a tapered corner but do not substitute a whole footprint for an open structure. Decorative sleeves, liquid and small nonstructural details are not extra supports. The signed SDK and Site recipes retain static display without fracture. The Models-only mechanisms below grant neither actor semantics nor fluid simulation.
- The [workshop](workshop/README.md) batches by finish and measures LOD costs before building one level. Demand and cancellation belong to the caller. A fresh feature requires a documented builder and pack registration, not client or semantic solver changes.

## Operate the installed hardware

In **Models → Interact**, the [checked workshop](workshop/provider.ts) uses the
same admitted hierarchy and mesh buffers as the static card. A builder can opt
into the [shared fixture adapter](../../packages/asset-sdk/gallery-provider.ts)
without a second build, a card-name dispatch table or a change to World authority.
The [travel checks](../../tests/integration/assets/rural-interactions.test.ts)
cover all three LODs, hand-edited dimensions, missing fittings, independent
entrances, a moving support assembly and the actual affine rope in Babylon.
The [Models journey](../../tests/browser/rural-interactions.spec.ts) exercises
each first preset at HD and writes initial and active PNGs to the test output.

Measured on the first preset after the normal worker partition. The draw
column counts model batches, not shadow passes. Bytes include positions,
normals and indices, not shared textures, GPU overhead or the surrounding
scene. Separate moving draws preserve the triangle counts above.

| Model        | Live operation                            | Draws near / mid / far | Geometry bytes near / mid / far |
| ------------ | ----------------------------------------- | ---------------------: | ------------------------------: |
| Glasshouse   | Slide one pair per fitted entrance        |           10 / 10 / 10 |         276144 / 163344 / 77664 |
| Stock trough | Swing elbow and turn valve separately     |              7 / 7 / 7 |           80496 / 40368 / 13680 |
| Draw well    | Wind crank, wraps, rope and optional pail |           12 / 12 / 11 |        358608 / 234288 / 121872 |
| Wheelbarrow  | Raise handles around a fixed axle         |              8 / 8 / 8 |         163008 / 106464 / 55392 |
| Windpump     | Index rotor and shaft                     |              6 / 6 / 6 |        369216 / 217728 / 107040 |

Run `npx vitest run tests/integration/assets/rural-interactions.test.ts`.
These are local inspection controls, not dynamic Site collisions, hydraulics,
a traction model, a walking grant or a mobile performance result.

## Reproduction and generalization

Run `npx vitest run tests/integration/assets/rural-stock.test.ts` and `npm run test:docs`. For a native example use `npm run dev`, then `/models.html?model=rural-stock%2Fdraw-well`. Change **Preset**, **Geometry detail** or individual controls, click **Fit model**, and use **Save PNG** with **Day** lighting and the grid disabled. The two-by-two JPEG sheets in each builder directory are crops of these Gallery captures. The review used local Chromium with software rendering; it does not establish mobile performance or deployment acceptance.

**What if the director recombines unseen options?** An empty passage or shaft must stay empty after a scale change, lost panel or different display level. The tests cast through a short two-entrance greenhouse and an eleven-sector roofless well. Closing a sliding leaf or adding the centre disc to a spoked wheel must replace air with the correct named surface. A wet trough must show a liquid surface without adding solid collision. The matrix also checks lower, upper and alternating endpoints, stable identities, oriented collider coverage, sparse installation, cancellation, hostile recipe edits and measured leases. These are local provider checks; they do not demonstrate automatic scene placement.
