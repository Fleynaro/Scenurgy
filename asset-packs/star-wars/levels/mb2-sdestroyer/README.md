# SDestroyer modular level study

## Public draft

In Models, open **Star Wars → Levels → Star Destroyer · MB2 (draft)** or
`/models.html?model=star-wars%2Fmb2-sdestroyer-level`. The app uses the
existing modular layout and built-in procedural materials, not the original
source archive. Inspect Near, Mid or Far geometry and the two authored
preview hatches. Models' Flight mode offers free-camera inspection. This is
not an installed player-controlled World or a complete reconstruction.

The original survey archive has no ownership or license metadata and is not included. The Models draft only loads the authored procedural implementation below.
The builder does not load the GLB, other source meshes, original image
textures, lightmaps, UVs, vertex colours, or animated controllers.

## West hangar as an embedded ship room

[Open an Imperial Star Destroyer](../../spacecraft/ships/star-destroyer/) and select a port or starboard hangar under Locations. The isolated Windows Babylon view shows the two angled transitions of one cheek from close range. The opposite cheek uses the same profile and has its own lens assembly, not shining through the front face. No reference image, image-based interior or lightmap is loaded.

![Actual close inspection of the aligned capsules, satin rib front and blue guide strips](embedded-west-hangar.jpg)

- **Frame:** `buildMb2EmbeddedHangar(detail, prefix)` uses the mouth's floor centre as its origin. +Y is up, +Z goes into the room, and the outward Levels attachment faces -Z. Inside measurements are 42.8 m wide, 18.3 m tall and 45.1 m deep. The 30 x 12 m nominal mouth shares its frame with the host. A 0.76 m rounded inner lip trims just its corners; the bulkhead opening, floor and approach axis remain fixed. The thin bottom diffuser is flush to within 2 mm. No face spans the opening.
- **Construction:** The donor's raised walks, piers, rails, three ladders, ceiling shoulder and strips continue at their surveyed positions; three old side/rear personnel links end in recessed hatches. A small subset of original cargo remains outboard. The reusable wall bay has a continuous, slanted metal perimeter around narrow inset armor sheets. Some inserts have a shallow service split. Every gray rib uses the same builder and has a solid satin front. Both narrow cheeks carry their own recessed 6-piece capsule line. All capsules on each cheek share a fixed along-wall datum and a 90 mm joint along the bent depth line; only the structural braces flare sideways behind the optics. Less detailed passes combine the upper emissive segments while preserving both cheek directions and both lower cast bends. Recessed casings, access catches, crossbars and elongated blue service guides make up the lower assembly. These modules replace the older visible lining of the mounted rooms only. The standalone draft above is unchanged.
- **Floor and light:** At Near and Mid there are 195 individually owned plates and 34 mm recessed expansion seams. Far uses the same horizontal bearing plane with one finished face. Only upward tread surfaces receive the planar reflection; the deck is otherwise ordinary procedural PBR with no painted light streaks. Both rooms share one eligible gallery reflection pass at Standard/HD; Eco retains the PBR floor. The stage budget takes one neutral upper practical per mounted room. The other emissive fixtures remain geometry, not dozens of extra dynamic bulbs.
- **Identity and detail:** supply a stable occurrence ID per mount (for example `mb2Hangar.port`). A material batch retains exact surface-to-part ranges for every object it carries. The room submits 17,114/7,942/3,450 triangles at Near/Mid/Far. The Near mesh budget includes two separate machined cheek wells per fixture; no duplicated hull stock or new lights are allocated for the effect. Mid and Far simplify returns and rounding without changing the thresholds or deck contacts.
- **Checks:** `tests/integration/assets/mb2-embedded-hangar.test.ts` ray-tests sampled opening positions, corners, room depth, sill, jambs, ceiling and rear wall at every tier. It also checks limits, semantic identity, a detail-invariant contact stream, opaque frontal sightlines to both lens sets, the two lower bend gaps, and the floor's reflection plane. Repeat with `npx vitest run tests/integration/assets/mb2-embedded-hangar.test.ts`.

## Survey and units

The source GLB 2.0 has 57 nodes and 54 meshes. The main scene is flattened
into material batches; original door pairs have separate nodes. This
checkpoint uses measured _placements and dimensions_, not the original
triangle topology. The source remains in its right-handed Y-up frame.
Subtract [3552, 8, -2008] and use 0.0125 metres per source unit: 200 source
units for the measured 2.5 m visual door stock. This is an artist
calibration, not a unit declaration in the source.

