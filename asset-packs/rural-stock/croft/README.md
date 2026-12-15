# Longhouse and croft

A rural stock kit for **occupied** village frontages. These are static
exteriors projected from an explicit plot survey. The
[English Heritage site description](https://www.english-heritage.org.uk/visit/places/wharram-percy-deserted-medieval-village/history/description/)
and [Historic England record](https://historicengland.org.uk/listing/the-list/list-entry/1011377)
for Wharram Percy informed the relationship between lane, house plot
(*toft*), outbuildings and cultivated strip (*croft*). This is not a
reconstruction of any individual property, wall, building date or crop.

## Commission

Use `ruralProfile`, `toft`, `ruralAccess` and `ruralStockMeshes` from
`@scenurgy/rural-stock-pack/croft`. The profile-only entry point
`@scenurgy/rural-stock-pack/croft/profile` avoids loading the mesh workshop
during parcel and horizon surveys.

| Kind | Granted width × depth (m) | Use and parameters |
| --- | --- | --- |
| `croft` | 12–44 × 15–48 | Enclosure, optional fuel stack, farm track, door branches and two banks of beds. Choose `houseRight`, `wattle` and a 2.1–3.1 m clear `gateWidth`. |
| `longhouse` | 4.25–8 × 8–18 | Occupied hall, cross entry, stone sill, timber frame, loft vent, shutters and a thatch ridge running down the grant. |
| `byre` | 3.2–6.2 × 4–13 | Lower farm building with a wider divided stock door. The entrance faces the working lane, not the adjacent plot. |

Both buildings support `doorRight`, `eaves`, `rise`, `boarded`, `frameColour`,
`wallColour` and `strawColour`. Width and depth **include** projecting eaves.
`layoutSeed` binds separately commissioned geometry to one plot; `wear`
sets weathering. Controls are verified, not silently clamped. A smaller
`maxWidth` or `maxDepth` cannot override an explicitly larger envelope.

The lane is at local **+Z**, the rear field at **−Z**, and +Y is up. Use
`toft(profile)` to locate the separate buildings and optional water point.
A close byre contains the front yard, a rear byre leaves a larger working
forecourt, and a holding without a byre extends its spare bank of crops
alongside the hall. No decorative wall closes the gate. Its 1.78 m central
track reaches the rear field with two possible lateral branches. Their
ends use the same ±(width/2 − 0.41) m threshold as the corresponding door.
The [planner adapter](../../generation/urban/medieval-rural-stock.ts)
accepts only suitable pre-cleared land with a verified dry bearing and
licensed gate. A short buried skirt allows a few centimetres of ground
variation, not a bridge or an unsupported terrace.

`detail: 0` removes optional objects, not the entrance. `cultivation: 0`
leaves the prepared earth fallow. Deep snow hides exposed crops; warmth
and sowing seed affect materials. Near rows share indexed batches by plant
family, with at most 27 longitudinal spans per bed, nine at Mid and three
at Far. A grant has at most seven beds on each side. Timber, plaster,
stone and earth request existing surface stocks where available. The
thatch uses a grain approximation. All receive runtime light. No baked
shadows or light sources are stored.

The [stock test](../../../tests/integration/vector/rural-stock.test.ts)
surveys actual indexed ranges at the three distances. It checks physical
extents, path width and every branch against the native closed doors.
This is **not** indoor navigation, a swinging gate, a rigid-body controller,
damage simulation or a hydraulic survey. No watermill or substitute wind
pump is provided. Road ownership and automatic selection are separate from
the stock API; importing this module does not register anything in the editor.

## Integration views

Actual Babylon captures from a test host with the rural adapter connected
(Near, HD, 15:00, pages −1:0, 0:0, −1:−1 and 0:−1). Both look at the same
grant around x = −41.5 m, z = 30.5 m. The two building uses, fields and
track are independent of the sky, camera and chosen resolution.

| 3301 · entrance from the lane | 7201 · working yard and rear strips |
| --- | --- |
| ![Gate with wattle fence; trough near the byre](gate-3301.jpg) | ![Longhouse, short byre and longer adjoining kitchen rows](yard-7201.jpg) |

Reproduction drawing for the integration host: `mode: exterior`,
`era: medieval`, `tradition: rural-croft`, `density: 0.37`,
`urbanSpread: 0`, `urbanDetail: 1`. Draw the settlement rectangle
`hamlet` from (−192,−132) to (256,177), then a 5.5 m road `lane`
through (−180,20), (30,60), (92,53), (245,77). No buildings are pinned.
Sparse ground **outside** these holdings belongs to the surrounding
terrain generator, not a promise of vegetation from the stock kit.
