# Terrain rendering

[Parent overview](../README.md)

Owns camera controls and native vegetation and standing-water render leases. Keeps visual material, physical contact and authoritative World state separate.

**Entry point:** [terrain-camera.ts](terrain-camera.ts). See the camera, tree-lease and water browser fixtures.

The free camera requests the same two-tile residency window as the orbit controls. Crossing the existing X thresholds updates demand. Leaving flight restores the previous orbit demand, including its choice inside the hysteresis band. The [surface inspector](inspection.ts) resolves a hit against a resident terrain tile, a closed water mesh, or one specific thin tree instance. A tree reports the distribution's checked feature key, its anchor in the viewport frame and the material of the picked prototype part. Retiring the mesh also retires its selection.

In the ordinary two-cell view, preparing another camera position does not
retire the installed draw and native pair. Reversing into the same completed
coverage before the ownership swap keeps its original meshes and Havok bodies,
including a late cancelled worker receipt. Once a swap starts, the old marker
is cleared before touching contacts; a reversal then rebuilds and independently
ray-checks its target, rather than relabelling a partial east/west frame.
The [real grounded reversal](../../../../tests/integration/nature/terrain-grounded-reversal.test.ts)
uses the actual orbit input, retained World, transfers and Havok bodies. It
measures avoided work, not frame rate or walkability.

A cold Player Restore starts at the same two scenery cells directly, without
a fresh relief survey. The [view](../terrain-view.ts) uses the existing
small metadata admission for those serial 512 KiB calls. If the preceding
Site's retired encoder is still charged, no detached scenery or presentation
is attempted before credit; a canceled view leaves no waiting receipt.
Native contact still uses its independently validated original bytes and
does not borrow a new allowance or inherit scenery readiness.

[Tree shadows](tree-shadows.ts) borrow the actual visible thin-instance meshes
at each completed handoff, including signed travel and restoration. One cached
512² or 1024² solar map frames their native bounds with the same
[aperture](../../rendering/atmosphere/shadow-volume.ts) as the settlement.
Only ground receives these silhouettes. Trees do not shade themselves, water
or cave interiors. Missing instancing, inconsistent batches, more than 75
pages or more than 131,072 / 262,144 submitted triangles withdraw the map,
not the trees, lighting or contact. These are workload limits, not phone timings.
[Lease tests](../../../../tests/integration/nature/tree-shadows.test.ts) check
withdrawal, rebasing and recovery. The [terrain browser test](../../../../tests/browser/terrain.spec.ts)
checks actual instanced depth submissions, not just the installed vertex count.

**Extend terrain (G)** is a separate, opt-in spectator projection. It requires active free
flight and this terrain capability; modifier shortcuts do not trigger it. [Flight range](flight-range.ts)
holds the old two-tile view while a signed 5×5 neighbourhood loads through the existing
worker. [Display leases](landscape-lease.ts) upload disabled meshes; a complete transition
activates the new window at once and translates retained ground, water and trees relative
to the same 64 m origin. The inspector translates hits back to logical metres. Direction
comes from actual horizontal travel, including strafing, not only gaze. The camera waits
inside resident bounds; the last committed view survives a failed or superseded demand.
An exact reversal into the installed centre immediately revokes the staging permit and
removes the stale window's camera constraint. Its in-flight transfer remains charged until
settlement but cannot rebase or block this view. Distinct uncovered directions still let the
running shift finish, then use only the newest target. The [demand regression](../../../../tests/integration/nature/flight-demand.test.ts)
delays a real worker transfer across this reversal, verifies both a valid late receipt and
a corrupt one, then continues with the already installed meshes and one worker credit.

For a supported signed v3 canopy view, the common residency may keep exactly
one outgoing fringe to make a one-step reversal cheap. Only its old-only
leaves count: at most five and 512 KiB, within the unchanged total cap. Their
meshes and optical labels are hidden immediately, and a different target
reclaims them before reserving another page. The [landscape lease](landscape-lease.ts)
compares the actual indexed CPU geometry (banks, water, normals and colours)
after parking, then the normal canopy admission runs again under the same
live World and recipe. Unrepresented legacy tree/soil tiers and large fringes
keep the original worker reload. There is no new collision or GPU proof.
The [mixed wet return](../../../../tests/integration/nature/flight-wet-rewind.test.ts)
checks the same Babylon water and signed canopy feature, refused tampering,
exact charges, reclaimed leaves and a fresh 25-page cold replay.