Project selected deck faces at source Y=8/12/264 and major facade planes
along X/Z. A planar sweep splits at edge crossings and stations, resolves
coplanar exposures in grate/apron/plate/sill order, and merges adjacent
linear intervals. Short off-axis structure intentionally remains for a
later pass. Floor/wall stock IDs key the frozen survey coordinates rather
than the emit or draw order. A quantized closed tip is normalized only in
the survey adapter; independent modules still reject crossed edges.

Main-deck and threshold tests compare both masks at every 20 cm sample:
122,675 occupied cells match the selected original structural finishes,
with zero differences. Two deliberately modelled gate sills bridge the
original gaps beneath the wide shutter leaves and are tracked separately
from that ground-mask comparison. On 0175 the stock contact also reaches
the existing aft deck seat, closing a 0.05 m gap without changing either
opening or the surrounding source deck. A static lower-deck raster test
checks all 26 signed mouth approaches on the emitted stock. At 0165 and
0167 the original 0.05 m floor rise would hold an upright walking capsule.
Two short visible fittings per opening connect the actual Y8/Y12 seats,
leaving the original wall, aperture and port positions unchanged. A
separate headless native Havok test now walks an upright 1.80 m capsule
through all 13 exposed fixed-stock openings from both sides with the
production grounded controller. A second native test uses the standard
player capsule and holds one spawn across 0159, 0165 and 0175 with all
17 fixed cargo placements loaded. The planner provides only candidate
steps; native support and clearance accept or reject each one. The test
does not activate or time a dynamic
gate, claim an upper route, or substitute for a full live playthrough.
A read-only eye-level source atlas
identified 18 sections of at least 4 square metres. All 13 gate pairs have
ground on both sides. The samples at 0167 belong to the same connected
section in this bounded atlas; do not force a false division. This is
not a claim that all vertical circulation or every wall is reconstructed.

## Reusable assembly

- [Panels and frames](modules.ts): independent trapezoidal floors,
  perpendicular bulkheads, slopes, gates and cowls. Real backing extends
  away from the measured visible surface. Near ribs and emissive markers
  are reduced progressively at Mid and Far without changing contacts.
- [Main layout](layout.ts): 11 clear passages at 2.4 m and two at 4.8 m;
  26 opposing native Levels attachments. Five two-pitch inclines and the
  measured 0.20 m return above 0175 are separate shapes. The return is
  not a walkable upper corridor. The alternative T-shaped layout builds
  from the same reusable deck, wall and opening modules.
- [Ceilings](ceilings.ts) and [supports](supports.ts): eight measured
  high/low zones, 24 structural slabs, and five framed columns joining
  main floor to the two 3.2 m catwalk areas. One original coplanar overlap
  of 0.76 square metres is owned by the existing service-room ceiling.
  The additional union area is 5,385.305 square metres. A support is not
  a climbing surface or a proof of access; no stairs or lift are inferred.
  The paired uprights own the 20 full-height side faces also present in
  the axial survey. The wall adapter only removes exact signed copies
  whose complete backing lies within the support. It does not change
  the loaded outline, the deck/foot contact or the joints around them.
- [Catwalk ladders](ladders.ts): the L-walk has two original end ladders;
  the straight walk has one on the east end and none on the west.
  Each is a reusable passive assembly of two seated feet, two shaped
  rails and seven 0.10 m round rungs at 0.40 m pitch. The 3.20 m
  landing and 3.30 m rail tops are measured, not inferred.
  Near/Mid retain 12 radial sections with analytic normals. Only the
  Far draw uses eight; cardinal extrema and 12-section static
  contact remain unchanged. No climb action or route is advertised.
- [Catwalk guards](catwalk-guards.ts): four measured round rail runs,
  with 80 visible Near supports and six source-placed Far supports.
  Three ladder accesses have raked returns; the west straight end
  retains its upright returns, but no closing bar or unobserved
  ladder. The smooth west transitions share exact welded fan vertices;
  solid stock and the light Far silhouette both keep passage clearance.
  Original planar walking slabs remain unperforated.
