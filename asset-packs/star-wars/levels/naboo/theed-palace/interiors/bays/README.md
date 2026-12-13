# Wall bay

![Standalone framed window bay](bay.jpg)

[Room parameters](../controls.ts) · [Bay builder](index.ts) · [Arch sections](arches.ts)

Models: `theed-palace-bay`. `buildPalaceComponent("bay", lod, controls, "window")` spans `depth / bays` at the selected `height`. For arbitrary positions call `appendPalaceBay` with an explicit frame, ID and span. Match neighbouring end faces with `checkPalaceJoin`.

`fill` selects the actual infill. `windowRatio` and `sill` scale the clear width and sill elevation; `fanRise` shapes the head. `mullions` and `transoms` divide the glass. `glassOpacity: 0` removes the pane and its contact. `lining` and `courses` control raised facing and masonry. `sideWindows` and `sideDoors` allocate bays independently. A sealed service leaf is not an external socket. End-wall passages reserve their full rectangle beneath the crown at all three LODs.

## Babylon HD inspection

![Window bay and sunburst transom](../../../../review/theed-palace-bay.jpg)

1536 × 864 · [Camera and preset](../../../../review.json) · [Lighting, materials and measured costs](../../../../review/README.md)
