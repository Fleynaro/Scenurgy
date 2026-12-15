# Traffic signals

[Streetscape](../README.md) · [Construction](../construction/README.md) · [Signal phases](state.ts) · [Checks](../../../tests/integration/assets/street-traffic.test.ts)

`streetscape.traffic-signal` is an independently placeable three-aspect head on a roadside support. Its origin is the pavement bearing. +Y is vertical; +Z points **towards the approaching driver**, not down the travel lane. `mount.face` identifies the centre, and each of `mount.head.red`, `mount.head.amber`, `mount.head.green` identifies a physical lens. Rotate the instance to cover another approach.

![Four actual signal presets](examples.jpg)

## Recipe

- `phase` selects the initial state: `red`, `red-amber`, `green`, `amber` or `off`. `direction`: `all` for no stencil, `left`, `right` or `straight` to mark a lane. `emission` sets rated linear output (0–4); zero starts dark. A live switch can wake a dark fitted lamp. Zero RGB disables that emitter control. This is emissive stock, not a scene light.
- `size` sets the 0.45–1.30 m module; the case is 0.55 modules wide and 1.36 tall. `aperture` sets lens diameter (0.25–0.35 modules), `visor` sets the hood projection (40–220 mm), `separate` fits split service covers, `edging` adds a high-contrast perimeter. `clearance` is the ground-to-case distance (0.85–4.15 m).
- `mount` chooses a bolted `post` or a `portable` weighted shoe. `radius` is the 22–65 mm upright radius or half-width. `square` and `fasteners` are independent toggles. `metal`, `trim`, `lining`, `ink`, `paint`, `red`, `amber` and `green` are packed sRGB8. `wear` and `polish` are unit fractions.

## State and host boundary

A host can call `trafficSignalState(phase)` exported by the pack and apply the resulting red, amber and green levels to each head's named brightness channels. Each stock lens is a real emitter with its own `["head", colour]` address and `brightness` control. The Gallery interaction player fades to a new value over four fixed ticks, including transitions in and out of standby. Separate instances do not share state. The asset does not start clocks, schedule traffic or decide right of way. Static generated pages display the requested phase; live phases need their host to submit commands.

The Near survey has bezels, rear service detailing, the hood and stencils. Mid reduces sampling; Far omits the hood, service details, bezels and arrows but preserves three separate lens owners and live controls. No scene glow is baked into the case. The sandbox receives an optional breakaway response at speed 8; SDK support is static rather than an invented fracture simulation.

The [HD inspection](../previews/hd/README.md#traffic-cards) includes a [reproducible capture plan](../previews/hd/traffic.json), the rear of the fixture and two reduced LODs. These are illustrative game props, not regulatory or engineering drawings.
