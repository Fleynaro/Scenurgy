# Aft bulkhead

[General’s Quarters](../README.md) · [Parameter table](../controls.ts) · [Construction](index.ts)

## Babylon HD inspection

![Upper threshold and panelling](../../../review/hand-aft-bulkhead.jpg)

1536 × 864 · [Camera and preset](../../../review.json) · [Lighting, materials and measured costs](../../../review/README.md)

![Aft service wall with the native Levels passage and two closed covers](entry.jpg)

Open **Invisible Hand · Aft bulkhead** or call `buildQuartersComponent("aft-bulkhead", 0)`. The shell pieces use the same room-space origin, so this plate is centred on a negative Z plane. The passage is a **real void** in the visible wall and collider. A standalone plate intentionally has no floating floor. Its pedestrian socket is at the upper walk height; the [transfer](../../kit/transfer/README.md) supplies the walk board when the room is assembled.

`halfWidth` and `height` set the pressure envelope. `rake`, `sill` and `cowl` close the adjoining observation panes without twisting them; `stile` supplies the mating depth. The two side interfaces are not doors. `portalX` slides the opening, `upperHeight` raises the threshold and `portalWidth`, `portalHeight` and `profile` select the finished contour. The writer uses the native Levels section for every strip in both cheeks; `surround` controls only the outer trim. `sideHatches` counts closed flank panels, `conduits` counts services per wing and `hatchLights` the indicator cluster. `bulkColor`, `rimColor`, `bevelColor`, `lampColor`, `emberColor`, `roughness`, `wear`, `bounce` and `glow` are independent finishes.

![Wider offset arch with one cover and extra conduits](shifted.jpg)

The default near / mid / far versions use **3,010 / 2,014 / 1,030 triangles**, 162,588 / 108,804 / 55,668 visual bytes, 46 structural triangles and three invariant attachments. Mid reduces corrugations, latches and grille vanes. Far preserves the port, pressure wall, shoulders and major trim. See [room tests](../README.md#geometry-queries-and-costs) for the five-shape aperture matrix. Gallery cameras: `[4, 7.6, 12.2]` and `[9, 6.2, 12.3]`, both pointed at `[0, 5, -14]`.
