# Venator-class Star Destroyer

[Star Wars pack](../../../README.md) · [Worker registration](../../../worker-assets.ts) · [Class builder](builder.ts) · [Gallery](gallery.ts) · [Asset SDK](../../../../../packages/asset-sdk/README.md)

## Current refit in Models

![Republic Venator seen from below, with a red keel stripe interrupted by two inset openings](refit-keel-hd.jpg)

**Republic fleet · Near · HD orbit.** [This underside view](refit-hd.json)
uses the exterior only. The current exterior has 41,922 hull triangles in
73 source batches. A separate HD live exterior review issued 187 geometry
draws with the shutter, engine stock and eight independent station controls
partitioned. The extra draws buy independent local transforms, not more
triangles. The model has no surface-map
uploads: the cladding is procedural geometry. The shared inspection
sky and reflection probe use 21,844 and 32,760 bytes respectively. These
counts describe this camera and preset, not a frame-rate estimate.

### Live systems

Open **Interactions** in Models. **Engine power** changes the visible
drive emission continuously after generation. The same camera at 0 and 1
shows the inactive lenses and lit rings. The neighbouring windows, deck
strips and studio illumination are not on that circuit.

![Cold aft lenses, HD](live-power-off.jpg)
![Full brightness, unchanged aft camera and exposure](live-power-full.jpg)

Select a shoulder assembly. On Near and Medium each of the eight labels
(port or starboard, 1–4) has independent retained rotation and elevation.
The short **Recoil** button animates only the sliding insert, then returns
it to the posed mount. Far draws only the rotating shell; there is no
pretend slider for missing geometry. The following HD pair uses the same
camera with just starboard station 3 changed (rotation 0.79, elevation
0.89). This is a visual inspection rig, not a physics simulation.

![Station three before posing](live-original.jpg)
![Station three after posing; its footing and neighbours stay still](live-posed.jpg)

