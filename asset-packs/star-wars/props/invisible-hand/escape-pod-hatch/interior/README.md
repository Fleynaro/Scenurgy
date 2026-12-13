# Invisible Hand · Escape pod interior

![Invisible Hand · Escape pod interior · Boarding tube · Babylon HD, deck](hd.jpg)

Look down the boarding tube between the projecting ribs. The footway grooves continue under the ceiling light and stop at the end wall.

[Reproduce this view and compare LOD costs](../../../README.md#native-gallery-review).

An independent, empty boarding tube with a raised walking chord, closed rear pressure wall, transverse frames and light strips. It is a small **crouch-in** interior, not a corridor or an animated launch vehicle. For the separate door and the combined asset see the [hatch and mounting contract](../README.md).

![Models presets: Boarding tube, Short liner, Long cabin](./examples.jpg)

`buildEscapePodInterior(0, { diameter: 1.55, depth: 2.4, ribCount: 5 })` places the open `star-wars:escapePod.capsuleMount` v1 mouth at the local origin, facing +Z. Y is up, depth runs along −Z. Attach to a bare hatch at Z = −0.30 using the identical diameter. Match the actual floor chord; never place a wall across the mouth. The contract is a prop interface, not a standing-height Levels port.

## Controls

| Control                                   | Default                                     | Range and meaning                                                                     |
| ----------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------- |
| `diameter`                                | 1.55                                        | 1.20–2.10 m, nominal door diameter. The liner clears this bore by 32 mm radially.     |
| `depth`                                   | 1.75                                        | 0.75–3.50 m from front seam to rear bulkhead                                          |
| `wallThickness`                           | 0.07                                        | 0.04–0.13 m outward from the liner                                                    |
| `ribCount`, `ribWidth`                    | 3, 0.052                                    | 0–8 frames, 0.020–0.080 m axial width each                                            |
| `lightPairs`, `lightSpread`               | 2, 0.76                                     | 0–5 pairs; angle 0.25–1.30 radians either side of the crown                           |
| `treadCount`                              | 7                                           | 0–18 transverse deck inlays; the deck surface stays continuous                        |
| `shell`, `shadow`, `edge`, `trim`, `lamp` | #5B7082, #17232E, #B2C7D0, #778998, #9EE4FF | Packed RGB for wall, recesses, frames, walk surface and lenses                        |
| `polish`, `wear`, `emission`              | 0.58, 0.38, 0.92                            | 0–1 alloy polish, 0–1 surface wear and 0–2 emission for lenses, not additional lights |
| `lod`                                     | near                                        | near / mid / far in Models, or 0 / 1 / 2 as the first builder argument                |

![Near, mid, far: identical camera and settings](./detail.jpg)

The reference shows the hatch face only. The **interior is an interpretation**, not a claim about unseen fittings. The standard cabin draws 2,944 / 1,452 / 304 triangles, 6,144 / 3,032 / 648 vertices, 165,120 / 81,480 / 17,376 geometry bytes in 5 / 5 / 3 batches. The shell and end wall use matching meridians to avoid cracks at low detail. All levels keep 26 contact boxes, the open entrance and the end stop. Actual Babylon WebGL2 software renders, studio light, eye (1.25, 0.7, 2.75), target (0, 0.02, −0.74), vertical FOV 0.72 radians. [Focused checks](../../../../../../tests/integration/assets/escape-pod-hatch.test.ts) cover each preset at all three levels.