During this spectator projection the old physical window is withdrawn, not advertised as
collision-ready terrain outside its grant. Exiting restores the ordinary orbit demand and
checks native contact anew. **Reset view** also discards the bookmark. Exiting flight and
then saving a checkpoint preserves the last displayed logical eye, gaze and window centre,
not transient worker jobs or rendered chunks. **Continue → Free flight → Extend terrain**
uses it only if its witness matches the restored landscape. This is not actor traversal,
a new journal event or a claim that settlement roads extend out of this terrain survey.
See the [browser replay](../../../../tests/browser/flight-expansion.spec.ts).

The [flight lease](landscape-lease.ts) installs a gallery's checked stone patch in
one extra ground-material draw, in the same transaction as the reduced bank and
its forest. It charges every position, normal, colour and active index. One
stable slot table distinguishes approach, arch, vault, floor and endwall under
native picks. Disposal retires layer attribution before releasing each mesh.
`data-flight-cave-triangles` counts installed gallery faces only. The [public G
test](../../../../tests/browser/flight-expansion.spec.ts) checks upload and exit on
seed 50103. During local desktop inspection (Chromium, SwiftShader, diagnostic
Gamepad isolation), the first 25-owner window had 1,320 cave faces, 21,792
combined ground faces, 93 trees and 1,057,530 charged resident bytes. The initial
eye looked directly into a ridge in this capture; the presence of cave faces does
not imply a readable overview or a pass on visual quality.

On first activation only, [launch clearance](flight-overview.ts) reduces the
already decoded bank, gallery and water vertices inside a one-cell view cone to
one possible higher eye. No re-sampling, rerouting or per-frame geometry scan.
Apply it once on the first **visible** frame, not while waiting for the window.
Do not lift a restored camera or stop subsequent descents into the terrain.
[Test coverage](../../../../tests/unit/flight-bookmark.test.ts) includes reverse
completion order, off-axis high terrain, signed origin, restoration and descent.
The local seed 50103 diagnostic now shows the ridge crest and valley at eye Y
131.5 m instead of facing a close grey flank at 97 m. Seed 41017 starts at
119.6 m. The visibility fade is a separate atmosphere concern; no eye height
is a physical or optical certificate.

## Signed canopy projection

The [range host](flight-range.ts) requests `compact` or `full`
[stock](flight-grove.ts) for new v3 flight. A validated v2 camera always
selects the original lease, regardless of the new host setting. Either way
the three original surveyed owners retain their own published trees.
The recipe pins geography, growth and stock, not display LOD. No new growth
is written to the World, and no trunk has physical authority.

[Grouping](canopy-plan.ts) uses the signed camera owner inside the inner ring,
eight neighbours and sixteen outer cells. The work limits in triangles including
instances are 52,544, 10,752 and 7,680 per cell respectively. Exceeding the
requested tier demotes that cell together; it never omits a tree. Compact
requests real far stock only. Across 25 cells the respective pooled ceilings
are 261,440 and 192,000 triangles, at most nine or three visible meshes.
The separate depth pass may withdraw if its own budget is exceeded. Each
signed owner pays a conservative 92 or 48 KiB range share plus 512 bytes per
survivor against its existing resident allowance, not a GPU heap measurement.

Two [banks](stock-pool.ts) own separate geometry bindings, since Babylon
writes thin-instance attributes onto geometry. Only display handoff publishes a
new mesh-to-root table. Its real index ranges supply part attribution; cosmetic
maturity is an index, not years. The [lease tests](../../../../tests/integration/nature/canopy-lease.test.ts)
exercise Babylon rays before and after rebasing, rejected transfers and cold
camera recovery. [Worker tests](../../../../tests/integration/nature/canopy-worker.test.ts)
saturate the stock policy independently of natural thinning.

