# Propulsion and lift

[Aircraft](../README.md) · [Construction gates](../../AGENTS.md) · [Materials](../materials.ts) · [Unit probes](../../../../tests/unit/aircraft-power.test.ts)

[Assembly](index.ts) adds drives to an aircraft worker's existing inventory. Every spinner, bearing,
blade, duct and hinge on one shaft uses the same oriented circle in right-handed aircraft metres.
X runs across the span, Y points up and Z points towards the nose. Changing the azimuth, handedness
or camera detail preserves the shaft. The carrier owns the finished inventory, optical material
bindings, collider and fracture policy, worker cancellation and transfer budgets. No state survives
the job. No random sampling or model names influence these parts.

## Drawing controls

[Controls](controls.ts) give defaults, ranges, increments and gallery visibility. The supplied
photographs of an underwing twinjet, high-wing turboprop and rear-engine business jet informed
the relative lip, pylon, gearbox and tailpipe proportions. The code contains no brand geometry.
Dimensions are nominal equipment requests in metres. The static modeller fits repeated banks
before sampling any polygons.

| Group                           | Drawing rule                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Forward propulsion              | Choose a fan, jet, turboprop, piston, electric motor or none. Nose and pusher positions take a single unit. Other layouts take one to eight engines in mirrored pairs plus a centre for odd counts. Underwing, inline and overwing mounts use station and spacing in half-spans and longitudinal lead in cowl lengths. Body stations run from nose to tail. Pylon width and gap use the local cowl diameter.                               |
| Inlets and exhaust              | Cowl length excludes protruding spinners. The inlet and core outlets scale with cowl diameter. Blade count, tip sweep and spinner size shape the recessed fan. A switch adds a painted rotation spiral to the spinner at near detail. A zero chevron count gives a circular trailing edge. The optional service bands and cooling slots are independent parts.                                                                             |
| Propellers                      | One or two coaxial sets use an angular phase, tip pitch, added root twist and tip sweep in degrees. Width is a fraction of disk radius. Coloured tips occupy the outer 8% of blade span. A stationary annulus surrounds the inner stage when a duct is present.                                                                                                                                                                            |
| Helicopter drive and tail drive | The first mast uses a body station. A second mast uses additional spacing up to the 95% station. Coaxial rotors share one mast. Mast height and shaft separation scale with body height. Positive tilt points forward. Rotor diameter, chord, coning and incidence remain independent of the tail drive. Select an open lateral shaft, a fenestron or no tail rotor. Use a clear tail station without a central fin through the fenestron. |
| Powered lift                    | Multirotors accept elliptical, tandem-row and wing arrays. Tiltrotors use wing pivots. Two to twelve electric motors have independent tilt and spin ports. Tilt ranges from vertical at 0° to forward at 90°. Arm reach and longitudinal stretch position the free arrays. Wing pairs accept alternating longitudinal stagger. Blade chord and motor diameter relate to the fitted rotor.                                                  |

A compound helicopter can carry a pusher. Set `propulsion` to `none` for electric lift alone.
A conventional unpowered glider with that setting produces no power records. An unsupported
fractional blade count fails in the [shared codec](../parameters.ts).

## Geometry and limits

[Layout](layout.ts) evaluates the same [wing](../foils/profile.ts) and [body](../fuselage/profile.ts)
stations as the skin. A wing bank first reserves each inflated swept circle. If the requested diameters
do not fit the exposed half-span, scale length and diameter together. A buried wing uses a short outboard
bridge to keep finite stock. A lateral bank on a wingless body mounts to the flank. The smallest
separation in a lift array limits its common rotor radius. The lower bounds of tilted disks are
projected onto Y before the landing gear fixes body height.

[Shaft geometry](shaft.ts) sweeps a meridian about a unit shaft. Reversing the ordered meridian turns
the surface into an inner liner. Finite end rings and triangular caps avoid collapsed quads.
[Blades](blade.ts) loft closed cambered sections along a swept, twisted radial line. The same section
construction works for a lateral fenestron, a pair of longitudinal counter-rotating paddles and a
tilted electric rotor. The taper law and incidence change with the blade's job. [Engines](engine.ts)
register the stationary housing, intake, inner duct, metal core, service bands, rotating fan and
individual vanes under each engine. [Rotors](rotor.ts) add gearbox covers, linkages, stators, pivoting
motor bells and separate blade sets. The barrel collider approximates the engine body only. Openings
and vanes are measured on the optical surfaces. These are posed assets. The builder performs no flight,
power or stress analysis and no general collision search between arbitrary tail surfaces, rotors
and equipment mounted to other subsystems.

The near level uses up to 48 samples around a cowl and 52 around a duct. The next levels use about
60% and 34% of those samples. Cooling vents, winding strips, links and interior fan vanes disappear
progressively. Exposed blades and open annuli remain. Large banks reduce the section sample count per
blade while preserving occurrences. Work grows with installed sectors and ring samples. The following
measurements cover drive buffers only, including all typed vertex, normal and index arrays.

| Drive assignment                                                               | LOD0 triangles / bytes | LOD1 triangles / bytes | LOD2 triangles / bytes |
| ------------------------------------------------------------------------------ | ---------------------: | ---------------------: | ---------------------: |
| Default two underwing fans                                                     |       10,768 / 492,192 |        5,472 / 263,424 |         1,224 / 69,456 |
| Two 42° ducted lift motors with three blades                                   |        6,088 / 271,296 |        2,640 / 135,696 |         1,200 / 67,056 |
| Eight ten-blade contra-piston units and twelve ten-blade lift pods, all ducted |     75,952 / 3,315,168 |     35,808 / 1,747,968 |       17,984 / 911,424 |

Run `npx vitest run tests/unit/aircraft-power.test.ts` at repository root. The tests verify actual
ranges, decreasing bytes, angular apertures, transverse swept clearance, blade counts, body relationships
actual shaft attachments, an unpowered glider and rejection of fractional blade counts. A local stress pass at all three levels covered 180
seeded field recombinations and ten targeted drawings. The software Babylon viewer was inspected at all
levels for the default fan and exhaust, a high-wing six-blade counter-rotating pair, a coaxial helicopter
with a fenestron, a tiltrotor and a six-arm multirotor. For a repeatable inlet view use the default
drawing, studio lighting, target (6.12, 1.51, 4.79) m, distance 10 m, azimuth 0.91, elevation 0.1 and
vertical field of view 0.49 radians. The first review revealed an overly bright interior. The inlet now
uses a separate dark lining independent of cabin upholstery. This checks a static preview on desktop.
Mobile performance and in-world mechanical operation remain unverified.
