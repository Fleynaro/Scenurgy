# Support strut

[General’s Quarters](../README.md) · [Parameter table](../controls.ts) · [Construction](index.ts)

## Babylon HD inspection

![Fluted structural support](../../../review/hand-support-strut.jpg)

1536 × 864 · [Camera and preset](../../../review.json) · [Lighting, materials and measured costs](../../../review/README.md)

![Freestanding support with tapered shoulders and twin fluted collars](standard.jpg)

Open **Invisible Hand · Support strut** or call `buildQuartersComponent("support-strut", 0, { postHeight: 8.5 })`. The support stands on +Y from the origin. In a room, `appendStrut` instead measures the span between a real deck mount and the ceiling and requires a matching receiver at each end. The pillar does not contain the station platform or any control console.

`postHeight` is the isolated height in metres. `socketRadius` sets the broad bearing, `strutRadius` the thin shaft and `socketHeight` the length of each end housing, limited to one third of the available span to keep a real shaft. `flutes` sets the repeated inlays. `rimColor`, `bevelColor`, `metalColor`, `lampColor`, `roughness`, `wear`, `bounce` and `glow` independently tune steel, brass, collar lighting and surface response. All dimensions and controls use the common [domains](../controls.ts).

![Shorter, wider variant with a cool collar and more flutes](short.jpg)

Ring strips generate one continuous exterior per tapered section. Part IDs distinguish upper and lower shoes, collars, necks, terminals and numbered inserts. Mid detail reduces sectors and omits fine tracers; far removes the inserts. The near / mid / far defaults use **1,212 / 500 / 224 triangles** and 66,600 / 27,672 / 12,480 visual bytes. Three 12-sector collision proxies keep 144 contact triangles and the same top and bottom frames throughout. See [verification](../README.md#geometry-queries-and-costs) for the focused test. Native screenshots look from `[0, 6, -13]` toward `[0, 5, 0]` and `[1, 4.3, -8.77]` toward `[0, 3.68, 0]`.