Local Chromium/SwiftShader inspection with the optional host requested on
seed 41017 and diagnostic Gamepad isolation: signed stems increased from
198 to 215 across westward flight. At 1152×720, the seven resident groups
contained 46,254 then 60,992 triangles; four then five submitted instanced
colour draws were visible. At 704×456, three groups submitted three draws
both times (31,152 then 32,624 resident triangles). Six original stock draws
were separate. This was not a device benchmark. The high camera still showed
sparse, faceted distant crowns, particularly through haze; this does not prove
close visual fidelity, a living canopy or physical contact.

Fresh flights request pooled stock through [terrain view](../terrain-view.ts),
using compact when the initial render width is below 850 pixels. A valid v2
bookmark permanently selects the exact earlier distribution and mesh owners
for that session. The [historical fixture](../../../../tests/browser/terrain-v2-source.ts)
is a real isolated checkpoint recorded before this activation: the public G
flow on seed 41017 with a negative signed origin, followed by Exit and Save.
The [browser tests](../../../../tests/browser/flight-expansion.spec.ts) verify
old Continue, fresh entry, a westward handoff and fresh cold continuation
without asking the renderer to override a version. They check native offscreen
draws against all displayed trees, not just the pooled subset. A small viewport
exercises the lower tier in Chromium; it is not a handset performance test.

## Optional signed ground-cover projection

A fresh range may explicitly request [understorey](flight-cover.ts).
Exact v2, v3 and v4 bookmarks override that fresh choice. A cold v4
visit without a quality request takes the compact meshes, not another
generation. The initial three survey owners retain their old vegetation.
This path does not install a collider or change the depth caster list.

[Cover grouping](cover-plan.ts) uses the same [window priority](stock-groups.ts)
and hidden-bank mechanics as trees, but in a separate material, mesh
and pick domain. The nearest, inner and outer owners permit 32,768,
5,632 and 3,328 triangles each. At most twelve full or four compact
groups can present, with 131,072 or 83,200 effective triangles. Compact
requests only the actual far geometry. Every participating owner reserves
32 or 12 KiB for its pool share plus 640 bytes per accepted station, under
the same per-tile residency check. These charges are not GPU measurements.

[Range tests](../../../../tests/integration/nature/cover-lease.test.ts)
measure actual Babylon picks on a cut owner through a shift and failed
handoff, then cold replay across quality profiles. The [saturation
test](../../../../tests/integration/nature/ground-batch.test.ts) keeps
all 3,200 stations, including full-pool demotions. With only the host
option enabled on seed 41017, local Chromium/SwiftShader 1152×720
showed 1,255 signed stations at entry. A descent into a neighbouring
window submitted 11 instanced ground groups with 1,149 stations and
47,238 triangles. The ordinary inspector picked a tuft blade and a heath
stem in cell (0, −2), on bank faces 509 and 635. The dry slope was still
too uniform and the bush silhouette faceted. This is not a visual parity
or physical phone result.

The [player control](../../player/FlightExtension.tsx) receives only a
[view-specific preference](../../rendering/flight/extension-choice.ts).
It cannot change active banks or rebind a camera. [Public UI tests](../../../../tests/browser/flight-expansion.spec.ts)
exercise the unchecked and checked paths, touch activation and the exact
[pre-cover v3 checkpoint](../../../../tests/browser/terrain-v3-source.ts)
recorded via the ordinary player before this control shipped.

## Close signed soil

Only opt-in v4 signed banks use the [soil program](soil-finish.ts).
Unorm8 station climate enters a distinct attribute, not alpha or RGB.
Heat and moisture vary the dry tint, frost dampens the aggregate, saturated
sediment subdues the small-scale normal. Full evaluates three four-corner
Hermite fields, compact two. Analytic gradients change the PBR lighting
normal in its tangent plane, not mesh vertices, picks or native support.
Screen derivatives attenuate undersampled bands. The logical phase changes
only at successful handoff via the [signed frame](../../rendering/finish-frame.ts);
each lattice corner wraps independently. No texture, separate draw or
per-instance overlay is allocated. Each bank accounts for the 2,164-byte
worker stream and one equal device attribute in addition to cover residency.