- [Service fittings](systems.ts), [packageable cargo](cargo.ts) and
  [a separate G-passage assembly](junction.ts): swept pipe and six
  supported mounts, octagonal light coffer and finite practical
  light positions, three original cargo placements with manufactured
  lids and skids, and the measured 0270-to-0276 elbow with its two
  strip lenses. Appearance uses procedural stock and no baked lighting.
- [Doors](doors.ts): independent native reversibly sliding leaf ownership
  for 0270 and 0276. The recreated ornamental drive follows measured
  bind extents, not recovered game animation. Numeric layout tests keep
  the adjoining wall and static contact stock unchanged. A live Babylon
  preview showed the actual closure of 0270; dynamic World collision,
  persistent actions, and a controller for the other 11 openings remain
  out of scope.
- [East consoles](east-console.ts) and [plinth](east-plinth.ts): two
  measured console chassis with four and one independently angled
  optical panels. The same deck supports both and the 0161 approach
  stays clear. The original 0.70 m high plinth has separate reusable
  cap and riser faces, a real 45-degree miter and one stock edge, not
  a trench or a step across the approach. The portal has a 0.30 m
  wall reveal with one inward face at each jamb and under the soffit;
  the native 0.20 m door datum/ports and 2.40 m opening do not change.
  No controller is added for this opening.
- [Factory light standards](factory-lights.ts): restores four surveyed
  inward-facing standards with a flexibly instanced leaning body, two
  approximate illuminated covers, and original floor locations.
  Far uses one eight-triangle silhouette and a joined optical rim per
  prop; contact remains unchanged. The preview can opt into a shared
  two-light pool of genuine directional sources selected by viewpoint.
  No fixture is interactive and no light is baked.
- [West opening sill](west-sill.ts): the 14.40 m central flat band
  joins three independently measured 2.40 m low ramps. The original
  shelf, grate, tread and small edging each get one continuous owner;
  six real ramp cheeks and four exposed toe-panel gaps seat the structure
  on the original deck. The taller X1176 fascia remains owned by the main
  wall. This band keeps the sky opening unfilled and adds no paths,
  doors or invented end caps. The adjacent tapered window sections
  are independent source pieces, not implied by this band.
- [Upper bay perimeter](upper-perimeter.ts): original 35.20 m by 16.00 m
  U stock with a centre tongue and independently configurable axis and
  depth. Paired upward and downward faces sit at 7.10 m and 6.30 m.
  The plates own each full exposed contact once, keeping six underside
  bearings and twenty correctly seated upright wall fragments. No
  new route, stock below the central opening, or fake access is added.
  The source floor-looking face beyond the Z1728 deck seam is a
  non-solid *skies/normallight* proxy, used also on walls and ceilings,
  not the original solid *Floor_Hangar*. It remains an opening.
- [Chamfered hangar recess](recess.ts): a 6.00 by 8.40 m stock base
  reaches the exact original -6.50 m datum, with four axial bearings and
  four actual 45-degree sides. A 0.40 m inward return attaches the liner
  to the single 10.72 square metre upper collar at main-deck height.
  The octagonal hole remains visible; the ring does not duplicate the
  existing deck or advertise a route. The separate recessed hardware
  and caution pattern are intentionally not implied by this shell.
- [Central high soffit](high-soffit.ts): three original 0.80 m bands
  give the lower face a signed area of 69.12 square metres at 15.10 m.
  Three measured 45-degree returns meet the separate original 0.80 m
  upper mounts and the existing ceiling. The outer edges seat against
  the existing axial frame; matching material strips are mitered at
  the actual stations rather than capped or extended over the middle.
  This does not add the two distinct transverse bands or a new route.
  The underside, darker bevel and brighter mount keep separate matte
  procedural coatings. Their relative cool greys use measured aggregate
  source albedos only; no source image, UV, colour array or baked lighting
  is required by the builder.
- [West service-hall corner inserts](service-corner.ts): four original
  8.70 m full-height angled faces, each with a measured 2.80 m run
  along both axes and two 0.40 m axial returns. The same symmetric
  reusable profile rotates between corners. Its feet, heads and
  short returns contact existing floor, roof and walls without
  replacing any doorway, adding a cap or advertising a route.
