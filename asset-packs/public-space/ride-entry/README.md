# Ride admission and boarding

[Public Space](../README.md) · [Builder](index.ts) · [Mechanism tests](../../../tests/integration/assets/public-space-rides.test.ts)

`public-space:make.ride-entry` (1.2) is one independently selectable landing for a ride,
not a park generator. Open `/models.html?model=public-space%2Fride-entry&preset=Garden%20kiosk`
in Models. Operate **Admission gate** and turn around the kiosk to inspect the counter,
service gap, knee braces, canopy, rail feet and alternating aisle ends. The moving gate
is a Models articulation; it does not simulate crowds, sales or game access permission.

## Local axes and connections

Y is up, +Z points away from the ride. The visitor starts at `datum.entry` at ground level,
approaches the top of the stair, then follows either a straight line or three runs.
For the latter, lane two opens at the ride end; lane one opens at the street end.
Each gap is one lane pitch plus 0.16 m before rail thickness. A single local sign
mirrors the row offsets, booth, stair and gate axis together. The gate points toward −Z
when open; the sleeve stays seated. With the kiosk omitted there is no counter datum.
Align `datum.boarding` at local [0, deck, 0] with the receiving ride, e.g. the
[observation wheel](../observation-wheel/README.md), with matching deck and orientation.
The host is responsible for the approach, separate exits, terrain, clearance and any
step-free alternative. This asset represents a stair entry, not an accessible route.

| Controls | Effect |
|---|---|
| lane, length, deck | Pitch, platform run and boarding elevation, in metres |
| steps, tread | Visible stair count and individual run, in metres |
| switchback, mirror | One or three runs; normal or reflected queue |
| rail, bays, lower | Top height, post rhythm and optional knee rail |
| booth, depth, hatch, canopy | Optional ticket bay, length, service opening and weather cover |
| siding | Timber, metal or painted panels |
| metal, paint, trim, timber, stone, glass, wear, polish | Substrates, tints and procedural finish state |

Near includes individual infill bars, seam battens and rafters. Mid omits that fine
layer. Far retains the full walking surface, actual treads, end stops, upright posts,
top rails and installed service counter. Ground contacts, attachment datums and the
admission sweep do not change with LOD. Geometry and material quality are independent;
inspection profiles may fall back to the workshop budget. No baked light or fake shadows.

**Placement references.** The [Perm amusement park](https://parkperm.ru/about-park/history/)
and [Pacific Park operator map](https://pacpark.com/map/) suggest different arrival
patterns: a short queue beside a garden walk versus a longer queue folded away from a
linear pier route. Choose a layout before checking available room. Neither example
asserts automatic city placement or a literal copy of the real location.