The [material review](../../../../tests/browser/soil-review-scene.ts)
uses equal geometry, light and albedo across a wet/dry/cold comparison.
On 512 × 384 and 700 × 440 Chromium WebGL2/SwiftShader, the 16 m stress
panel's mean RGB shift after a 64 m diagonal handoff was at most 0.0353/255
(maximum 1/255); an independent oblique 4 m pitch shifted by < 0.00041/255.
Both returned exactly. Full and compact differed by 1.34–1.48/255 at the
close pose. At 177 m the small band vanished but the coarse one was still
resolved. At the 1,500 m test pose no dry pigment detail remained. These
are fixed optical probes, not a claim of pixel equality between drivers.
The review waits for the actual scene, not just a temporary shader
compilation: after the other sky finishes a hot effect could return early
and produce only the clear colour. Every sampled frame must now draw
exactly one test board with the climate attribute active and normalized.

For a separate player check choose **Generate world → Free flight → Ground
cover → G**. At 1152 × 720 the following fresh seeds in the dev player drew
the normalized climate stream on actual visible ground (near and far counts
are visible draws, not the 25-cell working set). Look toward each listed
point, fly until 2–5 m from it, then pick the visible feature in the inspector.

| Seed   | Survey and aim (x, y, z), metres        | Signed cell / station · part · bank face | Overview → close draws |
| ------ | --------------------------------------- | ---------------------------------------- | ---------------------- |
| 50203  | Desert (25.91, 1.57, −24.94)            | 0,−1 / 150 · boulder-0 · 471             | 12 → 2                 |
| 52977  | Saturated tundra (21.36, 19.65, −78.34) | 0,−2 / 197 · blade-3 · 595               | 10 → 3                 |
| 110747 | Snow (38.24, 24.86, −97.68)             | 0,−2 / 121 · boulder-0 · 393             | 11 → 2                 |

All 40 observed draws across those six frames used a live 4-component
normalized unsigned-byte attribute. This is not a native support test or
a handset measurement. The ground has local pigment variation but remains
soft at close range. Individual rocks are coarse and unshadowed; wet plants
are sparse. Before the diffuse shoulder below, the snowy pose
at (38.15, 27.55, −97.31) visibly lost detail:
in the unobscured left rectangle x=[20,420), y=[160,620), the red, green
and blue channels hit 255 on 0.8%, 66.1% and 99.7% of pixels respectively.
None of these observations imply photorealism, physical interaction
with the plants or changed World facts.

## Pale ground under full daylight

The snow comparison above exposed saturation. Before applying aggregate
detail, reduce the diffuse peak of **bright cold soil only**. With linear
peak `p` and excess `e = max(0, p − 0.48)`, a fully snowy interior uses
`p − e²/(0.30 + e)`. This shoulder joins with unit derivative and
preserves channel ratios. Its contribution vanishes at the protected collar.
This is not global exposure, a new biome or geometry.

With the reference blue-biased swatch (0.76, 0.82, 0.88), directional
intensity 4.5 and the plate from the material review, both program variants
retained blue variation (standard deviation 1.76–2.24/255), without clipping
any of the 12,288 sampled blue values per pose. The untouched control clipped
all of them. The largest 64 m diagonal shift was one code value. In a second
ordinary flight at seed 110747 from the same camera pose and the same 184,000
pixel rectangle, clipping fell from 0.8/66.1/99.7% to zero per channel.
The mean RGB was (214.35, 224.01, 229.16) and blue standard deviation rose
from 0.055 to 2.69. The same outcrop and bank face remained visible.

An independent dry alpine hold (90821, camera 34.59/48.07/−97.75,
looking at 34.56/44.46/−98.61) had no clipped channels in the same area,
mean (228.28, 235.63, 236.20) and blue standard deviation 3.12. The
actual pick was boulder-0 on 0,−2 / 120, bank face 392. This is one sun
and two angles, not unrestricted exposure control. Distant steep faces
in that second view still show fluting where the bank transitions and
the sparse stones remain unshadowed.

A fresh flight can select [branching woodland](../../../../asset-packs/nature/builders/tree/growth/README.md#shared-woodland)
using `?trees=branching`. [The stock pool](stock-pool.ts) owns one
depth-writing, alpha-tested PBR atlas per family across both banks and all
tiers. [Inspection](inspection.ts) rejects transparent holes using actual
hit UVs. Saved camera editions take precedence over launch preferences.
