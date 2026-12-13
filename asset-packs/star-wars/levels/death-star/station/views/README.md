# Station kit · review camera log

See the [builder reference and annotated examples](../README.md) for the geometry,
room roles, preset descriptions and measurements. These 22 JPEGs are inspection
outputs, not texture inputs. The Gallery uses nine of them as lazy preview covers.

All points below are `(X, Y, Z)` in local metres, field of view in radians. The
Babylon Gallery camera uses the right-handed room frame, the studio rig set to
1.3, a 0.025 m near plane and a 1056 × 594 viewport. The grid and external studio
receiver are hidden. No room pixels are retouched or composited. Use the physical
model (`cutaway: false`) for these close views.

| Capture                       | Eye               | Look at           | Vertical FOV | Selection                                       |
| ----------------------------- | ----------------- | ----------------- | -----------: | ----------------------------------------------- |
| [Corridor](corridor.jpg)      | −1.15, 1.7, −5.65 | 0.4, 2.3, 3.8     |            1 | Right elbow                                     |
| [Spine](spine.jpg)            | −0.9, 1.6, −5.9   | 0.23, 2.45, 3     |            1 | Capped landing                                  |
| [Stair](stair.jpg)            | 1.3, 3.06, −5.79  | 0, 4.95, 3        |          1.1 | Main deck steps                                 |
| [Briefing](briefing.jpg)      | 0.7, 2.13, −5.28  | −4.88, 2.02, 0.36 |         1.08 | Table bay                                       |
| [Operations](operations.jpg)  | 1.28, 2.59, −0.77 | 4.8, 1.53, 4.8    |            1 | Raised console                                  |
| [Instruments](instrument.jpg) | 0, 1.65, 0        | 7.2, 1.95, 3.75   |            1 | Opposing panels                                 |
| [Service](service.jpg)        | 0.65, 1.95, −7.7  | 0.5, 1.92, 1.52   |            1 | Distribution bay                                |
| [Control](control.jpg)        | −7.4, 2.39, −6.36 | 3.41, 1.41, −0.42 |         1.06 | Control station                                 |
| [Table](holotable.jpg)        | 0.92, 2.12, 0.7   | −5.3, 1.7, −4.82  |            1 | Control station                                 |
| [Viewport](scope.jpg)         | 0.2, 1.68, −1.81  | 7.2, 2.16, −4.6   |            1 | Default control room without closed leaves      |
| [Well](shaft.jpg)             | −11, 1.7, 1.28    | 3, 5.4, −1        |         1.28 | Channel crossing                                |
| [Insert](channel.jpg)         | −2.4, 3.7, 1.77   | 3, −8, −0.25      |         1.22 | Channel crossing plus independent centre insert |
| [Paired passages](pair.jpg)   | −1.12, 1.7, 0     | 0.06, 2.08, 8.9   |            1 | Side passage plus cool right elbow              |

The nine `alt-*` views use the last named recipe in each [Gallery card](../gallery.ts).
Use the inspection cut, a 0.03 m near plane and a 0.95 radian field of view.
Let `h` be the halfway elevation between the minimum and maximum Y coordinates of
the planned bounds, and `D` the largest extent of those bounds multiplied by 1.14
(0.85 for the narrow stair). Aim at `(0, h, 0)` from that point plus
`D × (0.684, 0.84, 0.676)`.
