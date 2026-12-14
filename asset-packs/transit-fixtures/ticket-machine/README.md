# Ticket dispenser

[Transit fixtures](../README.md) · [Builder and presets](index.ts) · [Survey and surfaces](../construction/README.md) · [SDK](../../../packages/asset-sdk/README.md) · [Local tests](../../../tests/integration/assets/transit-fixtures.test.ts)

Free-standing kiosk with change tray, screen, key rows and independent reader. SDK operation `transit-fixtures:make.ticket-machine`, output `transit-fixtures:kind.ticket-machine`. The signed product is static; Models offers local controls.

![Four editable ticket dispenser variations](presets.jpg)

## Geometry and boundaries

The cabinet is centred on its four floor contacts with the user facing its +Z panel. The top display and key cluster use normalized insets, so changing width reflows the controls instead of stretching a texture. Rows and columns address distinct physical keycaps. The pad and payment components swap sides while the pickup tray remains centred. Zero keypad rows removes the pad and every key; zero visor depth removes the roof lip. Display bars use simple geometry, not live text.

Touch markers locate the display, ticket outlet and optional card reader. The paper and payment slots are dark surface features; this is a static prop, not a financial service, working dispenser or fully hollow cabinet. Tiny side vents, bolts and row markers disappear at Mid; keycaps, small display rows and interior lip details disappear at Far. The full casing, enamel display and principal slots are retained.

The [shared drawing rules](../construction/README.md) define units, relative frames, material identity, physical limits, LOD omissions, port tolerances, replay and failure modes. World constraints still require a separate host. These examples use the same deterministic builder as unlisted combinations and do not require a random seed.

## Models controls

**Interact → Console power** switches the light behind the display
strokes and the confirm key together. No switch appears without either
emitter, including at Far detail. This is not a ticket or payment system.

These are live [Gallery controls](../../../apps/client/gallery/interactions/README.md), not changes to the signed fixture, colliders or access in a World.

## Editable controls

The first row of the preset table below supplies the defaults. Ranges are inclusive, followed by their step and unit. Ratios are dimensionless. Colour fields accept integer sRGB values; hex notation is used here for the editor. Optional fittings keep their settings while absent. `lod` is a display demand, not a physical setting.

| Key        | Meaning                  | Range / step or choices | Default |
| ---------- | ------------------------ | ----------------------- | ------- |
| `lod`      | Geometry detail          | near, mid, far          | near    |
| `width`    | Cabinet width            | 0.46–1.15 / 0.01 m      | 0.72    |
| `depth`    | Cabinet depth            | 0.28–0.72 / 0.01 m      | 0.43    |
| `height`   | Cabinet height           | 1.3–2.2 / 0.01 m        | 1.83    |
| `corner`   | Casing fillet            | 0.006–0.075 / 0.001 m   | 0.047   |
| `plinth`   | Plinth height            | 0.065–0.19 / 0.005 m    | 0.115   |
| `visor`    | Visor extension          | 0–0.32 / 0.005 m        | 0.115   |
| `panel`    | Display width / cabinet  | 0.52–0.88 / 0.01        | 0.79    |
| `aspect`   | Display height / cabinet | 0.14–0.26 / 0.01        | 0.23    |
| `lines`    | Display rows             | 0–7 / 1                 | 4       |
| `columns`  | Button columns           | 1–5 / 1                 | 3       |
| `rows`     | Button rows              | 0–5 / 1                 | 4       |
| `returns`  | Change cup               | off, on                 | on      |
| `card`     | Card slot                | off, on                 | on      |
| `vents`    | Vent slots each side     | 0–12 / 1                | 7       |
| `right`    | Keypad on right          | off, on                 | on      |
| `display`  | Screen enamel            | sRGB8, #000000–#FFFFFF  | #17273B |
| `rubber`   | Elastomer                | sRGB8, #000000–#FFFFFF  | #262E35 |
| `heading`  | Facing about vertical    | -180–180 / 1 °          | 0       |
| `steel`    | Frame coating            | sRGB8, #000000–#FFFFFF  | #35505E |
| `alloy`    | Exposed hardware         | sRGB8, #000000–#FFFFFF  | #A6B6BD |
| `wear`     | Surface weathering       | 0–1 / 0.01              | 0.12    |
| `polish`   | Metal polish             | 0–1 / 0.01              | 0.48    |
| `lamp`     | Signal lens              | sRGB8, #000000–#FFFFFF  | #53EFD4 |
| `emission` | Lens self-light          | 0–3 / 0.01 ×            | 0.62    |
| `stripe`   | Contrast markings        | sRGB8, #000000–#FFFFFF  | #FFB32A |

## Measurements and reproduction

Use `npm run dev`, open `/models.html?model=transit-fixtures%2Fticket-machine`, choose the named preset and **Fit model**. The top sheet follows preset order, left to right, **near**, Day light at 1, grid off. The inspection sheet uses the first preset: front, back, left; right, mid perspective, far perspective. Frames are local **Save PNG** exports from Chromium/SwiftShader at a 1250 × 808 viewport, scaled and compressed for documentation. The test command is `npx vitest run tests/integration/assets/transit-fixtures.test.ts`.

| Editable preset | Description                                         | Triangles N/M/F   | Position, normal and index bytes N/M/F | Draws N/M/F |
| --------------- | --------------------------------------------------- | ----------------- | -------------------------------------- | ----------- |
| Blue concourse  | Large enamel display and full keypad.               | 3404 / 1332 / 168 | 99528 / 43128 / 9072                   | 6 / 6 / 5   |
| Tap and print   | Small touch-only cabinet with a short receipt tray. | 2180 / 708 / 108  | 63960 / 20952 / 5832                   | 6 / 6 / 5   |
| District fare   | Weathered case, mechanical buttons on the left.     | 3380 / 1344 / 168 | 98232 / 43776 / 9072                   | 6 / 6 / 5   |
| Night terminal  | Deep rain shield and wide luminous panel.           | 3512 / 1404 / 168 | 105360 / 47016 / 9072                  | 6 / 6 / 5   |

The default has 64 prepared parts including groups, 4 required supports, 4 optional markers and 6 solid proxies. Counts above exclude transient staging, metadata and rendering overhead. No phone performance claim is made.

![Four sides and two lower-detail views of ticket dispenser](inspection.jpg)

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Ticket dispenser · Blue concourse**

![Ticket dispenser, Blue concourse, rendered in the asset inspector](../previews/hd/ticket-machine.jpg)
