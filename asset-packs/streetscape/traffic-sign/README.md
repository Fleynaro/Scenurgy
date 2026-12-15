# Road signs

[Streetscape](../README.md) · [Construction](../construction/README.md) · [Checks](../../../tests/integration/assets/street-traffic.test.ts)

One editable builder, `streetscape.traffic-sign`, rather than one external model per sign. The host supplies position and yaw. In right-handed metres, **local +Z faces the approaching driver**, local Y points up and (0, 0, 0) is the centre of the pavement support. `mount.post` and `mount.face` are surveyed datums; `contact.sole` requires a supported base. The front is deliberately not duplicated on the back.

![Eight actual traffic sign presets](examples.jpg)

## Recipe

- `symbol`: `crosswalk`, `yield`, `priority`, `stop`, `parking`, `bus-stop`, `speed` or `no-entry`. Sets the physical die and the applied markings; a triangle, diamond or octagon does not become a rectangular billboard when distant. `limit` writes 10–130 km/h in tens only on the speed disc. `conspicuous` switches the crossing perimeter from white to the high-visibility coating.
- `size`: total width, 0.45–1.30 m. The bus plate is 1.36 widths tall; the yield blank is an equilateral triangle. `clearance`: lower edge 0.85–4.15 m above the pavement. `gauge`: 10–50 mm folded depth. `margin`: 0.02–0.05 of the width for the edge rule. `brackets` fits a pair of rear rails in addition to the permanent clamp.
- `mount`: bolted `post` or ballasted `portable` shoe. `radius` sets the tube radius or square half-width (22–65 mm); `square` and `fasteners` are independent. `metal`, `trim`, `lining`, `paint`, `ink`, `warning`, `blue`, `priority` are packed sRGB8 finishes. `wear` and `polish` are unit fractions; light and shadows are never drawn on the sign.
- For compact roadside placements, use `{ mount: "post", size: 0.7, symbol: "crosswalk" }`. The generated footprint, not this example, decides whether a site can accept a custom build. The sign is static. Its optional sandbox contact response is a breakaway at speed 5.5; the SDK support survey does not claim a fractured mounting.

## Fidelity and checks

The [artwork](markings.ts) builds named foreground strokes, not a font asset or a texture atlas. The Near survey has exposed hardware, the Mid survey retains legible strokes and rails, and Far keeps the simple coloured fields and silhouette while dropping fine lettering and hardware. No glyph creates an invisible vehicle collider. Fine geometry quality and the common material tiers are independent of distance. The host groups all parts sharing a finish into the same draw without losing the original triangle owners.

The [HD inspection](../previews/hd/README.md#traffic-cards) includes a [reproducible capture plan](../previews/hd/traffic.json), the rear of the fixture and two reduced LODs. These are illustrative game props, not regulatory or engineering drawings.