The [refit hull](refit.ts) corrects the keel plating and red recognition
strip, inset belly openings and the dorsal shutter assembly against the
[new reference set](https://github.com/Fleynaro/WorldGen/tree/ec24fa26addc8b4c02138ca23afe01235c11b667/model_references/star_wars/Venator-class%20Star%20Destroyer).
Both waist mouths and the command window bands accept the corresponding
[interior modules](../../../levels/venator/README.md).

![Four separate shoulder mounts and blue inset deck fixtures above the waist](refit-shoulder-hd.jpg)

The [shoulder builder](refit-shoulder.ts) seats each round mount on its
own level base. The four mounts and four light housings per side are
individually addressable and inherit support from their respective wing.
Only the lenses emit light; the deck does not carry a baked glow.

![Side view of the upper edge rising toward the recessed side bay](refit-rail-hd.jpg)

The upper armour keeps the same cross-slope as the wing narrows. The
side wall meets that plane, rising from 14 to 35.87 hull units above
the centreline at the waist. [One plane](refit-profile.ts) runs from the
front of the recess to the start of the main hangar. The outer contour
changes direction there without folding the armour or its inset radiator.

Both 48 × 18 side openings sit halfway between the upper and lower rails.
In the 1000 m drawing their centre is at Y=10.933 and the sill at Y=1.933.
The guides, fitted room, attachment and collision clearance share that
[installation height](mounts.ts). The dorsal hangar and the independent
walkable Levels route retain their own original floor datums.

![Port flank with a single uninterrupted bay, chamfered rim and recessed equipment runs](refit-waist-hd.jpg)

Both flanks have one clear entrance apiece. A bare refit hull without
room reservations retains shallow decks and recessed service walls. In Models
and the flight visual asset, [both hangars are permanently fitted](../../../levels/venator/installation/README.md).
The
[waist builder](refit-waist.ts) preserves the chamfered frame, guiding
lights and continuous lips. It removes the repeated full-height dividers
along the entire service run, including the aft slopes.

![Bow-to-stern view showing the continuous side strip and the two sloping shoulders](refit-beam.jpg)
![Close view of the starboard service belt ahead of the waist](refit-belt.jpg)

The [shared service kit](../../shared/service-surface.ts) fits uneven
sleeves, louvers, stepped hatches and clusters of separate lenses to
each change of sweep. **Seed** changes their addresses. **Panel density**
controls extra fittings. **Running lights** switches the actual emissive
lenses, not a painted halo: [same camera with lights off](refit-quiet.jpg).
The visible fronts remain open to their respective side hangars throughout.

[Medium](refit-mid.jpg) drops the returns and fine seams.
[Far](refit-far.jpg) keeps the silhouette and recess without service
patches. Exterior-only Medium and Far use 12,620 and 4,566 triangles in
40 and 25 source batches respectively (52 and 35 after separating motion
domains). A stationary plate and a retracting rib may share paint; the
renderer may not move both by transforming their original material batch.

In Models, **Generate interiors** adds the dorsal flight deck and both upper
bridge interiors at Near or Medium. Both lateral hangars remain mounted at
all LODs, even when the toggle is off. Their individual door drives are under
**Interact**. **Initial hangar opening** sets the initial position of the red
dorsal leaves only. **Ventral receiver depth**, **Ventral insignia** and
**Dorsal door ribs** are independent exterior controls. Scale changes
move the installation datums with the hull; the standalone level remains
a separate builder in its own metres.

![Republic carrier with the long fitted hangar under partially open red shutters](refit-flight.jpg)

[Starboard underside on the shadow side in orbit](refit-belly.jpg)

![Installed aft hangar visible through the open starboard mouth](refit-aft.jpg)

The near fitted Republic flight deck preset uses 90,260 indexed triangles
in 107 source draws (129 after motion partition), with 7,067,880 bytes
of measured builder geometry and texture data.
This is a Models packet measurement, not a claim about mobile frame rates.

To reproduce all twelve HD views with the shared Babylon inspection rig:

```sh
SCENURGY_REVIEW_SCOPED=1 SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_WIDTH=1536 node tools/provider-fixtures/asset-review.mjs /tmp/venator-hd asset-packs/star-wars/spacecraft/ships/venator/refit-hd.json
```

## Main hangar doors in Models

Choose **Republic flight deck** to see the fitted room. Use **Main hangar
doors** to operate the two red shutters together. This is a live control:
the inspection does not regenerate the ship to move the panels. The saved
builder setting `bayOpening` is the starting percentage, not an animation
command. The paired drive runs from 0 to 1 in 240 fixed ticks (four seconds
at 60 Hz), and can stop, reverse, or start from a fully open preset.

| Closed                                                               | Halfway                                                                              | Fully open                                                                 |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| [![The centre seals meet](shutters-closed.jpg)](shutters-closed.jpg) | [![Both leaves clear half the flight opening](shutters-half.jpg)](shutters-half.jpg) | [![The entire launch slot is clear](shutters-open.jpg)](shutters-open.jpg) |

These Babylon HD views use **one** installed 1,000 m build at 100% beam,
one camera and one sequence (closed → half → open → closed). The last
frame matched the first byte for byte. The angled shoulders, guides,
underlying room and all other hull geometry stay fixed.

The [drive](../../../levels/venator/installation/shutters.ts) operates on
six exact triangle-range owners supplied by the [deck writer](refit-deck.ts).
Each leading shoe and its hatches move rigidly. The curtain and its ribs
retract towards a straight take-up line inside a fixed, tapered cassette.
The exposed span shrinks from 21.4 to 1.4 reference metres; the geometry
models the visible roll, not individual hidden slats. Both sides of each
end cap are partitioned too, so no fixed strip hangs across the open slot.
Beam and length scale both the meshes and motion datums. This display
control does not move World colliders, change the v1 recipe or simulate
collisions with a moving door. The [geometry probes](../../../../../tests/integration/assets/venator-mechanisms.test.ts)
compare a live pose with a separate reference build at all three LODs.

## Optional damage in Models

**Destructible** (`destructible`, boolean, default `false`) adds a
[fracture recipe](../../../levels/venator/installation/fracture.ts) to the
inspection build. This is independent of **Generate interiors**. It adds no
geometry to the intact model. Older settings retain their damage preference.
The previous Basic compartments checkbox is retired: both values still
import but neither adds partitions. Neither the signed World geometry nor
the separately mounted levels change.

The recipe references the actual triangle-range owners, not whole paint
batches. Plating exposes a deep alloy section; ribbed doors, service banks,
drives, glass and instruments respond differently. Each command pod depends
on its own pylon. Installed bridge fittings follow the starboard pod rather
than floating in place when it separates. **Dorsal door ribs** also changes
both the resistance and the flexibility of each shutter. Simulated damage
belongs to the current inspection session, not to the intact builder preset.

The default Near exterior has 55 response records (9,112 bytes total as UTF-8
JSON, including the section recipe). The Near build has 41,922 triangles in
73 model draws, with or without damage enabled.

**Try it:** open the Venator card and select **Flight mode**, then check
**Enable damage**. The range requests the opt-in recipe for the active settings without changing
the ordinary gallery build. Click a surface or press Space to send an arcade
projectile; use WASD to fly. **Power**, **Radius**, **Gravity** and **Freeze on
hit** are range controls. **Reset damage** restores the same intact build.
Disabling damage alone leaves existing changes in view.
See the [range guide](../../../../../apps/client/gallery/range/README.md)
for controls and the reproducible Chromium test.

| First impact                                                                     | Ion pulse at a second site                                                             | Two openings after effects expire                                                        |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [![Arcade projectile hits below the bridge](range-impact.jpg)](range-impact.jpg) | [![Blue impact with the first breach still visible](range-pulse.jpg)](range-pulse.jpg) | [![Persistent openings in the intact remainder](range-breaches.jpg)](range-breaches.jpg) |

These are actual HD Babylon captures from the Models flight range. The two
hits use 77% at 1.00× and 78% at 0.95×, respectively. [A third hit along the
same line](range-repeat.jpg) at 80% and 1.10× strikes deeper hull through the
second opening and expands it. The range retains cut
geometry when particles expire; it does not persist it into World saves or
simulate whole-ship dynamics.

### Blunt contact in Models

The same opt-in recipe supplies a separate `dent` response for contact.
The outer sheets and shutter leaves yield more than the structural frame
or keel. Glass, small fittings and indicators use the stiff default:
they can travel with a dented panel, but pressing them does not turn them
into soft metal. The part at the point of contact sets the response.
A broad contact and a strong contact are independent choices.

This mode deforms existing surfaces without punching a hole or emitting
fragments. The revised shape remains pickable for subsequent contacts or
cuts in the same session. Reset restores the original mesh. No new
subdivision is stored on the builder or in a saved World.

The [Ship ram](../../../../../apps/client/gallery/range/README.md) tool in
the flight range exposes **Strength** and **Contact area** (0.25×–4.00×).
These are independent arcade controls, not physical collision units.

| Before contact                                                                         | Tug approaching the contact footprint                                       | Bent shutter, no perforation                                                          |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| [![Original Venator deck from the matching viewpoint](ram-before.jpg)](ram-before.jpg) | [![Contact tug approaches the shutter](ram-approach.jpg)](ram-approach.jpg) | [![Shutter stays visibly bowed after the larger contact](ram-wide.jpg)](ram-wide.jpg) |

All three are native HD captures from the Models viewer. The [first dent
at 1.00× area](ram-dent.jpg) is narrower than the next 4.00× contact.
The images show one sequence, not an independent measurement of footprint
versus strength; the latter is verified by the geometry tests.

### Solid sections in Models

The eight drive housings have separate support identities in this preview.
A cut through one neck releases its aft casing with momentum, not the entire
bank. The centreline stern yoke is separate from the transom and the flanges:
a surviving patch of bulkhead cannot anchor the distal yoke after a complete
cut through its neck. The original material batches and signed World recipe
stay unchanged.

![Centreline stern yoke drifting separately after a dorsal cut in Models](stern-yoke-drift.jpg)

Leave **Structural frame density** at zero. A deep cut exposes a dense
mix of blackened sheet metal, crumpled channels, split strands and torn
edges. The **wall of the cut is geometry**: a later contact can strike it
or break through it. The small folds are **material relief, not silhouette
geometry**. They change the PBR normal, not openings, picking or contact.

A continuous 3D chart stays attached across cuts and follows released
pieces. The [finish](../../../../../apps/client/gallery/rendering/laminate.ts)
derives slopes from a procedural height field. HD resolves a finer swarf
layer; neither mode adds a texture, an extra light or a draw for it.

| Below the command island                                                                         | Same cut, closer                                                                                        |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| [![Dark section exposed under the command island](monolithic-bridge.jpg)](monolithic-bridge.jpg) | [![Folded sheets and torn strands in the exposed layers](monolithic-detail.jpg)](monolithic-detail.jpg) |

| Starboard shoulder, first cut                                                                   | Second cut on the same line                                                                           |
| ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| [![A recessed surface beside the dorsal flight well](monolithic-wing.jpg)](monolithic-wing.jpg) | [![Open space visible through the surviving section](monolithic-through.jpg)](monolithic-through.jpg) |

[![Same section and camera, illuminated from the other side with the Day rig](monolithic-day.jpg)](monolithic-day.jpg)

**Light check:** compare the close view in the top row (Studio) with Day
above. Both use eye `[47,146,-138]`, target `[0,56,-217]` and vertical FOV
`0.68`. The folds stay in place while the highlights move. The provider
selects grey backing, not a baked shadow or a screen-space overlay.

These HD Babylon captures show the surviving stock without debris or HUD.
For the upper pair, cast down from local `[0,400,-210]` at 95% and 1.60×.
For the lower pair, cast down from `[80,400,44]` twice at 88% and 1.25×.
The first shoulder cut adds 1,488 section triangles at Near in **one**
additional draw. The next cut reuses that draw.

[![Recess in the swept port service bank near the engines](monolithic-stern.jpg)](monolithic-stern.jpg)

The stern view looks obliquely into a recess in the swept service bank.
Cast along local +Z from `[-168.276,0,-500.28]` at 75% and 1.10×. This
sidewall follows the same cut as the adjoining plates. The aperture far
forward of this point is a real hangar, not a missing section.

The [builder](../../../levels/venator/installation/fracture.ts) identifies
solid skins and reserves the dorsal and side openings. The [shared
runtime](../../../../../packages/asset-runtime/damage/README.md) resolves
the section from current geometry. It does not fill unpaired sheets.
Selecting an explicit structural frame instead exposes the open lattice
below. **Generate interiors** still controls the actual hangars and bridge.

### Detached bow

| Bow section just released                                                                    | Same section drifting farther with no camera movement                                    |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [![Detached bow with the original hull materials](section-release.jpg)](section-release.jpg) | [![The same section farther away at a later time](section-drift.jpg)](section-drift.jpg) |

This earlier HD Babylon pair from **Flight mode** records one detached structural group, separate from transient debris, in
two successive frames after a wider contact. The stock is no longer part
of the hull's picking geometry; the [integration tests](../../../../../tests/integration/assets/venator-fracture.test.ts)
verify the missing bow and preserve the source model.

### Structural frame density in Models

Under **Interiors**, set **Structural frame density** (`frameDensity`, 0–100%)
to **65%**, apply the settings and enter the range. This adds [real internal
structure](../../../levels/venator/installation/framing.ts) before any impact.
Look through an opening beside the forward hangar to see the transverse
ribs, longitudinal rails, diagonal bracing and copper service runs. A later
hit can cut the exposed structure itself. Both hangars stay clear.

The slider is independent of **Destructible** and **Generate interiors**.
At zero (default for existing settings) the builder skips the frame module
and its buffers. Higher values fill gaps between fixed stations without
moving existing members. Medium drops conduits and fine bracing; Far keeps
only the primary lower ribs and rails. At 65% Near adds 5,100 triangles
in three material draws. At 100%, Near / Medium / Far add 6,972 / 2,508 /
696 triangles in 3 / 2 / 1 draws respectively.

### Same breach, different frame density

| Frame density 0%                                                                     | Frame density 65%                                                                                         |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| [![Same opening without internal framing](range-frame-off.jpg)](range-frame-off.jpg) | [![Ribs, catwalk stock and conduit revealed by the same opening](range-frame-65.jpg)](range-frame-65.jpg) |

Both views are actual HD Models captures after the same arcade hit and after
debris has expired. In the Near exterior preset, 65% adds 5,100 triangles in
three material draws; 0% adds none. The planet and incident lighting are the
same in both captures.

## Historical views only · retained World v1

The models, facts, geometry checks and registry tables below describe the
retained World provider, not a new saved-game edition. Its exact replay path
is unchanged. User-facing Models opens the new refit through the separate
[inspection composition](../../../levels/venator/installation/index.ts).

The original Venator builder reconstructs a class of ships from three supplied views. The primary reference shows a weathered carrier from above and astern. The opposing bow view constrains the silhouette and the third view shows a cleaner ship with bright scarlet paint. The two appearances are separate presets. Only generated geometry and material parameters ship with this builder. The underside, interior of the open well and unseen side of the bridge are interpretations. Dimensions below describe the generated mesh.

**Before the refit.** [Archived Republic fleet, looking forward over the eight drive outlets and both bridge decks](venator.jpg)

[Archived bow](bow.jpg) · [Clean scarlet variant](scarlet.jpg) · [Six elevations](views.jpg) · [LOD comparison](levels.jpg)

## Inspect a ship

Run `npm ci` and `npm run dev` under the repository's pinned Node version. Open `/models.html?model=star-wars%2Fvenator` or filter **Model library → Star Wars** and choose **Venator-class Star Destroyer**. Start with **Republic fleet**, switch to **Scarlet hull** to remove the insignia or try **Open hangar** and look directly down the length of the flight deck. Switch between detail levels to inspect the same silhouette.

The host resolves the `venator` design alias within `star-wars:galaxy`. The [1.1.0 manifest](../../../worker-assets.ts) provides operation `star-wars:venatorCruiser` for `star-wars:Cruiser` and design `star-wars:venator-v1`. A verified host can open it with `registry.open("cruiser", "star-wars:venatorCruiser", { setting: starWarsSetting })`. The host still owns placement and scene commitment. Opening the gallery creates an isolated preview.

## Parameters

Pass a subset of the [class assignments](parameters.ts), for example `{"length":1021,"beam":94,"bayOpening":37,"livery":"graphite","runningLights":false}`. The optional design pin must match this edition. The worker rejects unknown fields, nulls, invalid enumerations, non-finite numbers and values outside their domains with `InvalidRequirement`.

| Field         | Domain                              | Default  | Meaning                                                                                                                  |
| ------------- | ----------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------ |
| length        | 850–1,450 m                         | 1,137    | Total length from the forward cutwater to the longest pair of exhaust lips.                                              |
| beam          | 90–110%                             | 100      | Width relative to the reference drawing. Both the deck and its fittings scale together.                                  |
| bridgeHeight  | 85–115%                             | 100      | Vertical stretch of the paired command decks about their common foundation.                                              |
| bayOpening    | 0–100%                              | 0        | Retraction of both dorsal doors. The outside tenth of each track is the cassette at full travel.                         |
| panelDensity  | 0–100%                              | 85       | Proportion of seeded detail sites and amount of material wear. The structural plates remain present.                     |
| engineGlow    | 0–100%                              | 85       | Emissive intensity of drive cores and rings in the PBR viewer. Zero retains the underlying glass color.                  |
| runningLights | boolean                             | true     | Window, guide and navigation lighting, independent of drive intensity.                                                   |
| livery        | republic, scarlet, graphite, cobalt | republic | Identification bands and deck enamel. Scarlet uses three broad aft stripes per wing. Other schemes use five narrow ones. |
| insignia      | boolean                             | true     | Pair of gold and red or alternate-color roundels on the foredeck.                                                        |

The gallery also passes the integer variation seed (1–99,999) and detail level (near, mid, far) through the SDK. The [common adapter](../../shared/exterior.ts) derives a detail key from the World seed, feature path, operation edition and purpose. The two wings share independent addressable panel sites and opposite transforms. A retry preserves the key, parameters, catalog lock and dependency pins. Rebuilding an incomplete or foreign recipe fails explicitly.

## Drawing and construction

Coordinates are right-handed, with +Z forward and +Y up. Multiply the 1,000-unit drawing by length / 1,000 and scale X by beam / 100. The reference beam is 482 units. The ventral port reaches Y = −65. The twin island extremity is at Y = 44 + 131 × bridgeHeight / 100. Rendering quantizes positions to Float32. The attachment's nominal tolerance is one millimetre.

1. [Section interpolation](loft.ts) sets the chine, rail and crown on 15 ordered frames. [Wing plating](wings.ts) follows the sloping surface through the stepped waist, recessed side hangars and broad swept fins. Every panel has an address independent of neighboring omissions. The [equipment skirts](fittings.ts) follow local rake rather than projecting a flat slab over the side.
2. [Decks](decks.ts) close the wedge and cut the hangar into the actual hull. Two tapered covers run along the well. At a given station the clear half-width is the track width times 0.9 times the requested opening fraction. The [collision recipe](construction.ts) samples the same relation at each interval midpoint. A downward probe through a sufficiently wide gap reaches the floor.
3. [Bridge](bridge.ts) builds the lower plinth, twin swept supports and two independent overhanging observation decks. [Drives](drives.ts) revolves stepped profiles for four main and four smaller outlets, with differing lengths, central taper, heat sinks, flanges and ribbed lips. These counts define the class.
4. The [shared writer](../cruiser/mesh.ts) sizes each part and finish before writing positions, transformed normals and 16-bit indices into fresh transferable arrays. [Skin](skin.ts) merges related finishes on smaller representations. [Material bindings](materials.ts) distinguish alloys, opaque glazing and luminous elements. The [viewer](../../../../../apps/client/gallery/rendering/patina.ts) supplies object-space panel wear for selected finishes. A coarse thumbnail omits this shader.

Seven pick identities survive all levels. The prepared shape has a kinematic compound box approximation and one downward-facing dock. Its fracture contract is rigid. It has no ground supports, walkable interior, simulated propulsion, animated doors or damage model. The opening is a generated pose. The geometric checks establish exterior placement and visibility only.

## Cost and verification

The [side-by-side comparison](levels.jpg) keeps the same camera at every level. The distant model retains additional transverse sections where the deck changes width sharply, so its plating cannot cover the recognition bars. The table reports **Republic fleet**, seed 1729, through the gallery provider. Bytes cover indexed geometry buffers. Draws count part and material batches before shadow and viewer passes.

| LOD    | Triangles | Vertices |     Bytes | Batches | Triangle budget |
| ------ | --------: | -------: | --------: | ------: | --------------: |
| Near   |    38,180 |   76,896 | 2,074,584 |      74 |          45,000 |
| Medium |    11,368 |   23,152 |   623,856 |      42 |          14,500 |
| Far    |     3,774 |    7,740 |   208,404 |      24 |           4,000 |

Time is linear in emitted panel sites, ribs and radial segments. Only one requested LOD is allocated. Each level reserves up to 78 bytes per triangle and fourteen bounded work units. Preparation needs the reference allowance. Build can return `Unknown/Unsupported` for a missing level or `Unknown/BudgetExceeded` under a tighter lease. Cancellation is checked across asynchronous digest work and between assemblies. SDK validation and the worker registry own tracing.

- `npm run test:builder -- --provider venator` runs the [public registry probes](../../../../../tests/integration/assets/venator.test.ts). They measure single-prow sections, all eight exit discs, bridge separation, dimensions, door clearance and contact, visibility of all five stripes on the swept wing, seeded rebuilds, budgets and unsupported inputs.
- `npx vitest run tests/integration/assets/arclight-catalog.test.ts tests/unit/pack-gallery.test.ts` checks alias scope, the retained Arclight recipe, manifest hashes and edited models.
- `npm run test:browser -- venator.spec.ts` opens the card, checks the physical size, switches presets and saves seven native views under both Chromium profiles. The [six-view sheet](views.jpg) uses the Studio rig with grid hidden. The three oblique review images use the same Babylon geometry and lighting with a dark background, hidden floor and a closer camera. They are inspection evidence. No pixel-perfect baseline or physical mobile frame rate is asserted.

[Flight fixtures](flight-fixtures.ts) reuse the eight drive names and eight
rigid shoulder heads. Tilt and slide picks report the same head, even
though their separate surfaces disappear in the fleet proxy. No new
collision or model geometry is generated.