- [East service grating](service-grate.ts): five original upper deck
  bays retain their exact floor IDs and original static contacts.
  A reusable 64 by 64 procedural color-and-coverage map applies only
  to those planes in the private Gallery. The four strips and signed
  returns of the 32.56 square metre shallow lower perimeter leave the
  inner sky opening exposed. No lower floor, imported map or UV,
  baked light, new route or World transparency change is implied.
- [West hangar shoulder](hangar-shoulder.ts): original 43.40 by 42.80 m envelope.
  The asymmetric plates, sloped returns and mounts use the
  shared procedural matte batches. The ten rib ends abut
  the eastern mount without closing the opposite end.
- [Recessed hangar strips](hangar-strip.ts): eight measured west and
  central troughs, each 0.90 m wide across the existing lower rib edges,
  with a 0.30 m recess to the 0.30 m self-lit lens. Independent length,
  aperture, lens width, descent and orientation define geometry only;
  there is no generated end cap, copied optical texture, baked light or
  additional dynamic light. W54a passed 50/50 structural tests: all eight lenses
  and their bevels cover 323.655 square metres, with 48 extra triangles
  and a single added draw. W55 shows the five west strips in the same
  1440-by-900 Near/HD camera as W53; the three central strips are outside
  the frame. The two preview lights and pixels below the rims match W53.
  This confirms self-emission and seating, not lighting the whole hangar.
- [One-sided aft fixtures](hangar-aft-fixture.ts): two 33.60 m light
  strips with one source bevel each and four visible end seats. The
  seats project 0.80 m from the wall and carry only the surveyed front
  and self-lit side return. The opposite lens edge stays open. Do not
  add a second bevel, floor, back, end cap or cast light. Shared ship
  geometry keeps its own surfaces, except the covered synthetic rib end
  caps ceded to the four bearing fronts. Native verification pending.
- [Aft wall sconces](wall-sconce.ts): six surveyed wall-mounted fixtures
  in two mirrored rows of three, independent of the larger overhead
  strips. Each repeated lamp is reconstructed from a reusable angled
  profile, two wall-seated clips and a separate optical surface, not the
  original triangles. The coarser Far profile retains the measured
  extents, wall seating and light-facing slope. The detached source glow
  cards are omitted. W58 passed all 54 structural tests, including
  measured wall attachment in all three LODs. The change adds 528 Near,
  480 Mid and 108 Far triangles without more batches or changes to
  static contact, passage, or local lights. Rendering not verified.
- [East service-side wall](splayed-wall.ts): a separate original 45-degree
  room boundary from (4824, -3416) to (5208, -3032) in the source XZ frame,
  seated between the current floor at Y=8 and the 4.70 m finished head.
  The recessed primary surface covers 31.905 square metres. Independent
  lower and upper bands project 0.283 m and retain signed mitred
  returns; all five exposed surfaces total 47.704 square metres.
  The upper and lower bands do not receive decorative caps behind the
  adjoining axial walls or close the middle recess at the forward plane.
  The shared procedural PBR stock and 12 triangles at each tier add no
  batch, light, attachment or gameplay behaviour.

- [Dressed level](dressing.ts): the private presentation composes all
  seventeen original cargo placements across the map. The original three
  stay integral; the other fourteen reuse two procedural case sizes in
  a bounded dress layer. At Far that layer retains twelve visible
  triangles per box and shares the same authored stationary collision
  as Near. No destructive behavior or source material data is copied.

- [Private construction contract](semantic.ts): per-part roles, relative
  stock poses, typed opaque finish slots separated from material
  substance, native ports, protected fixed shell classification, and
  bounded single-LOD geometry with a contact digest. The vocabulary is
  intentionally not registered in the public pack at this checkpoint.

## Private owned walkthrough

[Walkthrough preparation](walkthrough.ts) uses the same original-position
shell and stationary cargo dressing, with all 13 fixed-stock openings
unactuated. It removes the two moving preview-leaf draws from this
presentation only: it neither promises an open mechanism nor changes the
original level projection. Rendering has no authority over contact.

The complete authored shell (including its original static fixtures) and
the separately instanced cargo-dressing contact are partitioned at triangle
boundaries. Each portion has a stable, framed native owner and a digest over
both numeric envelopes. Independent claimant buffers are revalidated by
the existing player contact lease before movement. Coverage is asserted
only for those authored static solids in this private scene, not for
unmodeled areas of the source; there is no public registration or save.

