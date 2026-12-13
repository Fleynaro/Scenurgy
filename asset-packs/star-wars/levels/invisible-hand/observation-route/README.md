# Invisible Hand · Observation Route

[Star Wars levels](../../README.md) · [General’s Quarters](../generals-quarters/README.md) · [Transfer corridors](../transfer-corridors/README.md) · [Turbolifts](../turbolifts/README.md)

Open **Models → Star Wars → Levels → Invisible Hand · Observation Route**, or visit `/models.html?model=star-wars%2Finvisible-hand-observation-route`.

![Survey cutaway of the complete route and two shaft landings](survey.jpg)

This is a composition of three types of reusable module, not a single procedural mesh or a second ship hull. Start on the raised rear gallery of General’s Quarters, cross the fitted transfer corridor and lift approach and reach the turbolift lobby. The reference route meets the upper landing, with the shaft continuing to a lower deck; the room, corridor and lift cabin remain independently editable. The lobby and transfer names are descriptive, not additional canon location names.

## Babylon HD inspection

![Connected passage towards the turbolift lobby](../../review/hand-observation-route.jpg)

1536 × 864 · [Camera and preset](../../review.json) · [Lighting, materials and measured costs](../../review/README.md)

## Joining and placement

1. General’s Quarters publishes the sill position, outward bearing, dimensions and profile of its actual aft opening.
2. The reusable corridor consumes that frame directly. A straight or curved sweep terminates with a second native Levels aperture. A taper changes along the sweep, never between mating surfaces.
3. A second instance of the same corridor builder fits against the first run’s outgoing face, creating the short lobby approach. The selected landing is located from the lift module’s own plan and fitted to this independently resolved exit mouth. The route validates the shared aperture as well as the positions, contract versions and opposed orientations of both modules’ construction ports. Builders supply their own contact geometry and semantic surfaces. The shared writer only scopes identities and retains the original collider ownership.

**Survey cutaway** hides covering render ranges without changing floor support, collider geometry, or any mouth. This is a Models preview of the interior route, not runtime elevator motion, World placement, pathfinding or a new visual writer for the ship exterior.

![Looking along the final passage into the docked turbolift lobby](lift-approach.jpg)

## Controls

| Models parameter         | Effect                                                             |
| ------------------------ | ------------------------------------------------------------------ |
| Survey cutaway           | Hides obstructing roof sections in the preview only.               |
| Detail level             | Near, mid or far; retains the joined Levels openings.              |
| Transfer length          | Centreline length of the corridor in metres.                       |
| Turn                     | Signed bend from entrance towards exit, in degrees.                |
| Lift approach length     | Length of the second, straight transfer section.                   |
| Quarters entrance offset | Lateral movement of the actual aft opening and its attached route. |
| Turbolift landings       | Number of physical landings in the shaft.                          |

For programmatic composition use `buildObservationRoute(lod, { room, transfer, vestibule, lobby, connectedLanding, cutaway })`. The optional recipes expose their ordinary low-level controls, including the room opening position, corridor section and finish, and lift landings. The reference settings are an editable preset; **Alternate transfer** demonstrates a different corridor solution with the same attachments.

## Local checks

Run `npx vitest run tests/unit/invisible-hand-route-seams.test.ts tests/integration/assets/invisible-hand-observation-route.test.ts`. The first checks real Levels attachment arithmetic with turns, rise, taper and rejected misfits. The second probes all actual cut-throughs against triangle data in the rendered and physical channels, and checks floor support on both sides.

The reference intact route builds 90,706 / 54,924 / 27,337 indexed triangles at LOD 0 / 1 / 2. The 8,578 physical contact triangles remain identical across visual LODs. The captures use the real Babylon renderer. These are local desktop measurements, not mobile performance claims.
