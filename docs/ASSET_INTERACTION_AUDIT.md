# Runtime interaction audit: installed Models catalog

[Machine-readable audit](asset-interaction-audit.json) · [Builder architecture](BUILDER_ARCHITECTURE_PLAN.md) · [Entity/ECS and mechanics](WORLD_ENTITY_ECS_PLAN.md)

This is an inventory and migration backlog, **not a catalog of implemented controls**. The definitions are read only by a developer check; production code must discover actual capabilities from the built occurrence, never from this file or a switch on a builder key.

## Scope and status

The inventory uses the same trusted pack and wearable discovery as the Gallery worker. It validates installed descriptors without building any meshes or loading a Babylon scene. The live inventory includes synthesized wearable cards and the separate Coruscant civic rotunda. Cosmetic presets, old bookmark aliases and the seven outfit presets are not additional builder identities. The audit is for what was actually registered, not a promise about every generated mesh or a claim that a runtime migration passed.

| Classification | Meaning                                                                                                                                              |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Direct         | The builder itself can own one or more candidate capabilities. A useful moving part still needs real geometry, a bound control and a test.           |
| Composite      | The capabilities belong to addressed child occurrences or the surrounding scene. A parent must not create conflicting state for the same controller. |
| Passive        | There is no reviewed authored mechanism. Camera inspection, damage and generic pickup do not turn a passive model into a mechanism provider.         |
| Unresolved     | There is an explicit blocker. Do not expose an inert or fictional control.                                                                           |

Use the live audit below for current counts and the backlog by pack. Classification counts are not implementation counts: one tested control can supply the lower-bound evidence for a card even if other candidate capabilities remain.

`animations` and `atmosphere` have no Models builder cards. The former publishes humanoid and animal motion providers; playback/pose and facial controls attach to the target rig, not an `animations/*` object. The latter supplies sky and canopy/environment systems; lighting, time and weather attach to scene/region services, not to each model. This audit does not enumerate World-only recipes, compatibility projections, or individual generated occurrences. Audit those separately against installed World providers as part of durable command/replay integration.

## Built-default census

The descriptor review above is complemented by a serial runtime census. This uses actual default Gallery jobs and the same mechanism binding pass as Models, recording any build error, retained control addresses and draw counts. At the pre-expansion baseline, 432 of 432 cards built; 139 admitted at least one mechanism, light or emission control, and 38 contained a rig. These sets overlap. This describes default configurations only: an optional device can be absent at defaults, and a successfully bound control is not by itself proof that the interaction moves correctly.

```sh
node node_modules/vite-node/vite-node.mjs tools/interaction-model-census.ts > interaction-census.jsonl
```

## Families and ownership

| Family                                       | Candidate state after generation                                                                | Where it belongs                                                                                                                                                                                             |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `access`                                     | Closed/open fraction, latch or lock when modeled                                                | Each independent hinge/slider mount: hangar blade pair, normal door, hatch, fence gate, train or bus door, platform barrier, shutter.                                                                        |
| `storage`                                    | Independent lid/roll top/cupboard door angle, drawer travel                                     | The actual storage child. Counts, dimensions and style of moving panels stay in the builder.                                                                                                                 |
| `lift`, `hoist`                              | Request a floor; actual cabin progress; windlass/rope travel                                    | Lift car owns translation; landing doors remain access occurrences. Hoist owns its own drum and bucket. Passing checks must include floor alignment and blocked doors.                                       |
| `light`, `scene`                             | On/off and bounded intensity for a real fixture; day/dusk/night on a whole scene                | Fixture group controls real renderer emitters; a scene profile controls time and global lighting. No baked halos, meaningless per-window toggles, or assigning a light control to every emissive decoration. |
| `flight`, `transport`, `docking`             | Independently articulated wings/gear/ramp, steering or running parts, physical socket occupancy | Actual part and mount metadata; preview articulation isn't flight/vehicle physics. Crew and astromechs remain independent occupants. Docking is not a look slider.                                           |
| `pose`, `equipment`                          | Clip or procedural playback, expression, gaze, equip/unequip                                    | Rig instance and mounted item at a stable typed slot. Keep morphology and garment shape as construction inputs.                                                                                              |
| `articulation`, `rock`, `rotor`              | Bounded joint, folding action, rocking or spinning where assembled                              | The specific articulated mount or joint. An optional generation switch can omit the mechanism and its runtime cost.                                                                                          |
| `seat`, `rest`                               | Enter/leave a seat or rest position                                                             | A validated actor mount/approach with occupancy; not a switch on furniture geometry.                                                                                                                         |
| `console`, `operate`, `time-display`, `flow` | Actual power, operation or readout, valve/flow                                                  | A locally modeled actor/device state or simulation adapter. A purely decorative button or tap is not implementation evidence.                                                                                |