[Native owned-walk tests](../../../../tests/integration/assets/mb2-sdestroyer-owned-walk.test.ts)
check byte preservation, detached ownership, partial or modified payload
rejection, disposal and a continuous lower-deck itinerary. The tests use
Havok with NullEngine, not a browser or a controller for the real doors.
Visual/navigable upper areas and a complete live playthrough remain
separate acceptance gates.

## Completion checklist

| Original group | Evidence in this private branch | Still needed before accepting the whole level |
| --- | --- | --- |
| Principal deck and 13 main openings | Original ground-mask samples and 26 native mouths; east service-side diagonal has a separate source witness | Finish other off-axis room boundaries and certify adjacent room and gate approach dimensions; run a complete first-person traversal only after the level is installed |
| High bays, hangar and exterior void | Eight major ceiling zones, central and west U members, aft beams, down-facing strips and the original open perimeter | Remaining independent transverse shell runs, oversized pipe layout and upper volumes; distinguish sky-only proxies from actual backing |
| Upper landings and service recess | Two supported catwalks, three source ladders, original lower collar and open upper ledge | No verified gameplay climbing, controller or path to the high U ledge; retain the open void rather than creating access |
| Props and controls | All seventeen surveyed cargo positions via the private dressed entry, plus installed fixtures/instrument contexts and two preview-controlled gates | Usable mechanisms, more procedural instrument finishes, other door control state and dynamic World collision; no public/default registry entry |
| Reuse, detail and review | Four tests in the independent T-landed [fixture](../../../../tests/integration/assets/mb2-sdestroyer-alternate.test.ts), signed source checks, and scoped Native Near/HD evidence | A multi-view pass of the final assembled original and user visual acceptance; the fixture is not a finished level or avatar traversal proof |

The two high glazed observation bays are installed from the same
[dimensional shell module](observation-bay.ts). The central room's
4.80 by 1.60 m deck and aft room's 4.80 by 1.20 m deck have separate roof
profiles, visible internal ceilings, signed cheeks and independently
transmissive panes. Original glass planes have contact but no pedestrian
ports. These enclosed shelves do not imply a climb route. The material
labeled skies/normallight is not evidence for any additional deck.


## Evidence and limitations

Run `npx vitest run tests/integration/assets/mb2-sdestroyer.test.ts` from
a normal installed checkout. W14 passed all 19 targeted tests in 2.98 s:
floor mask, ceiling area and exclusive ownership, supports and ports,
semantic IDs under reordered draws, alternate assembly, no degenerate
uploaded triangles, real LOD complexity and shared contacts, gate
clearances, and native controller endpoint/reversal/isolation. The W14
test run was numeric only. A private W09 HD inspection showed the cargo
room, and later W11/W13 native previews showed the elbow and actual
closing state. These previews are review evidence, not a final art signoff.

W15 passed 21/21 tests, including scoped console contact and 0161 clearance.
W17 passed all 23 targeted tests in 4.58 s. It added combined ownership,
orientation and finished area checks across all three LODs (0.750 m²
per jamb, 0.720 m² soffit), as well as exact plinth miter, cap area and
floor contact. W18 compared the same camera and lighting against W16 in
Babylon 1440×900 Near/HD. The jamb no longer draws two overlapping
surfaces; the plinth reads as stock with a real upper edge. The section
remains sparsely furnished and is not production art approval.

W20 passed 26/26 targeted tests in 4.78 s, including the exact three
ladder seats/landings, open center and between-rung clearance, shared
contact and semantic geometry at every LOD. Reducing only Far saved 240
triangles, retaining the existing strict 15,000-triangle total limit.

W23 passed 28/28 numeric tests in 5.87 s, including guard feet, open
mouths, identical contact across LODs and outward nondegenerate welded
faces. Far adds 160 triangles; the existing total limit still passes.
W24 compared the new Near rail silhouettes in the exact W21 camera and
preview lighting. That frame has 33,904 triangles and 25 draw calls.
It does not verify Far visually or the eventual in-game camera.

W25 passed 30/30 targeted tests in 6.68 s. It checked all four exact
mounting transforms, physical feet, source envelope, welded Far heads,
the existing Far cap, and bounded lighting without a change to the
default service-room inspection. W26 showed all four standards and two
actual pools in one 1440×900 Near/HD hangar capture (34,280 triangles,
25 draws); there were no additional fill or atmosphere passes.

