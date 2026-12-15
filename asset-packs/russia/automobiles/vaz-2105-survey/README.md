# VAZ-2105 · Survey

[Automobiles](../README.md) · [Controls](parameters.ts) · [Presets](gallery.ts) · [Assembly](assembly.ts)

**Non-commercial geometry: [credit and license](LICENSE.md).** The supplied USDZ credits
[matthew0451](https://sketchfab.com/matthew0451) for
[VAZ-2105](https://sketchfab.com/3d-models/vaz-2105-bce15209fa0449deb88950c5965540eb),
[CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/).
Do not distribute the derivative as an unrestricted or commercial asset. Attribution
is from the embedded metadata, not an independent verification of ownership.

Choose **Models → Russia → Automobiles → VAZ-2105 · Survey**, then **Test drive**,
or choose the same entry in the driving garage. This is a second provider,
`russia:vaz2105Survey`, not a change to the existing VAZ-2104/5/6/7 recipe.

![Survey ivory saloon, front three-quarter](front.jpg)
![Survey ivory saloon, rear three-quarter](rear.jpg)

Babylon WebGL2, daylight display deck, first preset (2105), Near, Ultra geometry
and HD materials, 1280 × 720. Eye XYZ / target XYZ / vertical FOV, in metres
and radians: front (3.84, 1.56, 5.20) / (0, 0.68, 0.055) / 0.470;
rear (−4.29, 1.56, −5.26) / (0, 0.70, −0.03) / 0.455.
55,712 triangles and 103 post-mechanism mesh batches in this preview.
Batch count is not hardware draw count or GPU memory. Desktop GPU and
mobile frame rates were not measured. Attribution above applies to both images.

## What is surveyed, and what is procedural?

The donor supplies the pressed steel, window contours, seats, rubber, wheel
stampings, instrument housing, engine components and cargo tub. Its painted
textures are not embedded, sampled in the game or needed by the renderer.
The build uses editable PBR roles instead. This is **surveyed topology with
procedural assembly**, not a claim that a handful of dimensions recreates the car.

* The offline [survey](survey.py) transforms all 206 meshes (51,366 points,
  45,784 triangles), calibrates tyre centres to a 2.424 m wheelbase, aligns
  the road to Y=0 and the nose to +Z and splits shared batches by semantic
  component, rather than applying a material-wide hinge. Body and gear have
  independent scale datums. The export drops 6,176 static triangles in favour
  of functional suspension stock; 39,608 original faces remain across 212 owners. Re-cut the lamp
  chambers at their shared material boundaries (39,820 final triangles).
  Ultra bisects tyre and rim edges in cylindrical space, retaining all
  24 source stations and adding intermediate samples. A neutral front lens
  covers separate powered reflectors; its tint does not depend on the bulb.
* [Surface packets](surfaces.ts) hold source mesh IDs, calibrated datums and
  indexed 0.1 mm coordinates with split normals. [Fabrication](stock.ts)
  applies spring seat height, track offset, wheel diameter and section width,
  inverse scale to normals and paint assignments. Mid and Far omit whole
  detail units; the distant wheels are rebuilt at the same four contact points.
  Quality samples dial rims, filler neck, tools and brace independently of LOD.
* The coachbuilder supplies active brakes, arms, spindles and registration.
  [Equipment](assembly.ts) adds mechanical gauges, a filler cap, optional
  tower brace, luggage mat and tool roll. The shell, cam cover, cloth, dashboard,
  glass and wheel finishes are independent. No remote loader runs at play time.
* [Drive](preview.ts) shares station IDs between rendering, suspension, IK,
  lighting, impact deformation, bumper release and lamp breakage. Four side
  doors carry their own glass, handles, liners and mirrors. The front-hinged
  bonnet and boot lid carry their inner skins, but never the engine or cargo.
  The filler flap opens separately near the car. Four occupants, rear-wheel
  drive and tunable grip, acceleration and braking use the normal road API.

## Garage controls

[Typed settings](parameters.ts) reuse the [common equipment ranges](../equipment.ts).
These are full assignments. Presets do not lock mechanisms, chassis state or finishes.
Distances below are millimetres unless a different unit is shown.

| Group | Parameters and defaults |
|---|---|
| Paint | Body #e1ddc9, accent #e77724, all opaque RGB colours editable; gloss (or metallic, satin, matte); solid roof (accent roof or blackout); chrome trim (black, smoke or contrast); 21% glass tint (10–85%); wear 0.09 (0–1); contrasting bonnet off. |
| Fittings | Second mirror, plates, front headrests and handbrake on. Start with lights off; halogen (or daylight, ice or amber). Seat and door #483c37; cloth off. Dashboard #272728. |
| Wheels | Spring offset 0 (−10…25 in 5 mm steps), wheel offset per side 0 (−10…12 in 2 mm steps). Diameter 600 (570…605 in 5 mm steps); width 185 (155…195 in 5 mm steps). Silver alloy finish (or graphite, black, bronze, white or contrast). Standard brakes (sport or ceramic); calipers #605d57. |
| Service | Battery lid #247597; alloy cam cover (black or body paint). Brace, mat and tool roll off; the tool roll moves up when a mat is fitted. |
| Driving | Mass 995 kg (850…1450, step 5); acceleration 2.6 m/s² (1.5…9) and braking 7.3 m/s² (4…12), step 0.1. Forward limit 40 m/s (26…62); reverse 9 m/s (4…17). Grip 0.92 (0.55…1.6, step 0.01). |
| Presentation | Registration seed 1…99999 (first preset 2105), Near / Medium / Far; the independent geometry tier sets the close sampling budget. Turn on destruction for the inspection tool. Drive also has its own collision and reset states. |

The five [examples](gallery.ts) combine ivory with stock running gear, two-tone
Baltic blue with cloth, lower red rally equipment, a used green utility saloon
with raised springs, and a dark burgundy car with its lamps initially on.
Use the other **VAZ classics** builder for a 2104 wagon, 2106 or 2107. The
Survey door, glass and fuel-flap contours belong to this specific sedan.
At Far distance the opening front, rear and side panels remain; small controls
such as the fuel flap are available only when the geometry is actually present.

## Reproduction

The original binary is intentionally absent. To verify the local conversion,
use the supplied `VAZ-2105.usdz` with SHA-256
`2b9a1ae6c84ead62ae2eeccd0a66c2f9cc7b529c44a7378cb4e4da297c05a097`.
Run `python3 -IB survey.py /path/to/VAZ-2105.usdz /tmp/survey-copy.ts` here, then
`cmp surfaces.ts /tmp/survey-copy.ts`. The reader is specific to this exact
crate, not a USD implementation: it rejects other input hashes before reading
tables, reads only the scene member and never resolves external references.

From the repository root run
`npx vitest run tests/integration/assets/{russia-vaz-survey,drive-vaz}.test.ts`.
The Survey tests inspect the actual batched indices, contact radii, open lid
motion, quarter turn of the wheel and unobstructed trunk floor. The shared
drive suite exercises the mounted cabin, crash, reset and Havok obstacle.