For example, both Venator's exterior build and an assembled interior may refer to the same functional hangar opening **if they are representations of the same occurrence**. They must not each publish their own conflicting hangar state. Conversely, two identical door segments in a level require two occurrence IDs and must move independently. Lift cabin and floors share one lift state without coupling unrelated shaft modules. Three TIE cabins may reuse the same kit but not the same state. A low-LOD or non-interior build should show only capabilities it can actually operate. City towers and the two Coruscant rotundas stay passive façades; the Coruscant demo may change scene lighting without exposing thousands of individual controls.

## Builder-only inputs and compatibility

Keep seed, dimensions, assembly topology, component counts, build/material options, LOD/HD, and style/era parameter mixtures in construction settings. A generation field like `opening` can still specify the **initial** pose for old presets; after construction, a runtime change should write instance state and perform a bounded part update without regenerating the parent. Never reinterpret a similar field name (e.g. number of door leaves, hole aperture, tilt of a decorative rail) as a valid runtime mechanism.

Stable instance IDs, safe default/rest transforms, and declared bounds are required before exposing a control. Use independent authored moving parts and actual geometry, do not derive physical behavior from a mesh name or face label. Keep colliders, vision/occlusion and accessibility in sync when crossing from the ephemeral Gallery to World. Preserve signed World recipes/asset bindings and previous gallery settings schemas; Gallery interaction alone must neither mutate old saves nor append World events. Durable World interactions require explicit authority, validated transitions, persistence, and replay tests.

## Focused acceptance batches

1. **Reusable access:** Venator long doors, generic gate, escape-pod hatch, platform screen and fence gate. Test two identical doors in one parent, both independent and stable across allowed LODs; no parent rebuild, no static hinge movement, and no ghost collision at the previous position.
2. **Storage and fittings:** use the same state contract on a wardrobe door, drawer, roll top, laptop hinge and refrigerator. Compare default/rest frames and boundary travel; refuse services if geometry is omitted or if there is no actual part/pivot.
3. **Ships/vehicles and lifts:** isolate canopy, wing, gear, boarding and docking channels. Test a Venator and reusable TIE cockpit placed twice; ensure moving a preview control is not confused with simulation. Test Jedi Temple elevator doors against cabin availability at multiple decks. Add both parent-and-child and child-only invocations.
4. **Fixture groups and devices:** real lighting on/off in Babylon, not a baked texture; independent power and articulation; no fake effect from a nonfunctional control. Keep ambient/global profiles out of objects.
5. **Actors and mounts:** exercise the existing animation/equipment owners with compatible and incompatible target rigs before adding a second UI. Persistent gameplay needs typed actions, not raw Gallery sliders.

Run this focused drift check from the repository root whenever a Models builder is registered, removed or renamed:

```sh
node node_modules/vite-node/vite-node.mjs --config vitest.config.ts tools/gallery-interaction-audit.ts --gaps
```

New keys fail as **Needs review**; removed keys fail as **No longer registered**. The check also validates classifications, known families, sorted keys, reasons for passive/unresolved entries and discovery warnings. Add or update the audit record after reviewing the descriptor and the real emitted structure. The checker intentionally does not count candidates as implementations; validate each claimed runtime capability separately with a moving-occurrence fixture and focused browser/runtime tests.

### Verified Gallery pilot families

