# Incised floors and variable rock chambers

[Site construction](../README.md) · [Installation](../../../specialists/site/karst.ts) · [Measured contract](../karst-check.ts) · [Integration tests](../../../../../tests/integration/settlement/incised-karst.test.ts)

![Cold four-way cave interior with sloping stone ribs and distinct dry channels](fork.jpg)

**What if one route falls while the next climbs?** This optional
`karst` 1.2.0 provider changes the inside of a dry branching cave,
not its world lease. Install `incisedKarstSitePack` **instead of** the
1.0 or 1.1 provider for a new world. Keep the original installation for
replay. No camera choice, extra request tag or scenario name changes
the stock. The same `karst:UndergroundNetwork` goal leaves heading,
branch topology and bedding open. For isolated checks only, pass
`"incised/v1"` to both [materializeSiteKarst](../karst.ts) and
[inspectKarst](../karst-check.ts) after their usual inputs.

New Standard worlds link this profile. A saved world resolves its original cave edition through the exact retained catalog; an old 1.0 or 1.1 provider is not rewritten.

## Construction and support

The [bed](bed.ts) consumes the [existing plan](../karst-plan.ts)
and the signed owner variation. Each of two to five prospective tracks
has a different deterministic sequence over thirteen physical reaches.
After the shared turn, metre-scale corrections of −255 to +202 mm are
limited by the available run. Intermediate samples lie on the same grade
at every detail level. On either side of the walking strip a bank climbs
towards the higher neighbouring track and its wall. A wall recess is
7.2–21.8% of the local pitch. The vault rolls over the higher channels
and can shear laterally at a future divider. Both daughters inherit the
same points at that divider. Tilt tapers off before the real cap so its
measured centre is still over the walking strip, not the adjacent bank.

The [sweep](../karst-sweep.ts) splits the first floor fan across its
middle, so a high bank cannot be drawn across the approach. The first
and last half-reaches around the transverse turn remain free of sediment
even at far detail. No new vertices or colour changes are allowed on
the surface approach, external arch, entry floor or mantle. There is
no second collision mesh, draw pass, texture or independent animation.
The construction and [geometry check](measure.ts) run synchronously
inside the existing bounded stock path. Neither stores cross-job state.

The reader has no seed or sampled elevations from the builder. It
recovers the real cap plane and support at each reach. It projects
the banks and closures onto simple oriented sheets and clips actual
triangles through the entire walker width. It checks floor and roof
coverage, headroom and the ramp plane even between station samples.
Each permitted absolute grade must fit the half-stride rise allowance
**including** spherical-foot lift at a crease, in either direction.
At ankle height a bank can intercept a lateral ray before its wall.
The [rib reader](../karst-ribs.ts) compares neighbouring stone on one
common plane and still requires exposed walls at waist and head height.
A 65 mm concealed ridge or a lowered section of vault is refused even
when the landing, terminal and opaque labels still look correct.

## Evidence and limits

Run `npm exec vitest run tests/integration/settlement/incised-karst.test.ts`.
The isolated matrix covers 96 combinations of eight pitches, four seeds
and three detail schedules under the original 10,752-face cap. The two
cold replay cases use the same [watershed brief](../../../../../tests/integration/player/p20-karst-input.ts)
as the [1.1 comparison](../README.md#eroded-ribs-on-the-same-cut).
Their plan, all exterior triangles, normals and colours are unchanged.
The [independent readings](../../../../../tests/integration/settlement/incision-path.ts)
cast from the actual cap axes every 52.5 mm between the turn and the
first blind end. Heights on these samples agree within 0.001 mm between
far and near. The native [Havok walk](../../../../../tests/integration/settlement/karst-walk.ts)
uses the near cook only, reaches **every** end, checks each step,
pushes against its wall and returns to unmodified land.

| Seed | Exits | Sampled height range | Min clearance (near / far) | Max absolute rise per sample | Native steps |
| --- | --- | --- | --- | --- | --- |
| 239709 | 2 | 0.450 m | 1.917 / 2.002 m | 8.97 mm | 1,008 |
| 830159 | 4 | 0.507 m | 1.970 / 1.970 m | 9.45 mm | 1,718 |

| Seed | Cave faces (near / far) | Whole-survey byte change from 1.1 (near / far) | Native contact bytes, 1.1 → 1.2 |
| --- | --- | --- | --- |
| 239709 | 1,395 / 605 | −4,336 / +3,984 | 799,104 → 797,400 |
| 830159 | 2,371 / 1,023 | −9,384 / +8,268 | 685,128 → 681,456 |

The images use the same camera, the same cold player path and the same
830159 world request as 1.1, substituting only the `karst` provider.
This view is Chromium WebGL2 / Babylon at 1180 × 780, near, five direct
material batches, 79,714 triangles. The common landing and regular
distribution axes are still visible. The worker tests use local
scheduling. Far geometry costs more on its own; combined transfer fell
slightly, with no additional pages or batches in these two cases.
Neither a mobile performance gate, multi-angle review, a multi-floor
network nor excavation across chunk boundaries is claimed here.
