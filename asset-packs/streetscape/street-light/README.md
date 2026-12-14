# Street and park lights

[Streetscape](../README.md) · [Mast and luminaires](index.ts)

This builder separates a shaft, independently turned plinth, visible flutes, collar rings, raised arms and light chambers. The LED-like strip, timber lane fixture and formal multi-arm crown are edits to the same dimensions and controls. The Models inspector switches individual diffuser heads, or two contiguous banks on larger fixtures. The two-light preview budget uses one real surveyed head per bank, with a display point just below its diffuser. A dark fixture contributes no static light. This is a local rendering approximation, not a World electrical, traffic-control or photometry claim.

The sole is the local origin, Y is upright, X is the reference arm with positive azimuth toward Z. Each of up to six arm centre-lines is a five-span quadratic with added rise: at station t, elevation relative to the shoulder is lift × t + 4 × bow × t × (1−t). Reach is extra clearance beyond the cylindrical envelope of the lens and canopy: neighbouring centre distance at radius R is 2R sin(π / count). Endpoints and braces follow this footprint. A pendant hangs below the tip; a central head mounts above the mast. With no arms the axial head is mandatory. Square/round mast and diffuser shapes may differ. Each chamber exposes its own mount datum, guard bars and luminous lens. Nominal support demand assumes 64 kg at the sole.

Near includes relief ribs; guards, collars, crown and braces survive mid; far keeps the main structural sweep, socket, diffuser and roof. Closed static construction, not simulated weather or breakage. Complexity is linear in heads × (rib count + arm stations), bounded by the controls. A test confirms that switching emission changes the optical finish without changing the geometry or conflating independently addressed lamps. The four preset views are real Models renders; use the shared capture procedure to inspect them and the sides.

## Physical emitter boundary

`emission` is display self-light, not photometric power. The existing
mount is a non-required `streetscape:datum` in the centre of each
closed diffuser. The diffuser is an opaque, solid SDK slot. Installing a
point source at that mount would bypass the fixture's measured enclosure.
The [cold Site checks](../../../tests/integration/assets/site-street-light-boundary.test.ts)
observe actual opaque exits at all six probe directions on hanging and
upright heads at both detail tiers, including guards when they occlude
first. They also identify an exterior diffuser face with a short clear
probe. This only identifies a candidate surface for an explicitly authored
area emitter; it does not measure or publish light.

A future provider would need to declare a separate versioned emitter
record tied to a stable verified face, or a real optical aperture. The
World must pin the source's frame, owner, state and bounded photometric
profile before a matching renderer and observer may consume it. These
are not fields in the current [SDK construction](../../../packages/asset-sdk/construction.ts)
or the [Site surface reader](../../../apps/client/rendering/site/physical-surfaces.ts).
Adding the record to old construction bytes, even with a recomputed digest,
does not make the linked fixture accept it. Landmark availability, glow
at dusk and line of sight do not demonstrate illumination of nearby assets.

## Parameters

The [builder](index.ts) owns these public values. Domains are inclusive; slash in a numeric interval gives the step. Colour is a packed integer, shown in hex below. Fractions have no unit.

| Key        | Effect                          | Domain / step          | Default   |
| ---------- | ------------------------------- | ---------------------- | --------- |
| `lod`      | Geometry detail                 | near, mid, far         | `near`    |
| `height`   | Arm shoulder height             | 2.1 … 12 m / 0.05      | `3.55`    |
| `radius`   | Lower shaft radius              | 0.05 … 0.2 m / 0.001   | `0.083`   |
| `taper`    | Top / foot radius               | 0.4 … 1 / 0.01         | `0.64`    |
| `shaft`    | Shaft stock                     | metal, wood            | `metal`   |
| `square`   | Square mast                     | on / off               | `false`   |
| `base`     | Plinth / mast height            | 0.06 … 0.42 / 0.01     | `0.17`    |
| `flutes`   | Relief ribs                     | 0 … 16 / 1             | `8`       |
| `collars`  | Neck collars                    | 0 … 5 / 1              | `3`       |
| `arms`     | Outboard lanterns               | 0 … 6 / 1              | `2`       |
| `central`  | Additional axial lantern        | on / off               | `true`    |
| `reach`    | Arm reach beyond head clearance | 0 … 2.4 m / 0.01       | `0.42`    |
| `bow`      | Arm camber                      | -0.2 … 0.46 m / 0.01   | `0.27`    |
| `lift`     | Arm tip elevation               | -0.16 … 0.64 m / 0.01  | `0.16`    |
| `spread`   | Radial clocking                 | -180 … 180 ° / 1       | `-10`     |
| `pendant`  | Hang outer heads below arms     | on / off               | `false`   |
| `braces`   | Arm braces                      | on / off               | `true`    |
| `width`    | Diffuser width                  | 0.14 … 0.72 m / 0.01   | `0.32`    |
| `depth`    | Diffuser length / width         | 0.55 … 2.6 × / 0.05    | `1`       |
| `chamber`  | Diffuser height                 | 0.08 … 0.66 m / 0.01   | `0.47`    |
| `flare`    | Diffuser tip / foot             | 0.7 … 1.45 / 0.01      | `1.12`    |
| `round`    | Circular lens section           | on / off               | `false`   |
| `bars`     | Guard ribs                      | 0 … 12 / 1             | `4`       |
| `hood`     | Hood thickness                  | 0.025 … 0.28 m / 0.005 | `0.12`    |
| `crest`    | Roof crown                      | 0 … 0.24 m / 0.01      | `0.08`    |
| `wear`     | Surface weathering              | 0 … 1 / 0.01           | `0.13`    |
| `polish`   | Finish gloss                    | 0 … 1 / 0.01           | `0.44`    |
| `metal`    | Metal coating                   | sRGB8                  | `#31454d` |
| `trim`     | Fittings                        | sRGB8                  | `#bf9357` |
| `wood`     | Timber stain                    | sRGB8                  | `#935c3b` |
| `light`    | Diffuser                        | sRGB8                  | `#ffdc92` |
| `emission` | Self-light                      | 0 … 4 × / 0.05         | `0.8`     |

## Evidence

Open `/models.html?model=streetscape%2Fstreet-light` after `npm run dev` and follow the [capture protocol](../README.md). In preset order: Promenade triad; Timber lane; Avenue pair; Orbital quay.

![Generated Street & park lights in the Models viewer](examples.jpg)

Promenade triad, measured on the actual SDK gallery path. The stable logical inventory has 65 parts including assemblies; absent details have no invented optical hits. Bytes include the three typed geometry buffers per draw, not JS overhead.

| Level  | Triangles | Buffer bytes | Draw batches |
| ------ | --------: | -----------: | -----------: |
| Near   |      3520 |       115296 |            3 |
| Middle |      1600 |        55008 |            3 |
| Far    |       416 |        15456 |            2 |

[Construction rules, limits and ownership](../construction/README.md) · [Focused tests](../../../tests/integration/assets/streetscape.test.ts)

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Street & park lights · Promenade triad**

![Street & park lights, Promenade triad, rendered in the asset inspector](../previews/hd/street-light.jpg)