The **Council lift** operates independently in the standalone gallery and as
`council-lift/travel` in the connected Jedi Temple. Preview travel keeps both
landing thresholds closed; open parked inspection is still static and there
is no dynamic passenger transfer. The **boarding cohort** reuses exact
construction ancestry and the existing builder hinges: T-65 X-wing, BTL-A4
Y-wing, Delta-7, Eta-2, Naboo N-1 and both ARC-170 cockpits. The fitted
Firespray's telescoping boarding leaves expose the real hold; shell-only
previews don't advertise boarding. These controls move already generated
meshes, not their World collision or navigation, and are not coverage for
every candidate listed above.

Passenger-bus entrances expose independently addressable swing, folding,
split-plug and telescoping sliding mechanisms, including articulated chassis.
The plug clears the wall before the slide starts. Door geometry and runtime
transforms share the same jamb and parking pocket dimensions; buttons, steps,
outer hinge pins and neighboring entrances do not move.

Civil aircraft provide independent hinged/sliding passenger exits and rigid
hatches, including the freight hatch, plus a separate aft cargo ramp. The
older initial opening selection still governs the authored initial pose, not
which physical exit a user can operate. A stair whose stringers telescope
nonlinearly is deliberately not exposed as a rigid hinge.

The **surveyed fence gate** swings about its real hinge as an independent bay;
the adjoining fences, piers and hinge pins stay anchored. Signed survey recipes
and the existing World pedestrian opening are unchanged. A gate-free fence
does not publish a control.

Two more storage cards use the established Furniture motion workshop:
each **filing cabinet** tray has its own slide and real liner (even when
initially closed), and the **linen chest** lid raises with its top straps;
case straps and hinge barrels stay fixed. These additions use the
independent Gallery recipe path, not signed World storage recipes.

The modular train exposes **boxcar and refrigerated wagon freight doors**,
one pair per side of each occurrence. The existing open geometry has a real
loading aperture at all LODs. Templates keep their geometry reuse; mounted
controls are renamed and transformed per copy. A repeated neighboring car,
fixed tracks and its opposite-side door remain independent. Passenger
vestibules have an independent Gallery-only hinged mechanism: the meeting
seal moves with a real leaf and no phantom mullion blocks the opening.
The old signed passenger plan stays fully static. Baggage shutters do not
have a live rolling mechanism.

Lambda's paired side wings fold together about the original coaxial hubs.
The dorsal fin and hub rings stay fixed. The boarding staircase changes
geometry as it telescopes and is not represented as a rigid actuator.

The **microwave**, **tool case** and **refrigerator** have real Gallery-only
chambers/trays, not moving facade planes over solid volumes. Hinges and
drawers are scaled with the article; the appliance's remaining controls,
hardware and other doors retain their own frames. All three retain their
unchanged native static recipe and collider semantics. No power, cooking
simulation, latching or World access is implied.

[Implemented Gallery evidence](asset-interaction-coverage.json) is tracked
separately from the candidate inventory. The audit command validates that
each credited card exists and has a focused witness file. With `--gaps`, the report also lists candidate cards without evidence and unresolved cards by pack. Passive cards are deliberately excluded from that backlog. The reported
`evidencedGalleryCards` is a lower bound for retained Gallery interactions, not
a count of all implemented gameplay/World interactions. An entry can still
qualify its supported presets, LOD or geometry variants; each case
must be checked by the linked test, independently of this inventory guard.

The **washing machine** exposes a bored flange, gasket and drum behind
its loading door. A separate divided detergent tray extends from the
console. The **cooker** has an independent fold-down door, rack chamber,
light and, on sufficiently tall variants, a warming drawer. Marked selectors
can turn at near LOD. This does not simulate washing cycles or heat.

The **abacus** has an independent count per row. Only one bead at a time
crosses the gap, even during a reversal. Other retained operations are the
**bench vise** (jaw, handle and telescoping members), **typewriter** carriage,
**pen** point with a rear button, **sewing machine** needle and hand wheel,
**toaster** lift and marked knob, and **rotary phone** finger wheel. Dials
without their index/holes are omitted at far LOD. These are mechanical
operations, not typing, telephone, fabric, heating or force simulation.
Signed native articles remain static.