W27 passed 31/31 numeric tests in 7.04 s. It verified exclusive ownership
of 20.8 square metres of visible support faces and a 240-triangle
reduction against a recreated duplicate fixture. W28 used the exact
W26 camera and lighting: the two visible catwalk support columns stop
showing cross-hatched faces and the two light pools remain; Near falls
from 34,280 to 34,040 triangles at the same 25 draws.

W31 passed 33/33 numeric tests in 7.35 s, including 83 original height
probes of the three slopes and the uninterrupted upper sill, exposed toe
panel ownership, cross-tier contact and an alternative orientation. W32
showed the supported full band and all three ramps in one native Near/HD
frame (34,068 triangles, 9 visible draws) with two review lamps; no sky
or invented closure was rendered. This is not a game traversal check.

W34 passed 35/35 targeted numeric tests in 7.92 s. The two source cap
planes each occupy 96.88 square metres; negative controls preserve
0.960 square metres of measured counterfactual duplicate trim for the
test only. The final mesh holds the exact centre opening, byte-identical
upright faces, and 26 existing attachment ports. The net Far change is
48 fewer triangles. W35 used one native 1440 by 900 Near/HD view
(34,020 triangles, 8 draws, 2 preview lights). With preview sky off,
the authentic exterior void reads dark rather than as a rendered
lower deck. Only the top and upright bearings are seen from that view;
the downward surface was verified numerically rather than visually.

W36 passed 37/37 numeric checks in 8.43 s for the original floor and
inward lining. Its W37 shot still showed an artificial dark gap around
the lining because the original upper collar was missing. W38 passed
38/38 in 8.41 s: the surveyed collar has one signed owner, all 1,260 raw
top probes match the open centre and each of the eight bearing joints
matches both adjacent surfaces. Far adds 24 triangles vs the pre-recess
base and keeps the existing 15,000 limit. The W39 native Near/HD view
(33,852 triangles, 9 draws), using the unchanged W37 framing and lights,
shows the supported continuous rim, the opening, and the room below.
The finish is procedural stock, not source color calibration.

W40 passed 40/40 targeted numeric tests in 8.92 s. Its 22,848 original
20 cm probes verify the lower profile and open middle; seven vertical
witnesses verify the prior ceiling and the new sloped clearances.
Outer axial seats, both edge levels and upward stock contacts share
the surveyed positions without duplicate faces. The same 18 module
triangles at each tier yield 33,870 Near and 14,778 Far overall.
This is a static geometry check, not a character traversal check.

W42 passed 41/41 tests in 9.96 s. The three finish batches preserve the
exact position, normal and contact arrays and all native ports and
mechanisms at every LOD. The matched W41/W43 Babylon 1440 by 900
Near/HD views keep the same two preview lights, exposure and framing.
The ceiling assembly reads as attached in W43; unaffected ceiling and
wall pixel witnesses remain the same. The three distinct finishes
raise visible draws from 9 to 12 without an added triangle or bitmap.

W44 passed 43/43 numeric checks in 10.58 s, including twelve signed
faces, sole ownership in every LOD, original bearings and a separate
two-orientation annex. Those inserts add 24 triangles, with 33,894 Near
and 14,802 Far overall. W45 shows the visible pair of full-height rear
corner inserts and their ties in one real 1440 by 900 Near/HD frame
(9 draws). The room remains partially furnished; this is not a
complete room reconstruction or a traversal proof.

W46 passed 45/45 numeric tests in 13.21 s, including all three LODs,
exact signed grate and rim areas, binary coverage and original contacts,
unchanged light/control data, no duplicate opaque owners, and
independent reused orientation. W47 used one actual 1440 by 900 Near/HD
view of the west portion of those bays (33,860 triangles, 12 draws,
64px procedural map, 21,844 bytes including mips). Open grating and the
nearby lower strip read without a fake lid; this one optical view does
not establish whole-room completion, travel or render behavior at all
distances. Far is 14,768 triangles.

Still absent: full sloped shell and all upper volumes, gameplay climbing or
traversal to the upper walks, calibrated tread finish, six source usable
entities and one of seven source static props. Real collision while opening/closing is not implemented. No claim
of complete scene fidelity, production visuals, physical mobile
performance or redistributability follows from this checkpoint.