The **laptop** lid and display close onto the keyboard deck as one rigid
module. Moving stock is fitted to the base length and clears the keys even
on the shallowest held-out model. The knuckles and their supports stay fixed.

House front doors and industrial personnel/narrow rigid loading doors
share the building stock actuator. Existing frames and hinge hardware stay
fixed and other bays keep their individual state. Wider concertina stacks
and roller/sectional doors do not borrow a rigid hinge. The signed house and
industrial access solvers retain their old baked-in initial geometry.

Apartment blocks and commercial complexes use the same entrance actuator.
The hinge points follow the exact rotated or translated wing placement.
Operating one address does not alter another branch, public frame, canopy
or hinge hardware. Fixed bridge openings do not advertise door motion.

The **desk lamp** is the first independently controllable light. The builder
supplies an exact diffuser owner and a separately named rated scene light;
the existing fixed-tick control switches both while retaining model buffers.
The shader-emitted diffuser and real light falling onto the desk were checked
independently in Chromium. Fixture housing and neighboring lights keep their
own materials/intensities; there is no baked spill or signed World output.

Wall sconces, pendants and street lights retain one switch per real head
for one- and two-head variants. Larger arrays (up to five, eight and seven
heads respectively) split into two contiguous circuits. Every diffuser is
wired to exactly one circuit. Its spill uses one surveyed optical centre per
circuit, not an invented point between shades or a sum of all bulb ratings.
This is a bounded lighting approximation, not a full photometric simulation.
A zero-brightness build exposes no static lights: the retained player installs
the reserved rating at zero and can switch it on without another build.
The same two-circuit bound covers every luminous ring of a bollard chain
and every strip of a transit shelter; reflective bands and absent lights
stay passive. A filament bundle is one head, not one switch per wire.
The carry lantern has a fixed burner; only the oil flame vanishes on Off.
Signed World recipes, physical hardware and collision semantics are unchanged.

The blender's cover clears its open jug, moves to the side and lands on the
display worktop; the underlying chamber has an annular wall rather than a
solid glass cap. The optional inkwell stopper exposes the actual ink surface.
The stapler press lowers its lever and magazine towards a hard geometric
stop above its fixed anvil. These are retained visual actions, not pouring,
staple consumption or other operational simulation. Native recipes keep
their original geometry.

The reusable standalone Levels bulkhead was independently checked across its
split, iris, shutter and hinged varieties. Each live opening matches the
separately synthesized open leaves, with no frame, hinge or control pad
accidentally assigned to the moving stock. The existing composed layout has
its own browser witness for two independently placed bulkheads.

The **kettle** and **teapot** expose their real liners beneath removable
covers. The powered kettle's pilot and fitted rings share one switch.
A **tabletop chest** opens on its rear pin, the **toothpaste tube** lifts
from a bored cap, and the **soap dispenser** compresses at the collar.
The **curtain** slides its hangers along the rod; the **hourglass** clears
the table to invert its rigid stock. An installed **candlestick** taper or
**incense holder** stick has its own extinguishable practical. These are
Gallery inspections; no sand, cloth, fluid or combustion solver is implied.

Four originally passive cards also contain real independent stock.
The **bucket** swings its bail around the installed pins, the **stockpot**
uses a cover only when fitted, the **salt shaker** lifts its cap and
dispensing inserts, and both arms of the **pliers** rotate about one pin.
The **scissors** use opposed rigid arms too. The **notebook** releases its
optional elastic before lifting the board. The **tape measure** feeds
constant-pitch marks out of its housing instead of stretching the ink.
A fixed combination **wrench** has no moving jaw: its nominal opening
remains a manufacturing dimension, not an interaction.

A **hand drill** turns the crank, wheel and geared spindle; the **table
fan** indexes blades inside the stationary guard. The **camera** telescopes
its lens without stretching its collars, the **monitor** uses a moving
post, and **headphones** expose a boom only if fitted. The **radio** has a
linked tuning needle and an independent optional aerial. **Computer** bays
withdraw separately from a real recess. The **coffee maker** releases its
drip tray and the **hair dryer** clears its nozzle before lowering it onto
the worktop. These are mechanical inspections, not audio, electronic or
fluid simulations. No drive or boom means no corresponding control.

The Invisible Hand escape hatch moves all four rail leaves and their fitted
seams. In the access corridor, the control belongs to each installed pod, not
to the room. The independently mounted cabin stays fixed, and cutaway views
do not advertise controls for hidden pods.

**Smartphone** inspection slides a SIM card from its fitted side slot.
The **calculator** exposes each real seven-segment place, including blank,
at Near only. **Keyboard** Escape, Return and Space offer switch travel;
**mouse** rockers pivot separately. The **loudspeaker** flexes each woofer
with its rigid dust cap and the **iron** indexes a selector against fixed
ticks. These controls do not claim operating-system input, arithmetic, sound
or temperature simulation. Only the three named keys are independently
animated, so a large key matrix stays batched.

**Animals** keep their existing **Animate** owner, not a second rigid
mechanism. All seven cards now have indexed Babylon skin readbacks for each
short clip, independent blinks, jaw motion and jaw-gated tongue extension.
The matrix checks three LODs including a retained pose across rebuilds. Fitted
dog and horse gear follows the owning bone, not a new controller. This is
evidence for existing pose interaction only, not riding, AI or World actions.

### Outfit: retained actor, refitted layers

The [installed wearables matrix](../tests/integration/assets/retained-wardrobe.test.ts)
checks 29 item cards across the 12 slots they actually use. Each provider is
equipped and removed on a human and a mixed-ancestry body at three LODs:
174 pairs. The checks inspect skin triangles after real buffer transfers,
match the registered slots, and count one neutral preparation per actor/LOD.
An incompatible crown and a stale provider pin still fail admission.

Both body cards and these items expose **Outfit**, not a generic joint.
Each change still requests a worker fit and refreshes the rendered meshes.
The [native browser check](../tests/browser/classic-stormtrooper.spec.ts)
removes and re-equips one helmet without replacing the prepared actor or
canvas. It does not establish inventory persistence, pose coverage or a
World action. See [worker ownership and limits](../apps/client/gallery/README.md#retained-outfit-body).

### Fitted vehicle parts (Models only)

[Retained geometry checks](../tests/integration/assets/vehicle-fittings.test.ts)
cover articulated trucks, motorcycle running gear and vessel fittings.
The control belongs to the actual mirror, hitch, wheel, lever, stand,
oar bank, paddle assembly, hoist or light. A missing member never becomes
a control. These are inspection poses, not driving, boarding, load handling
or a change to signed World physics.

A local sweep admitted 48 presets per family at three LODs (432 builds).
In that sample 42 truck builds admitted first-hitch travel; 64 of 144
vessel builds intentionally had no applicable control. The largest extra
draw-batch counts were 25 (truck), 11 (motorcycle) and 52 (ship, separate
rowlocks and finishes). These are sample observations, not device timings.
The [native truck check](../tests/browser/gallery-vehicle-fittings.spec.ts)
compares the same canvas before travel, after travel and at reset, and
counts Gallery worker build requests.

## Live spacecraft stock

The [fleet coverage test](../tests/integration/assets/star-wars-live-systems.test.ts)
exercises retained material power on twenty engine-equipped cards. The
[LAAT/i](../tests/integration/assets/laat-systems.test.ts) has independent
boarding doors, cockpit readouts and an aft drive circuit. The Vulture
optics and optional J-type position lights are not drive power. The
[CR90](../tests/integration/assets/cr90-controls.test.ts) has its own
provider. These are local PBR changes, not thrust, scene lighting or a
pilot simulator. Evidence on a card covers the listed controls, not every
candidate interaction in its families.

Existing [boarding](../tests/integration/assets/star-wars-boarding-mechanisms.test.ts)
and [TIE hatches](../tests/integration/assets/tie-runtime-hatch.test.ts)
remain independent of power. The X-wing and ARC-170 expose deployment
when airborne, the Eta-2 supports asymmetric upper and lower banks, and
the Venator keeps separate local poses and transient return strokes.
No geometry is requested by moving a live slider.
